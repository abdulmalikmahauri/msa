import 'server-only'

import { randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  MAX_UPLOAD_BYTES,
} from '@/lib/domain/constants'

/**
 * Файловое хранилище. В MVP — локальная ФС вне `public/`, доступ только через
 * авторизованный route handler.
 *
 * Ключ хранения генерируется сервером (UUID) и никак не связан с именем файла,
 * которое прислал пользователь: это исключает path traversal по построению, а
 * не проверками. Оригинальное имя хранится в БД отдельно и используется только
 * в заголовке Content-Disposition при скачивании.
 *
 * Переход на S3-совместимое хранилище затрагивает только этот модуль.
 */

const STORAGE_ROOT = resolve(process.env.STORAGE_DIR ?? './storage')

// Белый список символов имени файла: буквы любого алфавита (включая кириллицу),
// цифры и безопасная пунктуация. Всё остальное — управляющие символы, кавычки,
// переводы строк, разделители пути — вырезается.
const UNSAFE_FILENAME_CHARS = /[^\p{L}\p{N} ._()[\]-]/gu

export type StoredFile = {
  storageKey: string
  fileName: string
  mimeType: string
  sizeBytes: number
}

export class UploadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UploadError'
  }
}

function keyToPath(storageKey: string): string {
  // Ключ — UUID, поэтому склейка безопасна. Проверка страхует от того, что в БД
  // когда-нибудь попадёт ключ из другого источника.
  const path = resolve(join(STORAGE_ROOT, storageKey))
  if (!path.startsWith(STORAGE_ROOT + sep)) {
    throw new UploadError('Некорректный ключ файла')
  }
  return path
}

/** Раскладка по подкаталогам от первых символов UUID — чтобы не упереться в лимит файлов на каталог. */
function buildStorageKey(): string {
  const id = randomUUID()
  return `${id.slice(0, 2)}/${id.slice(2, 4)}/${id}`
}

/**
 * Имя файла попадает только в заголовок Content-Disposition, поэтому из него
 * вычищаются разделители пути, управляющие символы и кавычки — всё, чем можно
 * подделать заголовок ответа.
 */
function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file'
  const cleaned = base.replace(UNSAFE_FILENAME_CHARS, '').trim()
  return cleaned.slice(0, 180) || 'file'
}

export function isAllowedMimeType(mimeType: string): boolean {
  return (ALLOWED_UPLOAD_MIME_TYPES as readonly string[]).includes(mimeType)
}

export async function saveUpload(file: File): Promise<StoredFile> {
  if (file.size === 0) {
    throw new UploadError('Файл пустой')
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new UploadError(
      `Файл больше ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} МБ`,
    )
  }
  if (!isAllowedMimeType(file.type)) {
    throw new UploadError(`Недопустимый тип файла: ${file.type || 'неизвестен'}`)
  }

  const storageKey = buildStorageKey()
  const path = keyToPath(storageKey)
  await mkdir(dirname(path), { recursive: true })

  const buffer = Buffer.from(await file.arrayBuffer())
  await writeFile(path, buffer)

  return {
    storageKey,
    fileName: sanitizeFileName(file.name),
    mimeType: file.type,
    sizeBytes: buffer.byteLength,
  }
}

export async function saveUploads(files: File[]): Promise<StoredFile[]> {
  const usable = files.filter((f) => f.size > 0)
  const stored: StoredFile[] = []

  try {
    for (const file of usable) {
      stored.push(await saveUpload(file))
    }
  } catch (error) {
    // Частично записанные файлы не должны оставаться сиротами в хранилище
    await Promise.all(stored.map((f) => deleteFile(f.storageKey)))
    throw error
  }

  return stored
}

export function openFileStream(storageKey: string) {
  return createReadStream(keyToPath(storageKey))
}

export async function fileExists(storageKey: string): Promise<boolean> {
  try {
    await stat(keyToPath(storageKey))
    return true
  } catch {
    return false
  }
}

export async function deleteFile(storageKey: string): Promise<void> {
  try {
    await unlink(keyToPath(storageKey))
  } catch {
    // Файла уже нет — удаление идемпотентно
  }
}

