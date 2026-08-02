import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Container } from '@/components/layout/app-header'
import { Badge, SubmissionBadge } from '@/components/ui/badge'
import { DataPair, Panel, PanelHeader } from '@/components/ui/surface'
import { canManageCohort, requireStaff } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import {
  parseSubmissionStatus,
  SUBMISSION_STATUS,
} from '@/lib/domain/constants'
import { formatFileSize } from '@/lib/format'
import { assignmentDueAt, formatDate, formatDateTime } from '@/lib/schedule/dates'
import { ReviewForm } from './review-form'

export const metadata: Metadata = { title: 'Проверка работы' }

export default async function ReviewPage({
  params,
}: {
  params: Promise<{ submissionId: string }>
}) {
  const { submissionId } = await params
  const user = await requireStaff()

  const submission = await db.submission.findUnique({
    where: { id: submissionId },
    select: {
      id: true,
      attemptNumber: true,
      textAnswer: true,
      status: true,
      isLate: true,
      submittedAt: true,
      files: { select: { id: true, fileName: true, sizeBytes: true } },
      review: {
        select: {
          verdict: true,
          comment: true,
          reviewedAt: true,
          reviewer: { select: { name: true } },
        },
      },
      assignment: {
        select: {
          id: true,
          title: true,
          descriptionHtml: true,
          dueOffsetDays: true,
          module: { select: { title: true, order: true } },
        },
      },
      enrollment: {
        select: {
          id: true,
          cohortId: true,
          user: { select: { name: true, email: true } },
          cohort: {
            select: {
              title: true,
              startDate: true,
              course: { select: { title: true } },
            },
          },
        },
      },
    },
  })
  if (!submission) notFound()

  if (!(await canManageCohort(user, submission.enrollment.cohortId))) {
    notFound()
  }

  // Предыдущие версии этой же работы — куратору важно видеть, что менялось.
  const history = await db.submission.findMany({
    where: {
      enrollmentId: submission.enrollment.id,
      assignmentId: submission.assignment.id,
      attemptNumber: { lt: submission.attemptNumber },
    },
    orderBy: { attemptNumber: 'desc' },
    select: {
      id: true,
      attemptNumber: true,
      textAnswer: true,
      status: true,
      isLate: true,
      submittedAt: true,
      files: { select: { id: true, fileName: true, sizeBytes: true } },
      review: {
        select: {
          verdict: true,
          comment: true,
          reviewer: { select: { name: true } },
        },
      },
    },
  })

  const dueAt = assignmentDueAt(
    submission.enrollment.cohort.startDate,
    submission.assignment.dueOffsetDays,
  )
  const isPending = submission.status === SUBMISSION_STATUS.SUBMITTED

  return (
    <Container>
      <nav className="mb-6">
        <Link
          href="/review"
          className="text-[0.8125rem] font-semibold text-ink-muted underline decoration-gold underline-offset-4 transition-colors hover:text-burgundy"
        >
          ← Очередь проверки
        </Link>
      </nav>

      <header className="mb-[var(--spacing-block)]">
        <p className="eyebrow mb-3">
          {submission.enrollment.cohort.course.title} ·{' '}
          {submission.enrollment.cohort.title}
        </p>
        <h1 className="text-[clamp(1.5rem,1.25rem+1vw,2rem)] font-semibold leading-tight text-ink">
          {submission.assignment.title}
        </h1>
      </header>

      <Panel className="mb-[var(--spacing-block)] px-5 py-4 sm:px-6">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <DataPair label="Студент">{submission.enrollment.user.name}</DataPair>
          <DataPair label="Версия">{submission.attemptNumber}</DataPair>
          <DataPair label="Отправлена">
            {formatDateTime(submission.submittedAt)}
          </DataPair>
          <DataPair label="Срок сдачи">
            {formatDate(dueAt)}
            {submission.isLate && (
              <span className="ml-2 text-status-overdue">просрочено</span>
            )}
          </DataPair>
        </dl>
      </Panel>

      {submission.assignment.descriptionHtml && (
        <details className="mb-[var(--spacing-block)] rounded-lg border border-line bg-surface px-5 py-4 sm:px-6">
          <summary className="cursor-pointer text-[0.875rem] font-semibold text-ink-muted transition-colors hover:text-burgundy">
            Условие задания
          </summary>
          <div
            className="prose-lesson mt-4"
            dangerouslySetInnerHTML={{
              __html: submission.assignment.descriptionHtml,
            }}
          />
        </details>
      )}

      <Panel className="mb-[var(--spacing-block)]">
        <PanelHeader
          eyebrow="Работа студента"
          title={`Версия ${submission.attemptNumber}`}
          action={
            <SubmissionBadge
              status={parseSubmissionStatus(submission.status)}
              isLate={submission.isLate}
            />
          }
        />
        <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
          {submission.textAnswer ? (
            <p className="whitespace-pre-wrap text-[0.9375rem] leading-relaxed text-ink">
              {submission.textAnswer}
            </p>
          ) : (
            <p className="text-[0.875rem] text-ink-faint">
              Текстового ответа нет — только файлы.
            </p>
          )}

          {submission.files.length > 0 && (
            <ul className="flex flex-col gap-2">
              {submission.files.map((file) => (
                <li key={file.id}>
                  <a
                    href={`/api/files/submission/${file.id}`}
                    className="flex items-center justify-between gap-4 rounded-md border border-line px-3.5 py-2.5 transition-colors hover:border-gold hover:bg-gold-soft/25"
                  >
                    <span className="truncate text-[0.875rem] text-ink">
                      {file.fileName}
                    </span>
                    <span className="shrink-0 text-[0.75rem] text-ink-faint tabular">
                      {formatFileSize(file.sizeBytes)}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      {isPending ? (
        <Panel className="mb-[var(--spacing-block)]">
          <PanelHeader title="Решение по работе" />
          <div className="px-5 py-5 sm:px-6">
            <ReviewForm submissionId={submission.id} />
          </div>
        </Panel>
      ) : (
        submission.review && (
          <Panel className="mb-[var(--spacing-block)] px-5 py-5 sm:px-6">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge
                tone={
                  submission.review.verdict === SUBMISSION_STATUS.APPROVED
                    ? 'approved'
                    : 'revision'
                }
              >
                {submission.review.verdict === SUBMISSION_STATUS.APPROVED
                  ? 'Зачтено'
                  : 'На доработку'}
              </Badge>
              <span className="text-[0.75rem] text-ink-faint tabular">
                {submission.review.reviewer.name} ·{' '}
                {formatDateTime(submission.review.reviewedAt)}
              </span>
            </div>
            {submission.review.comment && (
              <p className="whitespace-pre-wrap text-[0.9375rem] leading-relaxed text-ink">
                {submission.review.comment}
              </p>
            )}
          </Panel>
        )
      )}

      {history.length > 0 && (
        <section>
          <h2 className="eyebrow mb-4">Предыдущие версии</h2>
          <div className="flex flex-col gap-3">
            {history.map((past) => (
              <Panel key={past.id} className="px-5 py-4 sm:px-6">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[0.875rem] font-semibold text-ink">
                    Версия {past.attemptNumber}
                  </span>
                  <span className="text-[0.75rem] text-ink-faint tabular">
                    {formatDateTime(past.submittedAt)}
                  </span>
                </div>
                {past.textAnswer && (
                  <p className="mb-3 line-clamp-6 whitespace-pre-wrap text-[0.875rem] leading-relaxed text-ink-muted">
                    {past.textAnswer}
                  </p>
                )}
                {past.files.length > 0 && (
                  <ul className="mb-3 flex flex-wrap gap-2">
                    {past.files.map((file) => (
                      <li key={file.id}>
                        <a
                          href={`/api/files/submission/${file.id}`}
                          className="inline-flex rounded border border-line px-2.5 py-1 text-[0.75rem] text-ink-muted transition-colors hover:border-gold hover:text-burgundy"
                        >
                          {file.fileName}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                {past.review && (
                  <p className="rounded border-l-2 border-gold bg-surface-sunk px-3 py-2 text-[0.8125rem] text-ink-muted">
                    <span className="font-semibold">
                      {past.review.reviewer.name}:
                    </span>{' '}
                    {past.review.comment || 'без комментария'}
                  </p>
                )}
              </Panel>
            ))}
          </div>
        </section>
      )}
    </Container>
  )
}
