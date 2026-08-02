'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { db } from '@/lib/db'
import {
  getDummyHash,
  hashPassword,
  verifyPassword,
} from '@/lib/auth/password'
import {
  createSession,
  destroyAllSessions,
  destroySession,
} from '@/lib/auth/session'
import { generateToken, hashToken, isExpired } from '@/lib/auth/tokens'
import {
  EMAIL_KIND,
  MIN_PASSWORD_LENGTH,
  PASSWORD_RESET_TTL_MINUTES,
  ROLE,
} from '@/lib/domain/constants'
import { passwordResetEmail } from '@/lib/mail/templates'
import { sendMail } from '@/lib/mail/transport'
import { checkRateLimit, clearRateLimit, formatRetryAfter } from '@/lib/rate-limit'

export type ActionState = { error?: string; success?: string }

const emailSchema = z
  .string()
  .trim()
  .min(1, 'Укажите email')
  .email('Проверьте формат email')

const passwordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Пароль должен быть не короче ${MIN_PASSWORD_LENGTH} символов`)
  .max(200, 'Пароль слишком длинный')

async function clientIp(): Promise<string> {
  const headerList = await headers()
  const forwarded = headerList.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || headerList.get('x-real-ip') || 'local'
}

/** Лимит на конкретную пару «адрес + IP»: защищает отдельный аккаунт. */
async function clientKey(prefix: string, identity: string): Promise<string> {
  return `${prefix}:${await clientIp()}:${identity.toLowerCase()}`
}

/**
 * Лимит на IP целиком. Без него перебор по одной-две попытки на каждый из
 * тысяч адресов не упирался ни в один счётчик: password spraying на входе и
 * рассылка писем на чужие адреса через форму восстановления.
 */
async function ipKey(prefix: string): Promise<string> {
  return `${prefix}:ip:${await clientIp()}`
}

function appUrl(path: string): string {
  const base = process.env.APP_URL ?? 'http://localhost:3000'
  return new URL(path, base).toString()
}

// ──────────────────────────────── Вход ────────────────────────────────

export async function loginAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const email = emailSchema.safeParse(formData.get('email'))
  const password = String(formData.get('password') ?? '')

  if (!email.success) {
    return { error: email.error.issues[0]?.message ?? 'Проверьте email' }
  }
  if (!password) {
    return { error: 'Введите пароль' }
  }

  // Два счётчика: узкий по аккаунту и широкий по IP. Первый защищает от
  // подбора пароля к конкретному человеку, второй — от перебора одного пароля
  // по всей базе адресов.
  const accountKey = await clientKey('login', email.data)
  const accountLimit = checkRateLimit(accountKey, 8, 15 * 60)
  const ipLimit = checkRateLimit(await ipKey('login'), 60, 15 * 60)

  if (!accountLimit.allowed || !ipLimit.allowed) {
    const retryAfter = Math.max(
      accountLimit.retryAfterSeconds,
      ipLimit.retryAfterSeconds,
    )
    return {
      error: `Слишком много попыток входа. Повторите через ${formatRetryAfter(retryAfter)}.`,
    }
  }

  const user = await db.user.findUnique({
    where: { email: email.data.toLowerCase() },
    select: { id: true, passwordHash: true, isActive: true, role: true },
  })

  // Одна и та же формулировка для «нет такого пользователя», «неверный пароль»
  // и «доступ отключён» — иначе форма входа становится справочником о том,
  // кто зарегистрирован на платформе.
  //
  // Одинаковой формулировки мало: scrypt считается всегда, даже когда
  // пользователя нет. Иначе несуществующий адрес отвечал бы мгновенно, а
  // существующий — через полное время вычисления, и адреса перебирались бы по
  // времени ответа в обход одинакового текста ошибки.
  const passwordMatches = await verifyPassword(
    password,
    user?.passwordHash ?? (await getDummyHash()),
  )
  const isValid = user !== null && user.isActive && passwordMatches

  if (!isValid) {
    return { error: 'Неверный email или пароль' }
  }

  clearRateLimit(accountKey)
  await createSession(user.id)
  redirect(user.role === ROLE.ADMIN ? '/manage/cohorts' : '/learn')
}

export async function logoutAction(): Promise<void> {
  await destroySession()
  redirect('/login')
}

// ─────────────────────────── Приглашение ───────────────────────────

export async function acceptInviteAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const token = String(formData.get('token') ?? '')
  const password = passwordSchema.safeParse(formData.get('password'))
  const confirm = String(formData.get('passwordConfirm') ?? '')
  const consent = formData.get('consent') === 'on'

  if (!password.success) {
    return { error: password.error.issues[0]?.message ?? 'Проверьте пароль' }
  }
  if (password.data !== confirm) {
    return { error: 'Пароли не совпадают' }
  }
  if (!consent) {
    return { error: 'Нужно согласие на обработку персональных данных' }
  }

  const invite = await db.inviteToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, userId: true, expiresAt: true, usedAt: true },
  })

  if (!invite || invite.usedAt || isExpired(invite.expiresAt)) {
    return { error: 'Ссылка недействительна или уже использована' }
  }

  const passwordHash = await hashPassword(password.data)

  await db.$transaction([
    db.user.update({
      where: { id: invite.userId },
      data: { passwordHash, consentAcceptedAt: new Date(), isActive: true },
    }),
    db.inviteToken.update({
      where: { id: invite.id },
      data: { usedAt: new Date() },
    }),
    // Остальные непринятые приглашения того же пользователя больше не нужны
    db.inviteToken.updateMany({
      where: { userId: invite.userId, usedAt: null },
      data: { usedAt: new Date() },
    }),
  ])

  await createSession(invite.userId)
  redirect('/learn')
}

// ──────────────────────── Восстановление пароля ────────────────────────

export async function requestPasswordResetAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const email = emailSchema.safeParse(formData.get('email'))
  if (!email.success) {
    return { error: email.error.issues[0]?.message ?? 'Проверьте email' }
  }

  // Ответ одинаков в любом случае: существование адреса на платформе не
  // подтверждается ни текстом, ни временем ответа.
  const genericSuccess = {
    success:
      'Если такой адрес зарегистрирован, письмо со ссылкой уже отправлено. Проверьте почту.',
  }

  const startedAt = Date.now()

  const ipLimit = checkRateLimit(await ipKey('reset'), 20, 30 * 60)
  const addressLimit = checkRateLimit(
    await clientKey('reset', email.data),
    4,
    30 * 60,
  )

  if (ipLimit.allowed && addressLimit.allowed) {
    const user = await db.user.findUnique({
      where: { email: email.data.toLowerCase() },
      select: { id: true, name: true, email: true, isActive: true },
    })

    if (user?.isActive) {
      const token = generateToken()
      await db.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(
            Date.now() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000,
          ),
        },
      })

      await sendMail(
        passwordResetEmail({
          to: user.email,
          name: user.name,
          resetUrl: appUrl(`/reset/${token}`),
        }),
      )

      await db.emailLog
        .create({
          data: {
            userId: user.id,
            kind: EMAIL_KIND.PASSWORD_RESET,
            refId: token.slice(0, 12),
          },
        })
        .catch(() => undefined)
    }
  }

  // Создание токена и отправка письма занимают заметное время, а для
  // незарегистрированного адреса не выполняются вовсе. Выравниваем ответ по
  // нижней границе, иначе по задержке видно, существует ли адрес.
  await padDuration(startedAt, RESET_RESPONSE_FLOOR_MS)

  return genericSuccess
}

const RESET_RESPONSE_FLOOR_MS = 700

async function padDuration(startedAt: number, floorMs: number): Promise<void> {
  const elapsed = Date.now() - startedAt
  if (elapsed >= floorMs) return
  await new Promise((resolve) => setTimeout(resolve, floorMs - elapsed))
}

export async function resetPasswordAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const token = String(formData.get('token') ?? '')
  const password = passwordSchema.safeParse(formData.get('password'))
  const confirm = String(formData.get('passwordConfirm') ?? '')

  if (!password.success) {
    return { error: password.error.issues[0]?.message ?? 'Проверьте пароль' }
  }
  if (password.data !== confirm) {
    return { error: 'Пароли не совпадают' }
  }

  const record = await db.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, userId: true, expiresAt: true, usedAt: true },
  })

  if (!record || record.usedAt || isExpired(record.expiresAt)) {
    return { error: 'Ссылка недействительна или устарела. Запросите новую.' }
  }

  const passwordHash = await hashPassword(password.data)

  await db.$transaction([
    db.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    }),
    db.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
  ])

  // Смена пароля завершает все активные сессии — на случай, если доступ к
  // аккаунту был у постороннего.
  await destroyAllSessions(record.userId)
  await createSession(record.userId)
  redirect('/learn')
}
