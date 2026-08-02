'use client'

import { useActionState } from 'react'
import { useFormStatus } from 'react-dom'
import { resetPasswordAction, type ActionState } from '../../actions'
import { Button } from '@/components/ui/button'
import { Field, FormError, TextInput } from '@/components/ui/field'
import { MIN_PASSWORD_LENGTH } from '@/lib/domain/constants'

const INITIAL: ActionState = {}

function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending} className="w-full">
      {pending ? 'Сохраняем…' : 'Сохранить пароль'}
    </Button>
  )
}

export function ResetForm({ token }: { token: string }) {
  const [state, formAction] = useActionState(resetPasswordAction, INITIAL)

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <FormError>{state.error}</FormError>

      <Field
        label="Новый пароль"
        hint={`Не короче ${MIN_PASSWORD_LENGTH} символов`}
        required
      >
        {(aria) => (
          <TextInput
            {...aria}
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            autoFocus
            required
          />
        )}
      </Field>

      <Field label="Повторите пароль" required>
        {(aria) => (
          <TextInput
            {...aria}
            name="passwordConfirm"
            type="password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            required
          />
        )}
      </Field>

      <SubmitButton />
    </form>
  )
}
