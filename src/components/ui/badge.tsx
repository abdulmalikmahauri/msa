import { cn } from '@/lib/cn'
import {
  SUBMISSION_STATUS,
  SUBMISSION_STATUS_LABEL,
  type SubmissionStatus,
} from '@/lib/domain/constants'

type Tone = 'approved' | 'revision' | 'review' | 'overdue' | 'neutral' | 'gold'

const TONES: Record<Tone, string> = {
  approved: 'bg-status-approved-bg text-status-approved',
  revision: 'bg-status-revision-bg text-status-revision',
  review: 'bg-status-review-bg text-status-review',
  overdue: 'bg-status-overdue-bg text-status-overdue',
  neutral: 'bg-surface-sunk text-ink-muted',
  gold: 'bg-gold-soft text-gold-deep',
}

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: Tone
  children: React.ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.75rem] font-semibold leading-none',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

const SUBMISSION_TONE: Record<SubmissionStatus, Tone> = {
  [SUBMISSION_STATUS.APPROVED]: 'approved',
  [SUBMISSION_STATUS.REVISION_REQUESTED]: 'revision',
  [SUBMISSION_STATUS.SUBMITTED]: 'review',
}

export function SubmissionBadge({
  status,
  isLate,
}: {
  status: SubmissionStatus
  isLate?: boolean
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge tone={SUBMISSION_TONE[status]}>
        {SUBMISSION_STATUS_LABEL[status]}
      </Badge>
      {isLate && <Badge tone="overdue">Просрочено</Badge>}
    </span>
  )
}

/** «Не сдано» — отсутствие работы, отдельный визуальный вес. */
export function NotSubmittedBadge({ isOverdue }: { isOverdue: boolean }) {
  return (
    <Badge tone={isOverdue ? 'overdue' : 'neutral'}>
      {isOverdue ? 'Не сдано, просрочено' : 'Не сдано'}
    </Badge>
  )
}
