'use client'

import { useFormStatus } from 'react-dom'
import { markLessonCompleteAction } from '../../actions'
import { Button } from '@/components/ui/button'

function SubmitButton({ isCompleted }: { isCompleted: boolean }) {
  const { pending } = useFormStatus()

  if (isCompleted) {
    return (
      <p className="text-[0.875rem] font-semibold text-status-approved">
        Урок отмечен как пройденный
      </p>
    )
  }

  return (
    <Button type="submit" disabled={pending}>
      {pending ? 'Отмечаем…' : 'Отметить пройденным'}
    </Button>
  )
}

export function CompleteLessonButton({
  cohortId,
  lessonId,
  isCompleted,
}: {
  cohortId: string
  lessonId: string
  isCompleted: boolean
}) {
  return (
    <form action={markLessonCompleteAction}>
      <input type="hidden" name="cohortId" value={cohortId} />
      <input type="hidden" name="lessonId" value={lessonId} />
      <SubmitButton isCompleted={isCompleted} />
    </form>
  )
}
