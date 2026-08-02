'use server'

import { revalidatePath } from 'next/cache'
import { requireUser } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { SUBMISSION_STATUS } from '@/lib/domain/constants'
import { openModuleGate } from '@/lib/learn/access-gate'
import { gradeQuiz } from '@/lib/quiz/grading'
import { assignmentDueAt } from '@/lib/schedule/dates'
import { deleteFile, saveUploads, UploadError } from '@/lib/storage'

export type LearnActionState = {
  error?: string
  success?: string
  /** Итог попытки теста: несданный тест нельзя показывать как успех */
  quizPassed?: boolean
}

const NO_ACCESS = 'Материал недоступен: проверьте расписание потока'

/**
 * Каждое действие студента заново проходит полный шлюз доступа: активное
 * зачисление, активный поток, принадлежность модуля курсу и открытость модуля
 * по расписанию. Клиент не является источником истины — скрытая кнопка не
 * защищает от прямого вызова экшена с чужим идентификатором.
 */
async function loadStudentContext(cohortId: string, moduleId: string) {
  const user = await requireUser()
  const gate = await openModuleGate({ userId: user.id, cohortId, moduleId })
  if (!gate) return null

  return { user, gate }
}

// ──────────────────────────────── Уроки ────────────────────────────────

export async function markLessonCompleteAction(
  formData: FormData,
): Promise<void> {
  const cohortId = String(formData.get('cohortId') ?? '')
  const lessonId = String(formData.get('lessonId') ?? '')

  const lesson = await db.lesson.findUnique({
    where: { id: lessonId },
    select: { moduleId: true },
  })
  if (!lesson) return

  const context = await loadStudentContext(cohortId, lesson.moduleId)
  if (!context) return

  await db.lessonProgress.upsert({
    where: {
      enrollmentId_lessonId: {
        enrollmentId: context.gate.enrollmentId,
        lessonId,
      },
    },
    create: { enrollmentId: context.gate.enrollmentId, lessonId },
    update: {},
  })

  revalidatePath(`/learn/${cohortId}`)
  revalidatePath(`/learn/${cohortId}/lesson/${lessonId}`)
}

// ─────────────────────────── Домашние задания ───────────────────────────

export async function submitAssignmentAction(
  _prev: LearnActionState,
  formData: FormData,
): Promise<LearnActionState> {
  const cohortId = String(formData.get('cohortId') ?? '')
  const assignmentId = String(formData.get('assignmentId') ?? '')
  const textAnswer = String(formData.get('textAnswer') ?? '').trim()

  const assignment = await db.assignment.findUnique({
    where: { id: assignmentId },
    select: {
      moduleId: true,
      requiresFile: true,
      allowLateSubmission: true,
      dueOffsetDays: true,
    },
  })
  if (!assignment) return { error: 'Задание не найдено' }

  const context = await loadStudentContext(cohortId, assignment.moduleId)
  if (!context) return { error: NO_ACCESS }

  const files = formData
    .getAll('files')
    .filter((entry): entry is File => entry instanceof File && entry.size > 0)

  if (!textAnswer && files.length === 0) {
    return { error: 'Добавьте ответ текстом или приложите файл' }
  }
  if (assignment.requiresFile && files.length === 0) {
    return { error: 'К этому заданию нужно приложить файл' }
  }

  const dueAt = assignmentDueAt(
    context.gate.cohortStartDate,
    assignment.dueOffsetDays,
  )
  const now = new Date()
  const isLate = now.getTime() > dueAt.getTime()

  if (isLate && !assignment.allowLateSubmission) {
    return { error: 'Приём работ по этому заданию закрыт' }
  }

  const last = await db.submission.findFirst({
    where: { enrollmentId: context.gate.enrollmentId, assignmentId },
    orderBy: { attemptNumber: 'desc' },
    select: { attemptNumber: true, status: true },
  })

  // Переотправка возможна только после возврата на доработку: иначе студент
  // подменил бы работу, пока куратор её читает.
  if (last && last.status !== SUBMISSION_STATUS.REVISION_REQUESTED) {
    return {
      error:
        last.status === SUBMISSION_STATUS.APPROVED
          ? 'Работа уже зачтена'
          : 'Работа на проверке, дождитесь ответа куратора',
    }
  }

  let stored
  try {
    stored = await saveUploads(files)
  } catch (error) {
    if (error instanceof UploadError) return { error: error.message }
    return { error: 'Не удалось загрузить файлы. Попробуйте ещё раз.' }
  }

  try {
    await db.submission.create({
      data: {
        enrollmentId: context.gate.enrollmentId,
        assignmentId,
        attemptNumber: (last?.attemptNumber ?? 0) + 1,
        textAnswer,
        status: SUBMISSION_STATUS.SUBMITTED,
        isLate,
        submittedAt: now,
        files: { create: stored },
      },
    })
  } catch {
    // Двойной клик по «Отправить» ловится уникальным индексом
    // (enrollmentId, assignmentId, attemptNumber). Файлы проигравшей гонку
    // попытки не должны остаться сиротами в хранилище.
    await Promise.all(stored.map((file) => deleteFile(file.storageKey)))
    return {
      error: 'Работа уже отправлена. Обновите страницу, чтобы увидеть статус.',
    }
  }

  revalidatePath(`/learn/${cohortId}`)
  revalidatePath(`/learn/${cohortId}/assignment/${assignmentId}`)

  return { success: 'Работа отправлена на проверку' }
}

