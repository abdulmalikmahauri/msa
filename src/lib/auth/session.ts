import 'server-only'

import { cookies } from 'next/headers'
import { cache } from 'react'
import { db } from '@/lib/db'
import { parseRole, SESSION_TTL_DAYS, type Role } from '@/lib/domain/constants'
import { generateToken, hashToken } from './tokens'

const SESSION_COOKIE = 'msa_session'

export type SessionUser = {
  id: string
  email: string
  name: string
  role: Role
  consentAcceptedAt: Date | null
}

export async function createSession(userId: string): Promise<void> {
  const token = generateToken()
  const expiresAt = new Date(
    Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
  )

  await db.session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt },
  })

  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  })
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value

  if (token) {
    await db.session.deleteMany({ where: { tokenHash: hashToken(token) } })
  }

  cookieStore.delete(SESSION_COOKIE)
}

/** Завершает все сессии пользователя — при смене пароля. */
export async function destroyAllSessions(userId: string): Promise<void> {
  await db.session.deleteMany({ where: { userId } })
}

/**
 * Текущий пользователь или null. `cache` схлопывает повторные вызовы в пределах
 * одного рендера: layout и страница спрашивают сессию независимо, запрос к БД
 * при этом один.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (!token) return null

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      expiresAt: true,
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          isActive: true,
          consentAcceptedAt: true,
        },
      },
    },
  })

  if (!session) return null
  if (session.expiresAt.getTime() <= Date.now()) return null
  if (!session.user.isActive) return null

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    // Роль проверяется, а не приводится: неизвестное значение в базе должно
    // понижать права до студента, а не проходить в систему как есть
    role: parseRole(session.user.role),
    consentAcceptedAt: session.user.consentAcceptedAt,
  }
})

/** Удаляет протухшие сессии. Вызывается из фонового обслуживания. */
export async function pruneExpiredSessions(): Promise<number> {
  const { count } = await db.session.deleteMany({
    where: { expiresAt: { lte: new Date() } },
  })
  return count
}
