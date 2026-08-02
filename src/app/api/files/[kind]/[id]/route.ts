import { Readable } from 'node:stream'
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web'
import { NextResponse } from 'next/server'
import { canManageCohort, type Principal } from '@/lib/auth/guards'
import { getCurrentUser } from '@/lib/auth/session'
import { db } from '@/lib/db'
import { ROLE } from '@/lib/domain/constants'
import { canDownloadLessonAttachment } from '@/lib/learn/access-gate'
import { fileExists, openFileStream } from '@/lib/storage'

/**
 * Отдача файлов. Хранилище лежит вне public/, поэтому единственный путь к
 * файлу — этот обработчик, и он проверяет права на каждую загрузку.
 *
 * Материал урока доступен зачисленному студенту; работа студента — её автору
 * и куратору потока. Прямой перебор идентификаторов ничего не даёт.
 */

type FileMeta = { storageKey: string; fileName: string; mimeType: string }

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ kind: string; id: string }> },
) {
  const { kind, id } = await params

  const user = await getCurrentUser()
  if (!user) {
    return new NextResponse('Требуется вход', { status: 401 })
  }

  const meta =
    kind === 'attachment'
      ? await loadAttachment(user, id)
      : kind === 'submission'
        ? await loadSubmissionFile(user, id)
        : null

  // Отсутствие файла и отсутствие прав отвечают одинаково: иначе перебор
  // идентификаторов подтверждал бы существование чужих работ.
  if (!meta || !(await fileExists(meta.storageKey))) {
    return new NextResponse('Файл не найден', { status: 404 })
  }

  const nodeStream = openFileStream(meta.storageKey)
  const webStream = Readable.toWeb(nodeStream) as NodeWebReadableStream<Uint8Array>

  return new NextResponse(webStream as unknown as ReadableStream, {
    headers: {
      'Content-Type': meta.mimeType || 'application/octet-stream',
      'Content-Disposition': buildContentDisposition(meta.fileName),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

/** RFC 5987: имя файла с кириллицей корректно доедет до браузера. */
function buildContentDisposition(fileName: string): string {
  const asciiFallback = fileName.replace(/[^\x20-\x7e]/g, '_')
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
}

async function loadAttachment(
  user: Principal,
  attachmentId: string,
): Promise<FileMeta | null> {
  const attachment = await db.lessonAttachment.findUnique({
    where: { id: attachmentId },
    select: {
      storageKey: true,
      fileName: true,
      mimeType: true,
      lesson: {
        select: { module: { select: { id: true, courseId: true } } },
      },
    },
  })
  if (!attachment) return null

  if (user.role === ROLE.ADMIN) return attachment

  const { id: moduleId, courseId } = attachment.lesson.module

  // Куратору материалы курса доступны целиком — он готовится к проверке
  // и должен видеть задание раньше студентов.
  const curated = await db.cohortCurator.findFirst({
    where: { userId: user.id, cohort: { courseId } },
    select: { id: true },
  })
  if (curated) return attachment

  // Студенту — только если модуль реально открыт в его активном потоке.
  // Проверки «есть зачисление на курс» недостаточно: идентификаторы вложений
  // общие для всех потоков курса, и файл закрытого модуля утекал бы по прямой
  // ссылке из другого потока.
  const allowed = await canDownloadLessonAttachment({
    userId: user.id,
    courseId,
    moduleId,
  })
  return allowed ? attachment : null
}

async function loadSubmissionFile(
  user: Principal,
  fileId: string,
): Promise<FileMeta | null> {
  const file = await db.submissionFile.findUnique({
    where: { id: fileId },
    select: {
      storageKey: true,
      fileName: true,
      mimeType: true,
      submission: {
        select: {
          enrollment: { select: { userId: true, cohortId: true } },
        },
      },
    },
  })
  if (!file) return null

  const { enrollment } = file.submission
  if (enrollment.userId === user.id) return file

  const canManage = await canManageCohort(
    { id: user.id, role: user.role },
    enrollment.cohortId,
  )
  return canManage ? file : null
}
