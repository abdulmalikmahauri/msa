'use client'

import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { submitQuizAction, type LearnActionState } from '../../actions'
import { Button } from '@/components/ui/button'
import { FormError, FormSuccess } from '@/components/ui/field'
import { Panel } from '@/components/ui/surface'
import { QUESTION_KIND } from '@/lib/domain/constants'

const INITIAL: LearnActionState = {}

type Question = {
  id: string
  text: string
  kind: string
  options: Array<{ id: string; text: string }>
}

function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending}>
      {pending ? 'Проверяем…' : 'Завершить тест'}
    </Button>
  )
}

export function QuizForm({
  cohortId,
  quizId,
  questions,
  attemptNumber,
}: {
  cohortId: string
  quizId: string
  questions: Question[]
  attemptNumber: number
}) {
  const [state, formAction] = useActionState(submitQuizAction, INITIAL)

  // После завершённой попытки форма не показывается: результат уже в истории,
  // а повторная отправка тех же ответов ничего не изменит.
  if (state.success) {
    return state.quizPassed ? (
      <FormSuccess>{state.success}</FormSuccess>
    ) : (
      // Несданный тест — не успех: зелёная плашка здесь читалась бы как зачёт
      <p
        role="status"
        className="rounded-md border border-status-review/25 bg-status-review-bg px-3.5 py-2.5 text-[0.875rem] text-status-review"
      >
        {state.success}
      </p>
    )
  }

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="cohortId" value={cohortId} />
      <input type="hidden" name="quizId" value={quizId} />

      <FormError>{state.error}</FormError>

      <p className="text-[0.8125rem] text-ink-muted">
        Попытка {attemptNumber}. Ответы засчитываются целиком: в вопросах с
        несколькими верными вариантами нужно отметить все.
      </p>

      {questions.map((question, index) => {
        const isMultiple = question.kind === QUESTION_KIND.MULTIPLE
        return (
          <Panel key={question.id} className="px-5 py-5 sm:px-6">
            <fieldset>
              <legend className="mb-4 flex gap-3">
                <span
                  className="mt-0.5 font-display text-base font-semibold text-gold-deep tabular"
                  aria-hidden
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="text-[1.0625rem] font-medium leading-snug text-ink">
                  {question.text}
                  {isMultiple && (
                    <span className="mt-1 block text-[0.75rem] font-normal text-ink-faint">
                      Несколько верных ответов
                    </span>
                  )}
                </span>
              </legend>

              <div className="flex flex-col gap-2 pl-9">
                {question.options.map((option) => (
                  <label
                    key={option.id}
                    className="flex cursor-pointer items-start gap-3 rounded-md border border-line px-3.5 py-2.5 transition-colors hover:border-gold hover:bg-gold-soft/25 has-[:checked]:border-burgundy has-[:checked]:bg-burgundy/[0.04]"
                  >
                    <input
                      type={isMultiple ? 'checkbox' : 'radio'}
                      name={`q_${question.id}`}
                      value={option.id}
                      className="mt-0.5 size-4 shrink-0 accent-[#540016]"
                    />
                    <span className="text-[0.9375rem] leading-snug text-ink">
                      {option.text}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </Panel>
        )
      })}

      <div className="flex items-center gap-4">
        <SubmitButton />
        <span className="text-[0.8125rem] text-ink-faint">
          Попытка засчитается сразу после отправки
        </span>
      </div>
    </form>
  )
}
