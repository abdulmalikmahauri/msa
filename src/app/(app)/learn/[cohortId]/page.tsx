import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CohortTimeline } from '@/components/cohort/cohort-timeline'
import { Container } from '@/components/layout/app-header'
import { ModuleCard } from '@/components/learn/module-card'
import { PageHeading } from '@/components/ui/surface'
import { requireUser } from '@/lib/auth/guards'
import { cn } from '@/lib/cn'
import { collectPendingDeadlines, getCoursePlan } from '@/lib/learn/queries'
import { formatDate, formatDeadlineDistance } from '@/lib/schedule/dates'

export const metadata: Metadata = { title: 'Курс' }

export default async function CoursePage({
  params,
}: {
  params: Promise<{ cohortId: string }>
}) {
  const { cohortId } = await params
  const user = await requireUser()
  const now = new Date()

  const plan = await getCoursePlan(user.id, cohortId, now)
  if (!plan) notFound()

  const pending = collectPendingDeadlines(plan, 4)
  const openModules = plan.modules.filter((m) => m.access.isOpen).length

  return (
    <Container>
      <PageHeading
        eyebrow={`Поток · ${plan.cohortTitle}`}
        title={plan.courseTitle}
        description={plan.courseDescription || undefined}
      />

      <section
        aria-label="Расписание потока"
        className="mb-[var(--spacing-block)] rounded-lg border border-line bg-surface px-4 pt-4 shadow-[var(--shadow-raised)] sm:px-6"
      >
        <CohortTimeline
          now={now}
          points={plan.modules.map((module) => ({
            id: module.id,
            index: module.index,
            title: module.title,
            opensAt: module.access.opensAt,
            isOpen: module.access.isOpen,
            isCompleted: module.isCompleted,
          }))}
        />
        <p className="border-t border-line py-3 text-[0.8125rem] text-ink-muted tabular">
          Старт {formatDate(plan.startDate)} · открыто модулей {openModules}
          {' из '}
          {plan.modules.length}
        </p>
      </section>

      {pending.length > 0 && (
        <section
          aria-labelledby="pending-heading"
          className="mb-[var(--spacing-block)] rounded-lg border border-gold/40 bg-gold-soft/35 px-5 py-4 sm:px-6"
        >
          <h2 id="pending-heading" className="eyebrow mb-3">
            Ближайшие сдачи
          </h2>
          <ul className="flex flex-col gap-2">
            {pending.map((item) => {
              const isOverdue = item.isOverdue
              return (
                <li key={item.id}>
                  <Link
                    href={`/learn/${plan.cohortId}/assignment/${item.id}`}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-md py-1 transition-colors hover:text-burgundy"
                  >
                    <span className="text-[0.9375rem] font-medium text-ink">
                      {item.title}
                    </span>
                    <span
                      className={cn(
                        'text-[0.8125rem] tabular',
                        isOverdue
                          ? 'font-semibold text-status-overdue'
                          : 'text-ink-muted',
                      )}
                    >
                      {formatDate(item.dueAt)} ·{' '}
                      {formatDeadlineDistance(item.dueAt, now)}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <h2 className="eyebrow mb-4">Программа курса</h2>
      <div className="flex flex-col gap-4">
        {plan.modules.map((module) => (
          <ModuleCard
            key={module.id}
            module={module}
            cohortId={plan.cohortId}
            now={now}
          />
        ))}
      </div>
    </Container>
  )
}
