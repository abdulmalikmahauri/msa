'use client'

import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { createCourseAction, type ManageActionState } from './actions'
import { Button } from '@/components/ui/button'
import { Field, FormError, TextArea, TextInput } from '@/components/ui/field'

const INITIAL: ManageActionState = {}

function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending}>
      {pending ? 'Создаём…' : 'Создать курс'}
    </Button>
  )
}

export function CreateCourseForm() {
  const [state, formAction] = useActionState(createCourseAction, INITIAL)

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormError>{state.error}</FormError>

      <Field label="Название" required>
        {(aria) => (
          <TextInput
            {...aria}
            name="title"
            required
            placeholder="Управление ростом бизнеса"
          />
        )}
      </Field>

      <Field label="Описание" hint="Видно студенту на главной курса">
        {(aria) => (
          <TextArea
            {...aria}
            name="description"
            rows={3}
            placeholder="Для кого курс и какой результат даёт"
          />
        )}
      </Field>

      <div>
        <SubmitButton />
      </div>
    </form>
  )
}
