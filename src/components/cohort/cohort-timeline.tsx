import { cn } from '@/lib/cn'
import { formatDate } from '@/lib/schedule/dates'

/**
 * Шкала потока — главный ориентир студента.
 *
 * Обычный для LMS прогресс-бар «пройдено 40%» прячет то, что здесь важнее
 * всего: обучение идёт по расписанию, и вопрос не «сколько сделано», а «что
 * открыто сейчас и что горит». Поэтому вместо доли показывается линия времени
 * курса с засечками модулей и маркером текущего дня.
 */

export type TimelinePoint = {
  id: string
  /** Порядковый номер модуля — на шкале он несёт информацию, а не украшает */
  index: number
  title: string
  opensAt: Date
  isOpen: boolean
  isCompleted: boolean
}

export function CohortTimeline({
  points,
  now,
  className,
}: {
  points: TimelinePoint[]
  now: Date
  className?: string
}) {
  if (points.length === 0) return null

  const sorted = [...points].sort(
    (a, b) => a.opensAt.getTime() - b.opensAt.getTime(),
  )
  const first = sorted[0]!
  const last = sorted[sorted.length - 1]!

  const startMs = first.opensAt.getTime()
  // Хвост после последнего модуля, иначе он прижимается к правому краю
  const spanMs = Math.max(last.opensAt.getTime() - startMs, 1) * 1.12
  const endMs = startMs + spanMs

  const toPercent = (date: Date) => {
    const raw = ((date.getTime() - startMs) / spanMs) * 100
    return Math.min(100, Math.max(0, raw))
  }

  const nowMs = now.getTime()
  const isBeforeStart = nowMs < startMs
  const isAfterEnd = nowMs > endMs
  const nowPercent = toPercent(now)
  const progressPercent = isAfterEnd ? 100 : isBeforeStart ? 0 : nowPercent

  return (
    <div className={cn('overflow-x-auto pb-1', className)}>
      {/* Боковые отступы обязательны: маркеры центрируются через
          -translate-x-1/2, и без запаса крайние точки со своими подписями
          наполовину срезаются краем контейнера */}
      <div className="min-w-[520px] px-9">
        {/* Нижний отступ рассчитан на две строки подписи под точкой (номер и
            дата): overflow-x-auto делает и вертикальное переполнение
            скрываемым, поэтому нехватка padding молча срезает дату */}
        <div
          className="relative pt-7 pb-16"
          role="img"
          aria-label={buildAriaLabel(sorted, now)}
        >
          {/* Дорожка */}
          <div className="absolute inset-x-0 top-[2.375rem] h-px bg-line-strong" />
          {/* Пройденная часть */}
          <div
            className="absolute top-[2.375rem] left-0 h-px bg-burgundy/45"
            style={{ width: `${progressPercent}%` }}
          />

          {/* Маркер текущего дня */}
          {!isBeforeStart && !isAfterEnd && (
            <div
              className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
              style={{ left: `${nowPercent}%` }}
            >
              <span className="rounded-full bg-gold px-2 py-0.5 text-[0.625rem] font-bold tracking-[0.1em] text-burgundy-deep uppercase">
                сегодня
              </span>
              <span className="mt-1 h-4 w-px bg-gold-deep" />
            </div>
          )}

          {sorted.map((point) => (
            <div
              key={point.id}
              className="absolute top-[2.375rem] flex -translate-x-1/2 flex-col items-center"
              style={{ left: `${toPercent(point.opensAt)}%` }}
            >
              <span
                className={cn(
                  'block size-2.5 -translate-y-1/2 rounded-full ring-4 ring-paper transition-colors',
                  point.isCompleted
                    ? 'bg-status-approved'
                    : point.isOpen
                      ? 'bg-burgundy'
                      : 'bg-line-strong',
                )}
              />
              <span
                className={cn(
                  'mt-1.5 text-[0.6875rem] font-bold tabular',
                  point.isOpen ? 'text-ink' : 'text-ink-faint',
                )}
              >
                {String(point.index).padStart(2, '0')}
              </span>
              <span className="mt-0.5 text-[0.6875rem] whitespace-nowrap text-ink-faint tabular">
                {formatDate(point.opensAt)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function buildAriaLabel(points: TimelinePoint[], now: Date): string {
  const opened = points.filter((p) => p.isOpen).length
  const completed = points.filter((p) => p.isCompleted).length
  return (
    `Расписание потока на ${formatDate(now)}. ` +
    `Модулей всего ${points.length}, открыто ${opened}, зачтено ${completed}.`
  )
}
