'use client'

import { createStaffAction } from '../cohorts/actions'
import { Field, Select, TextInput } from '@/components/ui/field'
import { ManageForm } from '@/components/ui/manage-form'
import { ROLE, ROLE_LABEL } from '@/lib/domain/constants'

export function CreateStaffForm() {
  return (
    <ManageForm
      action={createStaffAction}
      submitLabel="Отправить приглашение"
      size="md"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Имя" required>
          {(aria) => (
            <TextInput {...aria} name="name" required placeholder="Анна Смирнова" />
          )}
        </Field>

        <Field label="Email" required>
          {(aria) => (
            <TextInput
              {...aria}
              name="email"
              type="email"
              required
              placeholder="anna@msa.ru"
            />
          )}
        </Field>

        <Field label="Роль" required>
          {(aria) => (
            <Select {...aria} name="role" required defaultValue={ROLE.CURATOR}>
              <option value={ROLE.CURATOR}>{ROLE_LABEL.CURATOR}</option>
              <option value={ROLE.ADMIN}>{ROLE_LABEL.ADMIN}</option>
            </Select>
          )}
        </Field>
      </div>
    </ManageForm>
  )
}
