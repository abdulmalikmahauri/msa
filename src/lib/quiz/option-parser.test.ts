import { describe, expect, test } from 'vitest'
import { parseOptionLines } from './option-parser'

function options(result: ReturnType<typeof parseOptionLines>) {
  if ('error' in result) throw new Error(`Ожидались варианты, получено: ${result.error}`)
  return result.options
}

function error(result: ReturnType<typeof parseOptionLines>) {
  if (!('error' in result)) throw new Error('Ожидалась ошибка')
  return result.error
}

describe('parseOptionLines', () => {
  test('разбирает варианты и отмечает верный', () => {
    const parsed = options(
      parseOptionLines('*Рост выручки\nСнижение издержек\nСмена рынка'),
    )

    expect(parsed).toEqual([
      { text: 'Рост выручки', isCorrect: true },
      { text: 'Снижение издержек', isCorrect: false },
      { text: 'Смена рынка', isCorrect: false },
    ])
  })

  test('поддерживает несколько верных вариантов', () => {
    const parsed = options(parseOptionLines('*Первый\n*Второй\nТретий'))

    expect(parsed.filter((o) => o.isCorrect)).toHaveLength(2)
  })

  test('игнорирует пустые строки и лишние пробелы', () => {
    const parsed = options(parseOptionLines('  *Да  \n\n\n   Нет   \n'))

    expect(parsed).toEqual([
      { text: 'Да', isCorrect: true },
      { text: 'Нет', isCorrect: false },
    ])
  })

  test('требует минимум два варианта', () => {
    expect(error(parseOptionLines('*Единственный'))).toMatch(/минимум два/)
  })

  test('требует отметить верный вариант', () => {
    expect(error(parseOptionLines('Первый\nВторой'))).toMatch(/звёздочкой/)
  })

  test('не принимает все варианты как верные', () => {
    expect(error(parseOptionLines('*Первый\n*Второй'))).toMatch(/все варианты/)
  })

  test('не принимает вариант из одной звёздочки', () => {
    expect(error(parseOptionLines('*\nВторой'))).toMatch(/пустой текст/)
  })

  test('ловит повторяющиеся варианты без учёта регистра', () => {
    expect(error(parseOptionLines('*Да\nда'))).toMatch(/повторяются/)
  })

  test('ограничивает число вариантов', () => {
    const many = ['*Верный', ...Array.from({ length: 12 }, (_, i) => `Вариант ${i}`)]

    expect(error(parseOptionLines(many.join('\n')))).toMatch(/максимум/)
  })

  test('пустой ввод даёт понятную ошибку, а не пустой список', () => {
    expect(error(parseOptionLines(''))).toMatch(/минимум два/)
  })
})
