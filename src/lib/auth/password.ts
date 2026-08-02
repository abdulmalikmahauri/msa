import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto'
import { promisify } from 'node:util'

// promisify не выводит перегрузку scrypt с options, поэтому тип задаётся явно
const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
) => Promise<Buffer>

// Параметры scrypt. N=2^15 при r=8 требует ~32 МБ памяти на проверку —
// достаточно дорого для перебора и приемлемо для входа десятков пользователей.
const SCRYPT_COST = 32768
const SCRYPT_BLOCK_SIZE = 8
const SCRYPT_PARALLELIZATION = 1
const KEY_LENGTH = 64
const SALT_LENGTH = 16

// Без явного maxmem Node падает с ERR_CRYPTO_INVALID_SCRYPT_PARAM:
// значение по умолчанию (32 МБ) не покрывает 128 * N * r с запасом.
const SCRYPT_OPTIONS: ScryptOptions = {
  N: SCRYPT_COST,
  r: SCRYPT_BLOCK_SIZE,
  p: SCRYPT_PARALLELIZATION,
  maxmem: 128 * SCRYPT_COST * SCRYPT_BLOCK_SIZE * 2,
}

const PREFIX = 'scrypt'

/** Возвращает строку вида `scrypt$<salt-hex>$<hash-hex>`. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH)
  const derived = await scryptAsync(
    password.normalize('NFKC'),
    salt,
    KEY_LENGTH,
    SCRYPT_OPTIONS,
  )

  return `${PREFIX}$${salt.toString('hex')}$${derived.toString('hex')}`
}

/**
 * Хеш заведомо недостижимого пароля.
 *
 * Нужен, чтобы проверка входа для несуществующего пользователя занимала столько
 * же времени, сколько для существующего. Без этого короткое замыкание пропускало
 * дорогой scrypt, и по времени ответа можно было перебрать, какие адреса
 * зарегистрированы на платформе, — при том что текст ошибки одинаковый.
 */
let dummyHashPromise: Promise<string> | null = null

export function getDummyHash(): Promise<string> {
  dummyHashPromise ??= hashPassword(randomBytes(32).toString('hex'))
  return dummyHashPromise
}

/**
 * Сравнение за постоянное время. Любой некорректный формат хеша трактуется как
 * несовпадение: вызывающий код не должен различать «пароль не задан» и
 * «пароль неверный».
 */
export async function verifyPassword(
  password: string,
  storedHash: string | null | undefined,
): Promise<boolean> {
  if (!storedHash) return false

  const parts = storedHash.split('$')
  if (parts.length !== 3 || parts[0] !== PREFIX) return false

  const saltHex = parts[1]
  const hashHex = parts[2]
  if (!saltHex || !hashHex) return false

  const salt = Buffer.from(saltHex, 'hex')
  const expected = Buffer.from(hashHex, 'hex')

  // Buffer.from не бросает на мусорном hex, а молча обрезает — поэтому длины
  // проверяются явно, иначе timingSafeEqual упадёт на несовпадении размеров.
  if (salt.length !== SALT_LENGTH || expected.length !== KEY_LENGTH) {
    return false
  }

  const derived = await scryptAsync(
    password.normalize('NFKC'),
    salt,
    KEY_LENGTH,
    SCRYPT_OPTIONS,
  )

  return timingSafeEqual(derived, expected)
}
