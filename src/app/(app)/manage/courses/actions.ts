'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth/guards'
import { sanitizeLessonHtml } from '@/lib/content/sanitize'
import { db } from '@/lib/db'
import { QUESTION_KIND } from '@/lib/domain/constants'
import { slugify } from '@/lib/domain/slug'
import { parseOptionLines } from '@/lib/quiz/option-parser'
import { deleteFile, saveUploads, UploadError } from '@/lib/storage'

export type ManageActionState = { error?: string; success?: string }

const titleSchema = z.string().trim().min(2, 'Название слишком короткое').max(200)
const offsetSchema = z.coerce
  .number()
  .int('Сдвиг задаётся целым числом дней')
  .min(0, 'Сдвиг не может быть отрицательным')
  .max(730, 'Слишком большой сдвиг')

function fail(error: unknown, fallback: string): ManageActionState {
  if (error instanceof z.ZodError) {
    return { error: error.issues[0]?.message ?? fallback }
  }
  if (error instanceof UploadError) return { error: error.message }
  return { error: fallback }
}

// ──────────────────────────────── Курсы ────────────────────────────────

export async function createCourseAction(
  _prev: ManageActionState,
  formData: FormData,
): Promise<ManageActionState> {
  await requireAdmin()

  let course
  try {
    const title = titleSchema.parse(formData.get('title'))
    const description = String(formData.get('description') ?? '').trim()

    // Slug должен быть уникален, но администратор его не вводит — добиваем
    // числовым суффиксом, а не заставляем придумывать другое название.
    const base = slugify(title)
    let slug = base
    for (let attempt = 2; attempt < 100; attempt += 1) {
      const taken = await db.course.findUnique({ where: { slug }, select: { id: true } })
      if (!taken) break
      slug = `${base}-${attempt}`
    }

    course = await db.course.create({
      data: { title, description, slug },
      select: { id: true },
    })
  } catch (error) {
    return fail(error, 'Не удалось создать курс')
  }

  revalidatePath('/manage/courses')
  redirect(`/manage/courses/${course.id}`)
}

export async function updateCourseAction(
  _prev: ManageActionState,
  formData: FormData,
): Promise<ManageActionState> {
  await requireAdmin()
  const courseId = String(formData.get('courseId') ?? '')

  try {
    await db.course.update({
      where: { id: courseId },
      data: {
        title: titleSchema.parse(formData.get('title')),
        description: String(formData.get('description') ?? '').trim(),
        isPublished: formData.get('isPublished') === 'on',
        sequentialAccess: formData.get('sequentialAccess') === 'on',
      },
    })
  } catch (error) {
    return fail(error, 'Не удалось сохранить курс')
  }

  revalidatePath(`/manage/courses/${courseId}`)
  return { success: 'Курс сохранён' }
}

// ──────────────────────────────── Модули ────────────────────────────────

export async function createModuleAction(
  _prev: ManageActionState,
  formData: FormData,
): Promise<ManageActionState> {
  await requireAdmin()
  const courseId = String(formData.get('courseId') ?? '')

  try {
    const last = await db.module.findFirst({
      where: { courseId },
      orderBy: { order: 'desc' },
      select: { order: true },
    })

    await db.module.create({
      data: {
        courseId,
        title: titleSchema.parse(formData.get('title')),
        openOffsetDays: offsetSchema.parse(formData.get('openOffsetDays') || 0),
        order: (last?.order ?? 0) + 1,
      },
    })
  } catch (error) {
    return fail(error, 'Не удалось добавить модуль')
  }

  revalidatePath(`/manage/courses/${courseId}`)
  return { success: 'Модуль добавлен' }
}

export async function updateModuleAction(
  _prev: ManageActionState,
  formData: FormData,
): Promise<ManageActionState> {
  await requireAdmin()
  const moduleId = String(formData.get('moduleId') ?? '')
  const courseId = String(formData.get('courseId') ?? '')

  try {
    await db.module.update({
      where: { id: moduleId },
      data: {
        title: titleSchema.parse(formData.get('title')),
        openOffsetDays: offsetSchema.parse(formData.get('openOffsetDays') || 0),
      },
    })
  } catch (error) {
    return fail(error, 'Не удалось сохранить модуль')
  }

  revalidatePath(`/manage/courses/${courseId}`)
  return { success: 'Модуль сохранён' }
}

