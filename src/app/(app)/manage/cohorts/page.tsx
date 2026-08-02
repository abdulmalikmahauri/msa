import type { Metadata } from 'next'
import Link from 'next/link'
import { Container } from '@/components/layout/app-header'
import { Badge } from '@/components/ui/badge'
import { EmptyState, PageHeading, Panel } from '@/components/ui/surface'
import { listManagedCohortIds, requireStaff } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { ROLE, SUBMISSION_STATUS } from '@/lib/domain/constants'
import { pluralize } from '@/lib/format'
import { formatDate } from '@/lib/schedule/dates'
import { CreateCohortForm } from './create-cohort-form'

export const metadata: Metadata = { title: 'Потоки' }

export default async function CohortsPage() {
  const user = await requireStaff()
  const isAdmin = user.role === ROLE.ADMIN
  const cohortIds = await listManagedCohortIds(user)

  const [cohorts, courses] = await Promise.all([
    db.cohort.findMany({
      where: { id: { in: cohortIds } },
      orderBy: { startDate: 'desc' },
      select: {
        id: true,
        title: true,
        startDate: true,
        isActive: true,
        course: { select: { title: true } },
        _count: { select: { enrollments: true } },
      },
    }),
    isAdmin
      ? db.course.findMany({
          orderBy: { title: 'asc' },
          select: { id: true, title: true, _count: { select: { modules: true } } },
        })
      : Promise.resolve([]),
  ])

  const pendingByCohort = await db.submission.groupBy({
    by: ['enrollmentId'],
    where: {
      status: SUBMISSION_STATUS.SUBMITTED,
      enrollment: { cohortId: { in: cohortIds } },
    },
    _count: true,
  })

  const enrollmentToCohort = new Map(
    (
      await db.enrollment.findMany({
        where: { id: { in: pendingByCohort.map((row) => row.enrollmentId) } },
        select: { id: true, cohortId: true },
      })
    ).map((row) => [row.id, row.cohortId]),
  )

  const pendingCounts = new Map<string, number>()
  for (const row of pendingByCohort) {
    const cohortId = enrollmentToCohort.get(row.enrollmentId)
    if (!cohortId) continue
    pendingCounts.set(cohortId, (pendingCounts.get(cohortId) ?? 0) + row._count)
  }

  return (
    <Container>
      <PageHeading
        eyebrow="Администрирование"
        title="Потоки"
        description="Поток — запуск курса с конкретной датой. Расписание модулей и дедлайны считаются от даты старта, менять их поштучно не нужно."
      />

      {isAdmin && (
        <Panel className="mb-[var(--spacing-block)] px-5 py-5 sm:px-6">
          <h2 className="eyebrow mb-4">Новый поток</h2>
          {courses.length === 0 ? (
            <p className="text-[0.875rem] text-ink-muted">
              Сначала{' '}
              <Link
                href="/manage/courses"
                className="font-semibold text-burgundy underline decoration-gold underline-offset-4"
              >
                создайте курс
              </Link>{' '}
              — поток запускается на его основе.
            </p>
          ) : (
            <CreateCohortForm courses={courses} />
          )}
        </Panel>
      )}

      {cohorts.length === 0 ? (
        <EmptyState
          title="Потоков пока нет"
          description={
            isAdmin
              ? 'Создайте поток, укажите дату старта и зачислите студентов — приглашения уйдут на почту.'
              : 'Как только вас назначат куратором потока, он появится здесь.'
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {cohorts.map((cohort) => {
            const pending = pendingCounts.get(cohort.id) ?? 0
            return (
              <li key={cohort.id}>
                <Panel className="transition-shadow hover:shadow-[var(--shadow-float)]">
                  <Link
                    href={`/manage/cohorts/${cohort.id}`}
                    className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6"
                  >
                    <div className="min-w-0">
                      <p className="eyebrow mb-2">{cohort.course.title}</p>
                      <h2 className="text-[1.0625rem] font-semibold text-ink">
                        {cohort.title}
                      </h2>
                      <p className="mt-1 text-[0.8125rem] text-ink-muted tabular">
                        Старт {formatDate(cohort.startDate)} ·{' '}
                        {cohort._count.enrollments}{' '}
                        {pluralize(
                          cohort._count.enrollments,
                          'студент',
                          'студента',
                          'студентов',
                        )}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {pending > 0 && (
                        <Badge tone="review">На проверке {pending}</Badge>
                      )}
                      <Badge tone={cohort.isActive ? 'gold' : 'neutral'}>
                        {cohort.isActive ? 'Активен' : 'Закрыт'}
                      </Badge>
                    </div>
                  </Link>
                </Panel>
              </li>
            )
          })}
        </ul>
      )}
    </Container>
  )
}