// ──────────────────────────────── Тесты ────────────────────────────────

export async function submitQuizAction(
  _prev: LearnActionState,
  formData: FormData,
): Promise<LearnActionState> {
  const cohortId = String(formData.get('cohortId') ?? '')
  const quizId = String(formData.get('quizId') ?? '')

  const quiz = await db.quiz.findUnique({
    where: { id: quizId },
    select: {
      moduleId: true,
      passingScorePercent: true,
      maxAttempts: true,
      questions: {
        orderBy: { order: 'asc' },
        select: {
          id: true,
          kind: true,
          options: { select: { id: true, isCorrect: true } },
        },
      },
    },
  })
  if (!quiz) return { error: 'Тест не найден' }
  if (quiz.questions.length === 0) return { error: 'В тесте нет вопросов' }

  const context = await loadStudentContext(cohortId, quiz.moduleId)
  if (!context) return { error: NO_ACCESS }

  const previous = await db.quizAttempt.findMany({
    where: { enrollmentId: context.gate.enrollmentId, quizId },
    select: { attemptNumber: true, isPassed: true },
  })

  if (previous.some((attempt) => attempt.isPassed)) {
    return { error: 'Тест уже сдан' }
  }
  if (previous.length >= quiz.maxAttempts) {
    return { error: 'Попытки исчерпаны' }
  }

  // Правильные варианты не покидают сервер до завершения попытки, поэтому
  // подобрать ответ по разметке страницы невозможно.
  const selection = new Map(
    quiz.questions.map((question) => [
      question.id,
      formData.getAll(`q_${question.id}`).map(String),
    ]),
  )
  const result = gradeQuiz(quiz.questions, selection, quiz.passingScorePercent)

  const attemptNumber =
    previous.reduce((max, attempt) => Math.max(max, attempt.attemptNumber), 0) + 1

  try {
    await db.quizAttempt.create({
      data: {
        enrollmentId: context.gate.enrollmentId,
        quizId,
        attemptNumber,
        scorePercent: result.scorePercent,
        isPassed: result.isPassed,
        completedAt: new Date(),
        answers: {
          create: result.graded.map((question) => ({
            questionId: question.questionId,
            selectedOptionIds: JSON.stringify(question.selectedIds),
            isCorrect: question.isCorrect,
          })),
        },
      },
    })
  } catch {
    // Уникальный индекс (enrollmentId, quizId, attemptNumber) отсекает вторую
    // параллельную отправку — студенту нужно понятное сообщение, а не 500
    return { error: 'Попытка уже засчитана. Обновите страницу.' }
  }

  revalidatePath(`/learn/${cohortId}`)
  revalidatePath(`/learn/${cohortId}/quiz/${quizId}`)

  const attemptsLeft = quiz.maxAttempts - previous.length - 1

  return {
    quizPassed: result.isPassed,
    success: result.isPassed
      ? `Тест сдан: ${result.scorePercent}%`
      : attemptsLeft > 0
        ? `Набрано ${result.scorePercent}%, для зачёта нужно ${quiz.passingScorePercent}%. Осталось попыток: ${attemptsLeft}.`
        : `Набрано ${result.scorePercent}%, для зачёта нужно ${quiz.passingScorePercent}%. Попытки закончились — напишите куратору.`,
  }
}
