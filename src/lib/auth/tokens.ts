import { createHash, randomBytes } from 'node:crypto'

// Одноразовые токены (сессия, приглашение, сброс пароля) выдаются пользователю
// в открытом виде, а в БД кладётся только SHA-256. Утечка дампа базы не даёт
// возможности войти под чужой сессией или принять чужое приглашение.
//
// SHA-256 без соли здесь достаточно: токен — 256 бит криптослучайности, у него
// нет словаря для перебора, в отличие от пароля.

const TOKEN_BYTES = 32

export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url')
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function isExpired(expiresAt: Date, now: Date = new Date()): boolean {
  return expiresAt.getTime() <= now.getTime()
}
