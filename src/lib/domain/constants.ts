// Допустимые значения строковых полей-статусов из schema.prisma.
// Prisma enum не используется ради переносимости SQLite -> PostgreSQL,
// поэтому инварианты значений держатся здесь.

export const ROLE = {
  STUDENT: 'STUDENT',
  CURATOR: 'CURATOR',
  ADMIN: 'ADMIN',
} as const
export type Role = (typeof ROLE)[keyof typeof ROLE]

export const ENROLLMENT_STATUS = {
  ACTIVE: 'ACTIVE',
  COMPLETED: 'COMPLETED',
  WITHDRAWN: 'WITHDRAWN',
} as const
export type EnrollmentStatus =
  (typeof ENROLLMENT_STATUS)[keyof typeof ENROLLMENT_STATUS]

export const SUBMISSION_STATUS = {
  SUBMITTED: 'SUBMITTED',
  APPROVED: 'APPROVED',
  REVISION_REQUESTED: 'REVISION_REQUESTED',
} as const
export type SubmissionStatus =
  (typeof SUBMISSION_STATUS)[keyof typeof SUBMISSION_STATUS]

export const REVIEW_VERDICT = {
  APPROVED: 'APPROVED',
  REVISION_REQUESTED: 'REVISION_REQUESTED',
} as const
export type ReviewVerdict =
  (typeof REVIEW_VERDICT)[keyof typeof REVIEW_VERDICT]

export const QUESTION_KIND = {
  SINGLE: 'SINGLE',
  MULTIPLE: 'MULTIPLE',
  BOOLEAN: 'BOOLEAN',
} as const
export type QuestionKind = (typeof QUESTION_KIND)[keyof typeof QUESTION_KIND]

// ──────────────────────── Разбор значений из БД ────────────────────────
//
// В схеме статусы — обычные строки (см. комментарий в schema.prisma), поэтому
// на границе чтения из Prisma значение нужно проверять, а не приводить через
// `as`. Каст молчит на неизвестном значении, и оно доезжает до логики: в
// оценке теста это означало бы неверно засчитанную попытку без единой ошибки.

function makeParser<T extends string>(
  allowed: Readonly<Record<string, T>>,
  fallback: T,
  label: string,
) {
  const values = new Set<string>(Object.values(allowed))

  return (raw: string): T => {
    if (values.has(raw)) return raw as T
    console.error(
      `[domain] Неизвестное значение ${label}: ${JSON.stringify(raw)}. Используется ${fallback}.`,
    )
    return fallback
  }
}

/**
 * Неизвестный тип вопроса трактуется как SINGLE — самое строгое правило
 * (ровно один верный ответ). Ошибка в данных не должна раздавать зачёты.
 */
export const parseQuestionKind = makeParser(
  QUESTION_KIND,
  QUESTION_KIND.SINGLE,
  'QuestionKind',
)

/** Неизвестный статус работы считается неотправленной, а не зачтённой. */
export const parseSubmissionStatus = makeParser(
  SUBMISSION_STATUS,
  SUBMISSION_STATUS.SUBMITTED,
  'SubmissionStatus',
)

export const parseEnrollmentStatus = makeParser(
  ENROLLMENT_STATUS,
  ENROLLMENT_STATUS.ACTIVE,
  'EnrollmentStatus',
)

/** Неизвестная роль понижается до студента — минимальные права. */
export const parseRole = makeParser(ROLE, ROLE.STUDENT, 'Role')

export const EMAIL_KIND = {
  INVITE: 'INVITE',
  REVIEW_DONE: 'REVIEW_DONE',
  DEADLINE_REMINDER: 'DEADLINE_REMINDER',
  PASSWORD_RESET: 'PASSWORD_RESET',
} as const
export type EmailKind = (typeof EMAIL_KIND)[keyof typeof EMAIL_KIND]

// ─────────────────────────── Человекочитаемые подписи ───────────────────────

export const ROLE_LABEL: Record<Role, string> = {
  STUDENT: 'Студент',
  CURATOR: 'Куратор',
  ADMIN: 'Администратор',
}

export const SUBMISSION_STATUS_LABEL: Record<SubmissionStatus, string> = {
  SUBMITTED: 'На проверке',
  APPROVED: 'Зачтено',
  REVISION_REQUESTED: 'На доработку',
}

export const ENROLLMENT_STATUS_LABEL: Record<EnrollmentStatus, string> = {
  ACTIVE: 'Учится',
  COMPLETED: 'Завершил',
  WITHDRAWN: 'Отчислен',
}

export const QUESTION_KIND_LABEL: Record<QuestionKind, string> = {
  SINGLE: 'Один верный ответ',
  MULTIPLE: 'Несколько верных ответов',
  BOOLEAN: 'Верно / неверно',
}

/**
 * Состояние ячейки в таблице прогресса потока.
 *
 * Живёт здесь, а не рядом с построением отчёта: тот модуль помечен
 * `server-only`, и стоило бы компоненту таблицы стать клиентским, сборка
 * упала бы на импорте с невнятной ошибкой.
 */
export const CELL_STATE = {
  APPROVED: 'APPROVED',
  IN_REVIEW: 'IN_REVIEW',
  REVISION: 'REVISION',
  NOT_SUBMITTED: 'NOT_SUBMITTED',
  NOTHING_REQUIRED: 'NOTHING_REQUIRED',
} as const
export type CellState = (typeof CELL_STATE)[keyof typeof CELL_STATE]

// ──────────────────────────────── Лимиты ────────────────────────────────

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024

export const ALLOWED_UPLOAD_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/zip',
] as const

export const SESSION_TTL_DAYS = 30
export const INVITE_TTL_DAYS = 7
export const PASSWORD_RESET_TTL_MINUTES = 60
export const MIN_PASSWORD_LENGTH = 10
