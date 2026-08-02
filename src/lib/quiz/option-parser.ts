/**
 * Разбор вариантов ответа из текстового поля.
 *
 * Вопросы вводятся списком строк, где верный вариант помечен звёздочкой:
 *
 *   *Рост выручки
 *   Снижение издержек
 *   Смена рынка
 *
 * Это осознанный выбор в пользу скорости ввода: составитель курса заносит
 * десятки вопросов подряд, и текстовый список набирается быстрее, чем
 * динамическая форма с кнопками «добавить вариант». Тип вопроса выводится из
 * числа помеченных строк, отдельно его указывать не нужно.
 */

export type ParsedOption = { text: string; isCorrect: boolean }

export type ParseResult =
  | { options: ParsedOption[] }
  | { error: string }

const MAX_OPTIONS = 10

export function parseOptionLines(raw: string): ParseResult {
  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  if (lines.length < 2) {
    return { error: 'Нужно минимум два варианта ответа — по одному на строку' }
  }
  if (lines.length > MAX_OPTIONS) {
    return { error: `Слишком много вариантов, максимум ${MAX_OPTIONS}` }
  }

  const options: ParsedOption[] = lines.map((line) => {
    const isCorrect = line.startsWith('*')
    const text = (isCorrect ? line.slice(1) : line).trim()
    return { text, isCorrect }
  })

  if (options.some((option) => option.text.length === 0)) {
    return { error: 'У варианта ответа пустой текст' }
  }

  const correctCount = options.filter((option) => option.isCorrect).length
  if (correctCount === 0) {
    return { error: 'Отметьте верный вариант звёздочкой в начале строки' }
  }
  if (correctCount === options.length) {
    return { error: 'Верными не могут быть все варианты' }
  }

  const texts = options.map((option) => option.text.toLowerCase())
  if (new Set(texts).size !== texts.length) {
    return { error: 'Варианты ответа повторяются' }
  }

  return { options }
}
