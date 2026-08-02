import Link from 'next/link'
import { Badge, NotSubmittedBadge, SubmissionBadge } from '@/components/ui/badge'
import { cn } from '@/lib/cn'
import { SUBMISSION_STATUS } from '@/lib/domain/constants'
import type { ModuleView } from '@/lib/learn/queries'
import { accessReasonLabel } from '@/lib/schedule/access'
import { formatDate, formatDeadlineDistance } from '@/lib/schedule/dates'

/**
 * Карточка модуля. Номер вынесен в отдельную колонку и набран крупно: модули
 * идут по расписанию, порядок здесь несёт смысл, а не украшает.
 */
export function ModuleCard({
  module,
  cohortId,
  now,
}: {
  module: ModuleView
  cohortId: string
  now: Date
}) {
  const { access } = module
  const isLocked = !access.isOpen

  return (
    <article
      className={cn(
        'rounded-lg border bg-surface shadow-[var(--shadow-raised)] transition-colors',
        isLocked ? 'border-line bg-surface/60' : 'border-line',
      )}
    >
      <header className="flex items-start gap-4 border-b border-line px-5 py-4 sm:px-6">
        <span
          className={cn(
            'mt-0.5 font-display text-2xl font-semibold leading-none tabular',
            module.isCompleted
              ? 'text-status-approved'
              : isLocked
                ? 'text-ink-faint'
                : 'text-burgundy',
          )}
          aria-hidden
        >
          {String(module.index).padStart(2, '0')}
        </span>

        <div className="min-w-0 flex-1">
          <h2
            className={cn(
              'text-lg font-semibold',
              isLocked ? 'text-ink-muted' : 'text-ink',
            )}
          >
            <span className="sr-only">Модуль {module.index}. </span>
            {module.title}
          </h2>
          <p className="mt-1 text-[0.8125rem] text-ink-faint tabular">
            {isLocked
              ? `${accessReasonLabel(access)} · ${formatDate(access.opensAt)}`
              : `Открыт с ${formatDate(access.opensAt)}`}
          </p>
        </div>

        {module.isCompleted && <Badge tone="approved">Зачтён</Badge>}
      </header>

      {isLocked ? (
        <p className="px-5 py-5 text-[0.875rem] text-ink-faint sm:px-6">
          Материалы откроются {formatDate(access.opensAt)}.
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {module.lessons.map((lesson) => (
            <li key={lesson.id}>
              <Link
                href={`/learn/${cohortId}/lesson/${lesson.id}`}
                className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-surface-sunk sm:px-6"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Marker done={lesson.isCompleted} />
                  <span className="truncate text-[0.9375rem] text-ink">
                    {lesson.title}
                  </span>
                </span>
                <span className="shrink-0 text-[0.75rem] text-ink-faint">
                  {lesson.isCompleted ? 'Пройден' : 'Урок'}
                </span>
              </Link>
            </li>
          ))}

          {module.quiz && (
            <li>
              <Link
                href={`/learn/${cohortId}/quiz/${module.quiz.id}`}
                className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-surface-sunk sm:px-6"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Marker done={module.quiz.isPassed} />
                  <span className="truncate text-[0.9375rem] text-ink">
                    {module.quiz.title}
                  </span>
                </span>
                <span className="shrink-0">
                  {module.quiz.isPassed ? (
                    <Badge tone="approved">
                      Сдан · {module.quiz.bestScorePercent}%
                    </Badge>
                  ) : module.quiz.attemptsUsed >= module.quiz.maxAttempts ? (
                    <Badge tone="revision">Попытки исчерпаны</Badge>
                  ) : (
                    <Badge tone="neutral">
                      Тест · попыток {module.quiz.maxAttempts - module.quiz.attemptsUsed}
                    </Badge>
                  )}
                </span>
              </Link>
            </li>
          )}

          {module.assignments.map((assignment) => {
            const isPending =
              assignment.status === null ||
              assignment.status === SUBMISSION_STATUS.REVISION_REQUESTED

            return (
              <li key={assignment.id}>
                <Link
                  href={`/learn/${cohortId}/assignment/${assignment.id}`}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-surface-sunk sm:px-6"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Marker
                      done={assignment.status === SUBMISSION_STATUS.APPROVED}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-[0.9375rem] text-ink">
                        {assignment.title}
                      </span>
                      <span
                        className={cn(
                          'block text-[0.75rem] tabular',
                          isPending && assignment.isOverdue
                            ? 'text-status-overdue'
                            : 'text-ink-faint',
                        )}
                      >
                        Задание · сдать до {formatDate(assignment.dueAt)}
                        {isPending && ` (${formatDeadlineDistance(assignment.dueAt, now)})`}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0">
                    {assignment.status ? (
                      <SubmissionBadge
                        status={assignment.status}
                        isLate={assignment.isLate}
                      />
                    ) : (
                      <NotSubmittedBadge isOverdue={assignment.isOverdue} />
                    )}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </article>
  )
}

function Marker({ done }: { done: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'size-2 shrink-0 rounded-full',
        done ? 'bg-status-approved' : 'bg-line-strong',
      )}
    />
  )
}
