import { describe, expect, test } from 'vitest'
import { hashPassword, verifyPassword } from './password'

describe('hashPassword', () => {
  test('возвращает хеш в формате scrypt$salt$hash', async () => {
    const hash = await hashPassword('Кот-в-мешке-2026')
    const parts = hash.split('$')

    expect(parts[0]).toBe('scrypt')
    expect(parts[1]).toMatch(/^[0-9a-f]{32}$/)
    expect(parts[2]).toMatch(/^[0-9a-f]{128}$/)
  })

  test('на один и тот же пароль даёт разные хеши — соль случайна', async () => {
    const a = await hashPassword('одинаковый-пароль')
    const b = await hashPassword('одинаковый-пароль')

    expect(a).not.toBe(b)
  })

  test('не содержит исходный пароль', async () => {
    const hash = await hashPassword('секретная-фраза')

    expect(hash).not.toContain('секретная-фраза')
  })
})

describe('verifyPassword', () => {
  test('принимает верный пароль', async () => {
    const hash = await hashPassword('Правильный-Пароль-1')

    await expect(verifyPassword('Правильный-Пароль-1', hash)).resolves.toBe(true)
  })

  test('отклоняет неверный пароль', async () => {
    const hash = await hashPassword('Правильный-Пароль-1')

    await expect(verifyPassword('Правильный-Пароль-2', hash)).resolves.toBe(false)
  })

  test('различает регистр', async () => {
    const hash = await hashPassword('чувствительный')

    await expect(verifyPassword('Чувствительный', hash)).resolves.toBe(false)
  })

  test('работает с кириллицей и эмодзи', async () => {
    const password = 'Пароль-с-эмодзи-🔐-и-ё'
    const hash = await hashPassword(password)

    await expect(verifyPassword(password, hash)).resolves.toBe(true)
  })

  test('нормализует юникод: одинаковый по NFKC пароль совпадает', async () => {
    // «й» одним кодпоинтом против «и» + комбинирующая краткая
    const composed = 'мойкот'
    const decomposed = 'мойкот'
    const hash = await hashPassword(composed)

    await expect(verifyPassword(decomposed, hash)).resolves.toBe(true)
  })

  test.each([
    ['null', null],
    ['undefined', undefined],
    ['пустая строка', ''],
    ['без префикса', 'deadbeef$deadbeef'],
    ['чужой алгоритм', 'bcrypt$abc$def'],
    ['мусор вместо hex', 'scrypt$zzzz$zzzz'],
    ['лишние сегменты', 'scrypt$aa$bb$cc'],
    ['обрезанный хеш', 'scrypt$00112233445566778899aabbccddeeff$00'],
  ])('возвращает false на некорректном хеше: %s', async (_label, stored) => {
    await expect(verifyPassword('любой-пароль', stored)).resolves.toBe(false)
  })

  test('не бросает исключение на подделанном хеше вместо ответа', async () => {
    // Регрессия: Buffer.from молча обрезает мусорный hex, и без явной проверки
    // длин timingSafeEqual падал бы с RangeError вместо возврата false.
    await expect(
      verifyPassword('пароль', 'scrypt$00$00'),
    ).resolves.toBe(false)
  })
})
