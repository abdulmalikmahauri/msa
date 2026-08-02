import { cn } from '@/lib/cn'
import {
  CELL_STATE,
  ENROLLMENT_STATUS,
  ENROLLMENT_STATUS_LABEL,
  type CellState,
} from '@/lib/domain/constants'
import type { CohortReport } from '@/lib/manage/progress-report'

/**
 * Таблица «студент × модуль». Ради неё сюда и заходят: она отвечает на вопрос
 * «у кого что не сдано» быстрее, чем любой процент прохождения.
 *
 * Цвет ячейки закодирован ещё и символом: различать статусы только по оттенку
 * нельзя — таблицу читают и при дальтонизме, и в распечатке.
 */

const CELL_STYLE: Record<CellState, { className: string; mark: string; label: string }> = {
  APPROVED: {
    className: 'bg-status-approved-bg text-status-approved',
    mark: '✓',
    label: 'зачтено',
  },
  IN_REVIEW: {
    className: 'bg-status-review-bg text-status-review',
    mark: '•',
    label: 'на проверке',
  },
  REVISION: {
    className: 'bg-status-revision-bg text-status-revision',
    mark: '↻',
    label: 'на доработке',
  },
  NOT_SUBMITTED: {
    className: 'bg-surface-sunk text-ink-faint',
    mark: '–',
    label: 'не сдано',
  },
  NOTHING_REQUIRED: {
    className: 'bg-surface text-ink-faint/50',
    mark: '',
    label: 'нет заданий',
  },
}

export function ProgressTable({ report }: { report: CohortReport }) {
  if (report.rows.length === 0) {
    return (
      <p className="px-5 py-6 text-[0.875rem] text-ink-muted sm:px-6">
        В потоке пока нет студентов.
      </p>
    )
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-[0.875rem]">
          <thead>
            <tr className="border-b border-line">
              <th className="sticky left-0 z-10 bg-surface px-5 py-3 text-left font-semibold text-ink-muted sm:px-6">
                Студент
              </th>
              {report.moduleTitles.map((module) => (
                <th
                  key={module.id}
                  scope="col"
                  className="px-2 py-3 text-center font-semibold text-ink-muted tabular"
                  title={module.title}
                >
                  {String(module.index).padStart(2, '0')}
                </th>
              ))}
              <th className="px-4 py-3 text-right font-semibold text-ink-muted">
                Уроки
              </th>
              <th className="px-4 py-3 text-right font-semibold text-ink-muted">
                Задания
              </th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((row) => (
              <tr
                key={row.userId}
                className="border-b border-line last:border-0"
              >
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-surface px-5 py-2.5 text-left font-normal sm:px-6"
                >
                  <span className="block truncate font-medium text-ink">
                    {row.name}
                  </span>
                  <span className="block truncate text-[0.75rem] text-ink-faint">
                    {row.status !== ENROLLMENT_STATUS.ACTIVE
                      ? ENROLLMENT_STATUS_LABEL[row.status]
                      : !row.hasAccepted
                        ? 'приглашение не принято'
                        : row.email}
                  </span>
                </th>

                {row.cells.map((cell) => {
                  const style = CELL_STYLE[cell.state]
                  return (
                    <td key={cell.moduleId} className="px-1 py-2.5 text-center">
                      <span
                        className={cn(
                          'inline-flex size-7 items-center justify-center rounded font-semibold',
                          style.className,
                        )}
                        title={style.label}
                      >
                        <span aria-hidden>{style.mark}</span>
                        <span className="sr-only">{style.label}</span>
                      </span>
                    </td>
                  )
                })}

                <td className="px-4 py-2.5 text-right text-ink-muted tabular">
                  {row.lessonsCompleted}/{report.lessonTotal}
                </td>
                <td className="px-4 py-2.5 text-right text-ink-muted tabular">
                  {row.approvedAssignments}/{report.assignmentTotal}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="flex flex-wrap gap-x-5 gap-y-2 border-t border-line px-5 py-3 text-[0.75rem] sm:px-6">
        {(
          [
            CELL_STATE.APPROVED,
            CELL_STATE.IN_REVIEW,
            CELL_STATE.REVISION,
            CELL_STATE.NOT_SUBMITTED,
          ] as CellState[]
        ).map((state) => (
          <div key={state} className="flex items-center gap-1.5">
            <dt
              className={cn(
                'inline-flex size-5 items-center justify-center rounded text-[0.6875rem] font-semibold',
                CELL_STYLE[state].className,
              )}
              aria-hidden
            >
              {CELL_STYLE[state].mark}
            </dt>
            <dd className="text-ink-muted">{CELL_STYLE[state].label}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}