export async function deleteModuleAction(formData: FormData): Promise<void> {
  await requireAdmin()
  const moduleId = String(formData.get('moduleId') ?? '')
  const courseId = String(formData.get('courseId') ?? '')

  await db.module.delete({ where: { id: moduleId } })
  revalidatePath(`/manage/courses/${courseId}`)
}

// ──────────────────────────────── Уроки ────────────────────────────────

export async function saveLessonAction(
  _prev: ManageActionState,
  formData: FormData,
): Promise<ManageActionState> {
  await requireAdmin()
  const courseId = String(formData.get('courseId') ?? '')
  const moduleId = String(formData.get('moduleId') ?? '')
  const lessonId = String(formData.get('lessonId') ?? '')

  try {
    const title = titleSchema.parse(formData.get('title'))
    const contentHtml = sanitizeLessonHtml(String(formData.get('contentHtml') ?? ''))
    const videoUrl = String(formData.get('videoUrl') ?? '').trim() || null

    if (videoUrl && !/^https:\/\//.test(videoUrl)) {
      return { error: 'Ссылка на видео должна начинаться с https://' }
    }

    let targetId = lessonId
    if (lessonId) {
      await db.lesson.update({
        where: { id: lessonId },
        data: { title, contentHtml, videoUrl },
      })
    } else {
      const last = await db.lesson.findFirst({
        where: { moduleId },
        orderBy: { order: 'desc' },
        select: { order: true },
      })
      const created = await db.lesson.create({
        data: {
          moduleId,
          title,
          contentHtml,
          videoUrl,
          order: (last?.order ?? 0) + 1,
        },
        select: { id: true },
      })
      targetId = created.id
    }

    const files = formData
      .getAll('attachments')
      .filter((entry): entry is File => entry instanceof File && entry.size > 0)

    if (files.length > 0) {
      const stored = await saveUploads(files)
      await db.lessonAttachment.createMany({
        data: stored.map((file) => ({ ...file, lessonId: targetId })),
      })
    }
  } catch (error) {
    return fail(error, 'Не удалось сохранить урок')
  }

  revalidatePath(`/manage/courses/${courseId}`)
  return { success: 'Урок сохранён' }
}

export async function deleteLessonAction(formData: FormData): Promise<void> {
  await requireAdmin()
  const lessonId = String(formData.get('lessonId') ?? '')
  const courseId = String(formData.get('courseId') ?? '')

  // Файлы удаляются из хранилища явно: каскад в БД про диск не знает.
  const attachments = await db.lessonAttachment.findMany({
    where: { lessonId },
    select: { storageKey: true },
  })

  await db.lesson.delete({ where: { id: lessonId } })
  await Promise.all(attachments.map((file) => deleteFile(file.storageKey)))

  revalidatePath(`/manage/courses/${courseId}`)
}

export async function deleteAttachmentAction(
  formData: FormData,
): Promise<void> {
  await requireAdmin()
  const attachmentId = String(formData.get('attachmentId') ?? '')
  const courseId = String(formData.get('courseId') ?? '')

  const attachment = await db.lessonAttachment.findUnique({
    where: { id: attachmentId },
    select: { storageKey: true },
  })
  if (!attachment) return

  await db.lessonAttachment.delete({ where: { id: attachmentId } })
  await deleteFile(attachment.storageKey)

  revalidatePath(`/manage/courses/${courseId}`)
}

// ──────────────────────────────── Задания ────────────────────────────────

