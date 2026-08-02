'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth/guards'
import { generateToken, hashToken } from '@/lib/auth/tokens'
import { db } from '@/lib/db'
import {
  EMAIL_KIND,
  ENROLLMENT_STATUS,
  INVITE_TTL_DAYS,
  ROLE,
  type Role,
} from '@/lib/domain/constants'
import { parseEnrollmentList } from '@/lib/domain/enrollment-list'
import { inviteEmail } from '@/lib/mail/templates'
import { sendMail } from '@/lib/mail/transport'

export type CohortActionState = { error?: string; success?: string }

const titleSchema = z.string().trim().min(2, 'Слишком короткое название').max(200)

function appUrl(path: string): string {
  return new URL(path, process.env.APP_URL ?? 'http://localhost:3000').toString()
}

// ──────────────────────────────── Потоки ────────────────────────────────

export async function createCohortAction(
  _prev: CohortActionState,
  formData: FormData,
): Promise<CohortActionState> {
  await requireAdmin()

  let cohort
  try {
    const courseId = String(formData.get('courseId') ?? '')
    if (!courseId) return { error: 'Выберите курс' }

    const startDate = new Date(String(formData.get('startDate') ?? ''))
    if (Number.isNaN(startDate.getTime())) {
      return { error: 'Укажите дату старта' }
    }

    cohort = await db.cohort.create({
      data: {
        courseId,
        title: titleSchema.parse(formData.get('title')),
        startDate,
      },
      select: { id: true },
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { error: error.issues[0]?.message ?? 'Проверьте поля' }
    }
    return { error: 'Не удалось создать поток' }
  }

  revalidatePath('/manage/cohorts')
  redirect(`/manage/cohorts/${cohort.id}`)
}

export async function updateCohortAction(
  _prev: CohortActionState,
  formData: FormData,
): Promise<CohortActionState> {
  await requireAdmin()
  const cohortId = String(formData.get('cohortId') ?? '')

  try {
    const startDate = new Date(String(formData.get('startDate') ?? ''))
    if (Number.isNaN(startDate.getTime())) {
      return { error: 'Укажите дату старта' }
    }

    await db.cohort.update({
      where: { id: cohortId },
      data: {
        title: titleSchema.parse(formData.get('title')),
        startDate,
        isActive: formData.get('isActive') === 'on',
      },
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { error: error.issues[0]?.message ?? 'Проверьте поля' }
    }
    return { error: 'Не удалось сохранить поток' }
  }

  revalidatePath(`/manage/cohorts/${cohortId}`)
  // Смена даты старта пересчитывает всё расписание — обновляем и кабинет
  revalidatePath(`/learn/${cohortId}`)
  return { success: 'Поток сохранён. Расписание пересчитано от новой даты.' }
}

// ──────────────────────────── Зачисление ────────────────────────────

export async function enrollStudentsAction(
  _prev: CohortActionState,
  formData: FormData,
): Promise<CohortActionState> {
  await requireAdmin()
  const cohortId = String(formData.get('cohortId') ?? '')

  const cohort = await db.cohort.findUnique({
    where: { id: cohortId },
    select: { title: true, course: { select: { title: true } } },
  })
  if (!cohort) return { error: 'Поток не найден' }

  const parsed = parseEnrollmentList(String(formData.get('emails') ?? ''))
  if ('error' in parsed) return { error: parsed.error }

  const valid = parsed.entries

  let invited = 0
  let reused = 0

  for (const entry of valid) {
    // Пользователь мог уже учиться на другом потоке — аккаунт переиспользуется,
    // второе приглашение с новым паролем ему не нужно.
    const existing = await db.user.findUnique({
      where: { email: entry.email },
      select: { id: true, passwordHash: true },
    })

    const user =
      existing ??
      (await db.user.create({
        data: { email: entry.email, name: entry.name, role: ROLE.STUDENT },
        select: { id: true, passwordHash: true },
      }))

    await db.enrollment.upsert({
      where: { cohortId_userId: { cohortId, userId: user.id } },
      create: { cohortId, userId: user.id },
      update: { status: ENROLLMENT_STATUS.ACTIVE },
    })

    if (user.passwordHash) {
      reused += 1
      continue
    }

    const sent = await sendInvite({
      userId: user.id,
      email: entry.email,
      name: entry.name,
      cohortTitle: cohort.title,
      courseTitle: cohort.course.title,
    })
    if (sent) invited += 1
  }

  revalidatePath(`/manage/cohorts/${cohortId}`)

  const parts = [`Зачислено: ${valid.length}`]
  if (invited > 0) parts.push(`приглашений отправлено: ${invited}`)
  if (reused > 0) parts.push(`уже с доступом: ${reused}`)
  return { success: `${parts.join(', ')}.` }
}

async function sendInvite(params: {
  userId: string
  email: string
  name: string
  cohortTitle: string
  courseTitle: string
}): Promise<boolean> {
  const token = generateToken()

  await db.inviteToken.create({
    data: {
      userId: params.userId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000),
    },
  })

  const sent = await sendMail(
    inviteEmail({
      to: params.email,
      name: params.name,
      cohortTitle: params.cohortTitle,
      courseTitle: params.courseTitle,
      inviteUrl: appUrl(`/invite/${token}`),
    }),
  )

  if (sent) {
    await db.emailLog
      .create({
        data: {
          userId: params.userId,
          kind: EMAIL_KIND.INVITE,
          refId: token.slice(0, 12),
        },
      })
      .catch(() => undefined)
  }

  return sent
}

export async function resendInviteAction(formData: FormData): Promise<void> {
  await requireAdmin()
  const cohortId = String(formData.get('cohortId') ?? '')
  const userId = String(formData.get('userId') ?? '')

  const enrollment = await db.enrollment.findUnique({
    where: { cohortId_userId: { cohortId, userId } },
    select: {
      user: { select: { id: true, email: true, name: true } },
      cohort: { select: { title: true, course: { select: { title: true } } } },
    },
  })
  if (!enrollment) return

  // Старые приглашения гасим: активной должна оставаться одна ссылка.
  await db.inviteToken.updateMany({
    where: { userId, usedAt: null },
    data: { usedAt: new Date() },
  })

  await sendInvite({
    userId: enrollment.user.id,
    email: enrollment.user.email,
    name: enrollment.user.name,
    cohortTitle: enrollment.cohort.title,
    courseTitle: enrollment.cohort.course.title,
  })

  revalidatePath(`/manage/cohorts/${cohortId}`)
}

export async function setEnrollmentStatusAction(
  formData: FormData,
): Promise<void> {
  await requireAdmin()
  const cohortId = String(formData.get('cohortId') ?? '')
  const userId = String(formData.get('userId') ?? '')
  const status = String(formData.get('status') ?? '')

  const allowed: string[] = Object.values(ENROLLMENT_STATUS)
  if (!allowed.includes(status)) return

  await db.enrollment.update({
    where: { cohortId_userId: { cohortId, userId } },
    data: { status },
  })

  revalidatePath(`/manage/cohorts/${cohortId}`)
}

// ──────────────────────────────── Кураторы ────────────────────────────────

export async function assignCuratorAction(
  _prev: CohortActionState,
  formData: FormData,
): Promise<CohortActionState> {
  await requireAdmin()
  const cohortId = String(formData.get('cohortId') ?? '')
  const userId = String(formData.get('userId') ?? '')

  if (!userId) return { error: 'Выберите куратора' }

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { role: true, name: true },
  })
  if (!user) return { error: 'Пользователь не найден' }
  if (user.role !== ROLE.CURATOR && user.role !== ROLE.ADMIN) {
    return { error: 'Назначить куратором можно только куратора или администратора' }
  }

  await db.cohortCurator.upsert({
    where: { cohortId_userId: { cohortId, userId } },
    create: { cohortId, userId },
    update: {},
  })

  revalidatePath(`/manage/cohorts/${cohortId}`)
  return { success: `${user.name} назначен куратором потока` }
}

