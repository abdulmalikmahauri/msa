import 'server-only'

/**
 * Ограничение частоты попыток входа и запросов сброса пароля.
 *
 * Счётчики живут в памяти процесса. Для MVP на одном инстансе этого
 * достаточно; при переезде на несколько инстансов место замены — этот модуль
 * (Redis или таблица в БД), вызывающий код не меняется.
 */

type Bucket = { count: number; resetAt: number }

const buckets = new Map<string, Bucket>()

// Чтобы карта не росла бесконечно от перебора несуществующих адресов
const MAX_BUCKETS = 10_000

function sweep(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key)
  }
}

export type RateLimitResult = {
  allowed: boolean
  retryAfterSeconds: number
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): RateLimitResult {
  const now = Date.now()
  const existing = buckets.get(key)

  if (!existing || existing.resetAt <= now) {
    if (buckets.size >= MAX_BUCKETS) sweep(now)
    buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 })
    return { allowed: true, retryAfterSeconds: 0 }
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000),
    }
  }

  existing.count += 1
  return { allowed: true, retryAfterSeconds: 0 }
}

/** Сбрасывает счётчик — вызывается после успешного входа. */
export function clearRateLimit(key: string): void {
  buckets.delete(key)
}

export function formatRetryAfter(seconds: number): string {
  if (seconds < 60) return `${seconds} с`
  return `${Math.ceil(seconds / 60)} мин`
}
