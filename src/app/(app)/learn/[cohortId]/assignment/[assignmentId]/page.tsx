import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Container } from '@/components/layout/app-header'
import {
  Badge,
  NotSubmittedBadge,
  SubmissionBadge,
} from '@/components/ui/badge'
import { Panel, PanelHeader } from '@/components/ui/surface'
import { requireUser } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import {
  parseSubmissionStatus,
  SUBMISSION_STATUS,
} from '@/lib/domain/constants'
import { formatFileSize } from '@/lib/format'
import { getCoursePlan } from '@/lib/learn/queries'
import { formatDate, formatDateTime, formatDeadlineDistance } from '@/lib/schedule/dates'
import { SubmitAssignmentForm } from './submit-form'

export const metadata: Metadata = { title: 'Задание' }

export default async function AssignmentPage({
  params,
}: {
  params: Promise<{ cohortId: string; assignmentId: string }>
}) {
  const { cohortId, assignmentId } = await params
  const user = await requireUser()
  const now = new Date()

  const plan = await getCoursePlan(user.id, cohortId, now)
  if (!plan) notFound()

  const module = plan.modules.find(
    (m) => m.access.isOpen && m.assignments.some((a) => a.id === assignmentId),
  )
  if (!module) notFound()

  const view = module.assignments.find((a) => a.id === assignmentId)!

  const [assignment, submissions] = await Promise.all([
    db.assignment.findUnique({
      where: { id: assignmentId },
      select: {
        title: true,
        descriptionHtml: true,
        requiresFile: true,
        allowLateSubmission: true,
      },
    }),
    db.submission.findMany({
      where: {
        assignmentId,
        enrollment: { id: plan.enrollmentId },
      },
      orderBy: { attemptNumber: 'desc' },
      select: {
        id: true,
        attemptNumber: true,
        textAnswer: true,
        status: true,
        isLate: true,
        submittedAt: true,
        files: {
          select: { id: true, fileName: true, sizeBytes: true },
        },
        review: {
          select: {
            verdict: true,
            comment: true,
            reviewedAt: true,
            reviewer: { select: { name: true } },
          },
        },
      },
    }),
  ])
  if (!assignment) notFound()

  const latest = submissions[0]
  const canSubmit =
    !latest || latest.status === SUBMISSION_STATUS.REVISION_REQUESTED
  const isBlockedByDeadline = view.isOverdue && !assignment.allowLateSubmission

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
          Модуль {String(module.index).padStart(2, '0')} · Задание
        </p>
        <h1 className="text-[clamp(1.6rem,1.3rem+1.2vw,2.25rem)] font-semibold leading-[1.2] text-ink">
          {assignment.title}
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {view.status ? (
            <SubmissionBadge status={view.status} isLate={view.isLate} />
          ) : (
            <NotSubmittedBadge isOverdue={view.isOverdue} />
          )}
          <span
            className={
              view.isOverdue && !view.status
                ? 'text-[0.8125rem] font-semibold text-status-overdue tabular'
                : 'text-[0.8125rem] text-ink-muted tabular'
            }
          >
            Срок сдачи {formatDate(view.dueAt)} ·{' '}
            {formatDeadlineDistance(view.dueAt, now)}
          </span>
        </div>
      </header>

      {assignment.descriptionHtml && (
        <div
          className="prose-lesson mb-[var(--spacing-block)]"
          dangerouslySetInnerHTML={{ __html: assignment.descriptionHtml }}
        />
      )}

      {canSubmit && !isBlockedByDeadline && (
        <Panel className="mb-[var(--spacing-block)]">
          <PanelHeader
            title={latest ? 'Отправить доработанную версию' : 'Отправить работу'}
            description={
              view.isOverdue
                ? 'Срок прошёл — работа будет принята с пометкой «просрочено».'
                : undefined
            }
          />
          <div className="px-5 py-5 sm:px-6">
            <SubmitAssignmentForm
              cohortId={cohortId}
              assignmentId={assignmentId}
              requiresFile={assignment.requiresFile}
            />
          </div>
        </Panel>
      )}

      {isBlockedByDeadline && canSubmit && (
        <p className="mb-[var(--spacing-block)] rounded-md border border-status-overdue/25 bg-status-overdue-bg px-4 py-3 text-[0.875rem] text-status-overdue">
          Срок сдачи прошёл, приём работ по этому заданию закрыт. Напишите
          куратору, если нужно сдать работу.
        </p>
      )}

      {latest?.status === SUBMISSION_STATUS.SUBMITTED && (
        <p className="mb-[var(--spacing-block)] rounded-md border border-status-review/25 bg-status-review-bg px-4 py-3 text-[0.875rem] text-status-review">
          Работа у куратора. Отправить новую версию можно будет, если её вернут
          на доработку.
        </p>
      )}

      {submissions.length > 0 && (
        <section>
          <h2 className="eyebrow mb-4">
            {submissions.length > 1 ? 'История отправок' : 'Ваша работа'}
          </h2>
          <div className="flex flex-col gap-4">
            {submissions.map((submission) => (
              <Panel key={submission.id}>
                <PanelHeader
                  title={`Версия ${submission.attemptNumber}`}
                  description={`Отправлена ${formatDateTime(submission.submittedAt)}`}
                  action={
                    <SubmissionBadge
                      status={parseSubmissionStatus(submission.status)}
                      isLate={submission.isLate}
                    />
                  }
                />
                <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
                  {submission.textAnswer && (
                    <p className="whitespace-pre-wrap text-[0.9375rem] leading-relaxed text-ink">
                      {submission.textAnswer}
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

                  {submission.review && (
                    <div className="rounded-md border-l-[3px] border-gold bg-surface-sunk px-4 py-3">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <Badge
                          tone={
                            submission.review.verdict ===
                            SUBMISSION_STATUS.APPROVED
                              ? 'approved'
                              : 'revision'
                          }
                        >
                          {submission.review.verdict ===
                          SUBMISSION_STATUS.APPROVED
                            ? 'Зачтено'
                            : 'На доработку'}
                        </Badge>
                        <span className="text-[0.75rem] text-ink-faint tabular">
                          {submission.review.reviewer.name} ·{' '}
                          {formatDateTime(submission.review.reviewedAt)}
                        </span>
                      </div>
                      {submission.review.comment ? (
                        <p className="whitespace-pre-wrap text-[0.9375rem] leading-relaxed text-ink">
                          {submission.review.comment}
                        </p>
                      ) : (
                        <p className="text-[0.875rem] text-ink-muted">
                          Без комментария.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </Panel>
            ))}
          </div>
        </section>
      )}
    </Container>
  )
}