export async function removeCuratorAction(formData: FormData): Promise<void> {
  await requireAdmin()
  const cohortId = String(formData.get('cohortId') ?? '')
  const userId = String(formData.get('userId') ?? '')

  await db.cohortCurator.deleteMany({ where: { cohortId, userId } })
  revalidatePath(`/manage/cohorts/${cohortId}`)
}

// ──────────────────────────────── Люди ────────────────────────────────

export async function createStaffAction(
  _prev: CohortActionState,
  formData: FormData,
): Promise<CohortActionState> {
  await requireAdmin()

  const email = z
    .string()
    .trim()
    .email('Проверьте формат email')
    .safeParse(String(formData.get('email') ?? '').toLowerCase())
  const name = z
    .string()
    .trim()
    .min(2, 'Укажите имя')
    .safeParse(formData.get('name'))
  const role = String(formData.get('role') ?? '') as Role

  if (!email.success) return { error: email.error.issues[0]?.message ?? 'Проверьте email' }
  if (!name.success) return { error: name.error.issues[0]?.message ?? 'Укажите имя' }
  if (role !== ROLE.CURATOR && role !== ROLE.ADMIN) {
    return { error: 'Выберите роль' }
  }

  const existing = await db.user.findUnique({
    where: { email: email.data },
    select: { id: true },
  })
  if (existing) {
    await db.user.update({ where: { id: existing.id }, data: { role } })
    revalidatePath('/manage/people')
    return { success: 'Роль пользователя обновлена' }
  }

  const user = await db.user.create({
    data: { email: email.data, name: name.data, role },
    select: { id: true },
  })

  const token = generateToken()
  await db.inviteToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000),
    },
  })

  await sendMail(
    inviteEmail({
      to: email.data,
      name: name.data,
      cohortTitle: 'команда',
      courseTitle: 'MSA Consulting',
      inviteUrl: appUrl(`/invite/${token}`),
    }),
  )

  revalidatePath('/manage/people')
  return { success: `Приглашение отправлено на ${email.data}` }
}
