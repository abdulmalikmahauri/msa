import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Container } from '@/components/layout/app-header'
import { Badge } from '@/components/ui/badge'
import { EmptyState, PageHeading, Panel } from '@/components/ui/surface'
import { requireUser } from '@/lib/auth/guards'
import { ENROLLMENT_STATUS } from '@/lib/domain/constants'
import { listStudentCohorts } from '@/lib/learn/queries'
import { formatDate } from '@/lib/schedule/dates'

export const metadata: Metadata = { title: 'Обучение' }

export default async function LearnPage() {
  const user = await requireUser()
  const enrollments = await listStudentCohorts(user.id)

  // Обычный случай — один активный поток, промежуточный экран со списком из
  // одного пункта был бы лишним кликом.
  const active = enrollments.filter(
    (e) => e.status === ENROLLMENT_STATUS.ACTIVE && e.cohort.isActive,
  )
  if (active.length === 1) {
    redirect(`/learn/${active[0]!.cohort.id}`)
  }

  return (
    <Container>
      <PageHeading
        eyebrow="Личный кабинет"
        title={`${user.name}, здравствуйте`}
        description={
          enrollments.length > 0
            ? 'Ваши потоки обучения.'
            : undefined
        }
      />

      {enrollments.length === 0 ? (
        <EmptyState
          title="Пока нет активных потоков"
          description="Как только вас зачислят на курс, он появится здесь. Если обучение уже началось — напишите куратору."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {enrollments.map(({ cohort, status }) => (
            <li key={cohort.id}>
              <Panel className="transition-shadow hover:shadow-[var(--shadow-float)]">
                <Link
                  href={`/learn/${cohort.id}`}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-6"
                >
                  <div className="min-w-0">
                    <p className="eyebrow mb-2">Поток · {cohort.title}</p>
                    <h2 className="text-xl font-semibold text-ink">
                      {cohort.course.title}
                    </h2>
                    <p className="mt-1 text-[0.875rem] text-ink-muted tabular">
                      Старт {formatDate(cohort.startDate)}
                    </p>
                  </div>
                  {status === ENROLLMENT_STATUS.ACTIVE ? (
                    <Badge tone="gold">Идёт обучение</Badge>
                  ) : status === ENROLLMENT_STATUS.COMPLETED ? (
                    <Badge tone="approved">Завершён</Badge>
                  ) : (
                    <Badge tone="neutral">Доступ закрыт</Badge>
                  )}
                </Link>
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </Container>
  )
}
