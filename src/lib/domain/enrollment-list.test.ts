import { describe, expect, test } from 'vitest'
import { parseEnrollmentList } from './enrollment-list'

function entries(result: ReturnType<typeof parseEnrollmentList>) {
  if ('error' in result) throw new Error(`Ожидался список, получено: ${result.error}`)
  return result.entries
}

function error(result: ReturnType<typeof parseEnrollmentList>) {
  if (!('error' in result)) throw new Error('Ожидалась ошибка')
  return result.error
}

describe('parseEnrollmentList', () => {
  test('разбирает голые адреса по строкам', () => {
    expect(entries(parseEnrollmentList('a@msa.ru\nb@msa.ru'))).toEqual([
      { email: 'a@msa.ru', name: 'a' },
      { email: 'b@msa.ru', name: 'b' },
    ])
  })

  test('разбирает формат «Имя <email>»', () => {
    expect(
      entries(parseEnrollmentList('Иван Петров <ivan@msa.ru>')),
    ).toEqual([{ email: 'ivan@msa.ru', name: 'Иван Петров' }])
  })

  test('принимает список через запятую и точку с запятой', () => {
    expect(
      entries(parseEnrollmentList('a@msa.ru, b@msa.ru; c@msa.ru')),
    ).toHaveLength(3)
  })

  test('приводит адрес к нижнему регистру', () => {
    expect(entries(parseEnrollmentList('Ivan@MSA.RU'))[0]?.email).toBe(
      'ivan@msa.ru',
    )
  })

  test('пропускает повторы, а не падает на них', () => {
    const parsed = entries(
      parseEnrollmentList('a@msa.ru\nA@MSA.ru\nИван <a@msa.ru>'),
    )

    expect(parsed).toHaveLength(1)
  })

  test('игнорирует пустые строки и лишние пробелы', () => {
    expect(entries(parseEnrollmentList('\n\n  a@msa.ru  \n\n'))).toEqual([
      { email: 'a@msa.ru', name: 'a' },
    ])
  })

  test('сообщает, какая именно строка не разобралась', () => {
    expect(error(parseEnrollmentList('a@msa.ru\nне-адрес'))).toContain(
      'не-адрес',
    )
  })

  test('пустой ввод даёт ошибку, а не пустой список', () => {
    expect(error(parseEnrollmentList('   \n  '))).toMatch(/хотя бы один/)
  })

  test('не принимает адрес без домена', () => {
    expect(error(parseEnrollmentList('ivan@'))).toMatch(/Не похоже на email/)
  })
})