export async function saveAssignmentAction(
  _prev: ManageActionState,
  formData: FormData,
): Promise<ManageActionState> {
  await requireAdmin()
  const courseId = String(formData.get('courseId') ?? '')
  const moduleId = String(formData.get('moduleId') ?? '')
  const assignmentId = String(formData.get('assignmentId') ?? '')

  try {
    const data = {
      title: titleSchema.parse(formData.get('title')),
      descriptionHtml: sanitizeLessonHtml(
        String(formData.get('descriptionHtml') ?? ''),
      ),
      dueOffsetDays: offsetSchema.parse(formData.get('dueOffsetDays') || 7),
      allowLateSubmission: formData.get('allowLateSubmission') === 'on',
      requiresFile: formData.get('requiresFile') === 'on',
    }

    if (assignmentId) {
      await db.assignment.update({ where: { id: assignmentId }, data })
    } else {
      const last = await db.assignment.findFirst({
        where: { moduleId },
        orderBy: { order: 'desc' },
        select: { order: true },
      })
      await db.assignment.create({
        data: { ...data, moduleId, order: (last?.order ?? 0) + 1 },
      })
    }
  } catch (error) {
    return fail(error, 'Не удалось сохранить задание')
  }

  revalidatePath(`/manage/courses/${courseId}`)
  return { success: 'Задание сохранено' }
}

export async function deleteAssignmentAction(
  formData: FormData,
): Promise<void> {
  await requireAdmin()
  const assignmentId = String(formData.get('assignmentId') ?? '')
  const courseId = String(formData.get('courseId') ?? '')

  await db.assignment.delete({ where: { id: assignmentId } })
  revalidatePath(`/manage/courses/${courseId}`)
}

// ──────────────────────────────── Тесты ────────────────────────────────

export async function saveQuizAction(
  _prev: ManageActionState,
  formData: FormData,
): Promise<ManageActionState> {
  await requireAdmin()
  const courseId = String(formData.get('courseId') ?? '')
  const moduleId = String(formData.get('moduleId') ?? '')

  try {
    const title = titleSchema.parse(formData.get('title'))
    const passingScorePercent = z.coerce
      .number()
      .int()
      .min(1, 'Проходной балл — от 1%')
      .max(100, 'Проходной балл — не больше 100%')
      .parse(formData.get('passingScorePercent') || 70)
    const maxAttempts = z.coerce
      .number()
      .int()
      .min(1, 'Нужна хотя бы одна попытка')
      .max(20)
      .parse(formData.get('maxAttempts') || 3)

    await db.quiz.upsert({
      where: { moduleId },
      create: { moduleId, title, passingScorePercent, maxAttempts },
      update: { title, passingScorePercent, maxAttempts },
    })
  } catch (error) {
    return fail(error, 'Не удалось сохранить тест')
  }

  revalidatePath(`/manage/courses/${courseId}`)
  return { success: 'Тест сохранён' }
}

export async function addQuestionAction(
  _prev: ManageActionState,
  formData: FormData,
): Promise<ManageActionState> {
  await requireAdmin()
  const courseId = String(formData.get('courseId') ?? '')
  const quizId = String(formData.get('quizId') ?? '')

  try {
    const text = z
      .string()
      .trim()
      .min(3, 'Текст вопроса слишком короткий')
      .parse(formData.get('text'))

    const parsed = parseOptionLines(String(formData.get('options') ?? ''))
    if ('error' in parsed) return { error: parsed.error }

    const last = await db.quizQuestion.findFirst({
      where: { quizId },
      orderBy: { order: 'desc' },
      select: { order: true },
    })

    const correctCount = parsed.options.filter((o) => o.isCorrect).length
    const kind =
      correctCount > 1
        ? QUESTION_KIND.MULTIPLE
        : parsed.options.length === 2
          ? QUESTION_KIND.BOOLEAN
          : QUESTION_KIND.SINGLE

    await db.quizQuestion.create({
      data: {
        quizId,
        text,
        kind,
        order: (last?.order ?? 0) + 1,
        options: {
          create: parsed.options.map((option, index) => ({
            text: option.text,
            isCorrect: option.isCorrect,
            order: index + 1,
          })),
        },
      },
    })
  } catch (error) {
    return fail(error, 'Не удалось добавить вопрос')
  }

  revalidatePath(`/manage/courses/${courseId}`)
  return { success: 'Вопрос добавлен' }
}

export async function deleteQuestionAction(formData: FormData): Promise<void> {
  await requireAdmin()
  const questionId = String(formData.get('questionId') ?? '')
  const courseId = String(formData.get('courseId') ?? '')

  await db.quizQuestion.delete({ where: { id: questionId } })
  revalidatePath(`/manage/courses/${courseId}`)
}
