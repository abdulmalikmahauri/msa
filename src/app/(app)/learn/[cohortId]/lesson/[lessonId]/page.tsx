import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Container } from '@/components/layout/app-header'
import { Badge } from '@/components/ui/badge'
import { requireUser } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { formatFileSize } from '@/lib/format'
import { getCoursePlan } from '@/lib/learn/queries'
import { CompleteLessonButton } from './complete-button'
import { VideoEmbed } from './video-embed'

export const metadata: Metadata = { title: 'Урок' }

export default async function LessonPage({
  params,
}: {
  params: Promise<{ cohortId: string; lessonId: string }>
}) {
  const { cohortId, lessonId } = await params
  const user = await requireUser()

  const plan = await getCoursePlan(user.id, cohortId)
  if (!plan) notFound()

  // Урок виден только внутри открытого модуля: проверка идёт по собранному
  // плану, а не по переданному id, поэтому закрытый модуль не обойти ссылкой.
  const module = plan.modules.find(
    (m) => m.access.isOpen && m.lessons.some((l) => l.id === lessonId),
  )
  if (!module) notFound()

  const lesson = await db.lesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true,
      title: true,
      contentHtml: true,
      videoUrl: true,
      order: true,
      attachments: {
        orderBy: { createdAt: 'asc' },
        select: { id: true, fileName: true, sizeBytes: true },
      },
    },
  })
  if (!lesson) notFound()

  const isCompleted =
    module.lessons.find((l) => l.id === lessonId)?.isCompleted ?? false
  const position = module.lessons.findIndex((l) => l.id === lessonId)
  const next = module.lessons[position + 1]

  return (
    <Container width="reading">
      <nav className="mb-6">
        <Link
          href={`/learn/${cohortId}`}
          className="text-[0.8125rem] font-semibold text-ink-muted underline decoration-gold underline-offset-4 transition-colors hover:text-burgundy"
        >
          ← {plan.courseTitle}
        </Link>
      </nav>

      <header className="mb-[var(--spacing-block)]">
        <p className="eyebrow mb-3">
          Модуль {String(module.index).padStart(2, '0')} · {module.title}
        </p>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-[clamp(1.6rem,1.3rem+1.2vw,2.25rem)] font-semibold leading-[1.2] text-ink">
            {lesson.title}
          </h1>
          {isCompleted && <Badge tone="approved">Пройден</Badge>}
        </div>
      </header>

      {lesson.videoUrl && <VideoEmbed url={lesson.videoUrl} />}

      {lesson.contentHtml ? (
        <div
          className="prose-lesson"
          // Контент урока пишет администратор в редакторе платформы —
          // это доверенный источник, не пользовательский ввод.
          dangerouslySetInnerHTML={{ __html: lesson.contentHtml }}
        />
      ) : (
        <p className="text-[0.9375rem] text-ink-muted">
          Материал урока пока не заполнен.
        </p>
      )}

      {lesson.attachments.length > 0 && (
        <section className="mt-[var(--spacing-block)]">
          <h2 className="eyebrow mb-3">Материалы</h2>
          <ul className="flex flex-col gap-2">
            {lesson.attachments.map((file) => (
              <li key={file.id}>
                <a
                  href={`/api/files/attachment/${file.id}`}
                  className="flex items-center justify-between gap-4 rounded-md border border-line bg-surface px-4 py-3 transition-colors hover:border-gold hover:bg-gold-soft/25"
                >
                  <span className="truncate text-[0.9375rem] text-ink">
                    {file.fileName}
                  </span>
                  <span className="shrink-0 text-[0.75rem] text-ink-faint tabular">
                    {formatFileSize(file.sizeBytes)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="mt-[var(--spacing-section)] flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
        <CompleteLessonButton
          cohortId={cohortId}
          lessonId={lesson.id}
          isCompleted={isCompleted}
        />
        {next && (
          <Link
            href={`/learn/${cohortId}/lesson/${next.id}`}
            className="text-[0.875rem] font-semibold text-burgundy underline decoration-gold underline-offset-4 transition-opacity hover:opacity-75"
          >
            Следующий урок: {next.title} →
          </Link>
        )}
      </footer>
    </Container>
  )
}
