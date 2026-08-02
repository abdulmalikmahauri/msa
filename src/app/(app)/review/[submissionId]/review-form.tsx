'use client'

import { useActionState, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { reviewSubmissionAction, type ReviewActionState } from '../actions'
import { Button } from '@/components/ui/button'
import { Field, FormError, TextArea } from '@/components/ui/field'
import { cn } from '@/lib/cn'
import { REVIEW_VERDICT, type ReviewVerdict } from '@/lib/domain/constants'

const INITIAL: ReviewActionState = {}

const CHOICES: Array<{
  value: ReviewVerdict
  title: string
  description: string
  activeClass: string
}> = [
  {
    value: REVIEW_VERDICT.APPROVED,
    title: 'Зачесть',
    description: 'Работа принята, модуль закрыт',
    activeClass: 'border-status-approved bg-status-approved-bg',
  },
  {
    value: REVIEW_VERDICT.REVISION_REQUESTED,
    title: 'Вернуть на доработку',
    description: 'Студент сможет отправить новую версию',
    activeClass: 'border-status-revision bg-status-revision-bg',
  },
]

function SubmitButton({ verdict }: { verdict: ReviewVerdict | null }) {
  const { pending } = useFormStatus()
  return (
    <Button
      type="submit"
      disabled={pending || verdict === null}
      variant={
        verdict === REVIEW_VERDICT.REVISION_REQUESTED ? 'danger' : 'primary'
      }
    >
      {pending
        ? 'Сохраняем…'
        : verdict === REVIEW_VERDICT.REVISION_REQUESTED
          ? 'Вернуть на доработку'
          : 'Зачесть работу'}
    </Button>
  )
}

export function ReviewForm({ submissionId }: { submissionId: string }) {
  const [state, formAction] = useActionState(reviewSubmissionAction, INITIAL)
  const [verdict, setVerdict] = useState<ReviewVerdict | null>(null)

  const needsComment = verdict === REVIEW_VERDICT.REVISION_REQUESTED

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="submissionId" value={submissionId} />

      <FormError>{state.error}</FormError>

      <fieldset>
        <legend className="mb-2 text-[0.8125rem] font-semibold text-ink-muted">
          Решение
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {CHOICES.map((choice) => (
            <label
              key={choice.value}
              className={cn(
                'cursor-pointer rounded-md border px-4 py-3 transition-colors',
                verdict === choice.value
                  ? choice.activeClass
                  : 'border-line hover:border-gold hover:bg-gold-soft/20',
              )}
            >
              <span className="flex items-start gap-3">
                <input
                  type="radio"
                  name="verdict"
                  value={choice.value}
                  checked={verdict === choice.value}
                  onChange={() => setVerdict(choice.value)}
                  className="mt-0.5 size-4 shrink-0 accent-[#540016]"
                />
                <span>
                  <span className="block text-[0.9375rem] font-semibold text-ink">
                    {choice.title}
                  </span>
                  <span className="mt-0.5 block text-[0.75rem] leading-snug text-ink-muted">
                    {choice.description}
                  </span>
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <Field
        label="Комментарий студенту"
        required={needsComment}
        hint={
          needsComment
            ? 'Обязателен: студент должен понять, что именно исправить'
            : 'Необязателен, но помогает — что получилось хорошо'
        }
      >
        {(aria) => (
          <TextArea
            {...aria}
            name="comment"
            rows={6}
            required={needsComment}
            placeholder={
              needsComment
                ? 'Что нужно доработать и почему…'
                : 'Что в работе сильное…'
            }
          />
        )}
      </Field>

      <div className="flex items-center gap-4">
        <SubmitButton verdict={verdict} />
        <span className="text-[0.8125rem] text-ink-faint">
          Студент получит письмо с решением
        </span>
      </div>
    </form>
  )
}
