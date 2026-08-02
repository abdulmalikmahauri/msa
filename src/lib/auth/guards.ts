import 'server-only'

import { redirect } from 'next/navigation'
import { db } from '@/lib/db'
import { ROLE, type Role } from '@/lib/domain/constants'
import { getCurrentUser, type SessionUser } from './session'

/**
 * Все проверки доступа живут здесь и вызываются на сервере в каждом Server
 * Action и route handler. Клиентские компоненты никогда не являются источником
 * истины о правах: скрытая кнопка не защищает эндпоинт.
 */

export class ForbiddenError extends Error {
  constructor(message = 'Недостаточно прав') {
    super(message)
    this.name = 'ForbiddenError'
  }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  return user
}

export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const user = await requireUser()
  if (!roles.includes(user.role)) redirect('/')
  return user
}

export async function requireAdmin(): Promise<SessionUser> {
  return requireRole(ROLE.ADMIN)
}

/** Администратор и куратор попадают в раздел проверки работ. */
export async function requireStaff(): Promise<SessionUser> {
  return requireRole(ROLE.ADMIN, ROLE.CURATOR)
}

/**
 * Может ли пользователь проверять работы этого потока. Принимает минимальную
 * форму пользователя, чтобы вызываться и из route handler, где полной сессии
 * под рукой нет.
 */
export type Principal = { id: string; role: Role }

export async function canManageCohort(
  user: Principal,
  cohortId: string,
): Promise<boolean> {
  if (user.role === ROLE.ADMIN) return true
  if (user.role !== ROLE.CURATOR) return false

  const link = await db.cohortCurator.findUnique({
    where: { cohortId_userId: { cohortId, userId: user.id } },
    select: { id: true },
  })
  return link !== null
}

export async function requireCohortManagement(
  user: Principal,
  cohortId: string,
): Promise<void> {
  if (!(await canManageCohort(user, cohortId))) {
    throw new ForbiddenError('Нет доступа к этому потоку')
  }
}

/** Список id потоков, доступных куратору. Администратору — все. */
export async function listManagedCohortIds(
  user: Principal,
): Promise<string[]> {
  if (user.role === ROLE.ADMIN) {
    const cohorts = await db.cohort.findMany({ select: { id: true } })
    return cohorts.map((c) => c.id)
  }

  if (user.role !== ROLE.CURATOR) return []

  const links = await db.cohortCurator.findMany({
    where: { userId: user.id },
    select: { cohortId: true },
  })
  return links.map((l) => l.cohortId)
}
