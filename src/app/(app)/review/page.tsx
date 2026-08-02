import type { Metadata } from 'next'
import Link from 'next/link'
import { Container } from '@/components/layout/app-header'
import { Badge } from '@/components/ui/badge'
import { EmptyState, PageHeading, Panel } from '@/components/ui/surface'
import { listManagedCohortIds, requireStaff } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { SUBMISSION_STATUS } from '@/lib/domain/constants'
import { pluralize } from '@/lib/format'
import { formatDateTime } from '@/lib/schedule/dates'

export const metadata: Metadata = { title: 'Проверка работ' }

export default async function ReviewQueuePage() {
  const user = await requireStaff()
  const cohortIds = await listManagedCohortIds(user)

  // Сортировка по давности отправки, а не по студенту или заданию: работа,
  // которая ждёт дольше всех, должна попадаться куратору первой.
  const queue = await db.submission.findMany({
    where: {
      status: SUBMISSION_STATUS.SUBMITTED,
      enrollment: { cohortId: { in: cohortIds } },
    },
    orderBy: { submittedAt: 'asc' },
    select: {
      id: true,
      attemptNumber: true,
      submittedAt: true,
      isLate: true,
      assignment: { select: { title: true } },
      enrollment: {
        select: {
          user: { select: { name: true } },
          cohort: {
            select: { title: true, course: { select: { title: true } } },
          },
        },
      },
    },
  })

  return (
    <Container>
      <PageHeading
        eyebrow="Кураторская"
        title="Работы на проверке"
        description={
          queue.length > 0
            ? `${queue.length} ${pluralize(queue.length, 'работа ждёт', 'работы ждут', 'работ ждут')} решения. Сверху — те, что ждут дольше.`
            : undefined
        }
      />

      {queue.length === 0 ? (
        <EmptyState
          title="Очередь пуста"
          description="Все отправленные работы проверены. Новые появятся здесь сразу после отправки студентом."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {queue.map((submission) => (
            <li key={submission.id}>
              <Panel className="transition-shadow hover:shadow-[var(--shadow-float)]">
                <Link
                  href={`/review/${submission.id}`}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6"
                >
                  <div className="min-w-0">
                    <p className="eyebrow mb-2">
                      {submission.enrollment.cohort.course.title} ·{' '}
                      {submission.enrollment.cohort.title}
                    </p>
                    <h2 className="text-[1.0625rem] font-semibold text-ink">
                      {submission.assignment.title}
                    </h2>
                    <p className="mt-1 text-[0.8125rem] text-ink-muted tabular">
                      {submission.enrollment.user.name} · версия{' '}
                      {submission.attemptNumber} ·{' '}
                      {formatDateTime(submission.submittedAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {submission.isLate && <Badge tone="overdue">Просрочено</Badge>}
                    {submission.attemptNumber > 1 && (
                      <Badge tone="neutral">Доработка</Badge>
                    )}
                    <Badge tone="review">Проверить</Badge>
                  </div>
                </Link>
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </Container>
  )
}
