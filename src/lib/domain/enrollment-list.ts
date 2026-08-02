import { z } from 'zod'

/**
 * Разбор списка для зачисления.
 *
 * Принимает и голый «student@example.ru», и «Иван Петров <student@example.ru>»:
 * администратор вставляет список из письма или таблицы, и заставлять его
 * вручную вычищать имена — лишняя работа на каждом потоке.
 */

export type EnrollmentEntry = { email: string; name: string }
export type EnrollmentParseResult =
  | { entries: EnrollmentEntry[] }
  | { error: string }

const emailSchema = z.string().email()

export function parseEnrollmentList(raw: string): EnrollmentParseResult {
  const lines = raw
    .split('\n')
    .flatMap((line) => line.split(/[,;]/))
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  if (lines.length === 0) {
    return { error: 'Добавьте хотя бы один адрес' }
  }

  const entries: EnrollmentEntry[] = []
  const seen = new Set<string>()

  for (const line of lines) {
    const angled = line.match(/^(.*?)\s*<([^>]+)>$/)
    const email = (angled?.[2] ?? line).trim().toLowerCase()

    if (!emailSchema.safeParse(email).success) {
      return { error: `Не похоже на email: «${line}»` }
    }

    // Дубликат в списке — не ошибка, просто пропускаем: вставленный из таблицы
    // список часто содержит повторы.
    if (seen.has(email)) continue
    seen.add(email)

    const name = angled?.[1]?.trim()
    entries.push({
      // Без имени берём часть до @: обращение «уважаемый пользователь»
      // в письме о зачислении выглядит хуже, чем неточное имя.
      email,
      name: name || email.split('@')[0] || email,
    })
  }

  return { entries }
}
