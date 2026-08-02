'use client'

import { updateCohortAction } from '../actions'
import { Field, TextInput } from '@/components/ui/field'
import { CheckboxField, ManageForm } from '@/components/ui/manage-form'
import { toDateInputValue } from '@/lib/schedule/dates'

export function CohortSettingsForm({
  cohort,
}: {
  cohort: { id: string; title: string; startDate: Date; isActive: boolean }
}) {
  const startValue = toDateInputValue(cohort.startDate)

  return (
    <ManageForm action={updateCohortAction} submitLabel="Сохранить поток">
      <input type="hidden" name="cohortId" value={cohort.id} />

      <Field label="Название потока" required>
        {(aria) => (
          <TextInput {...aria} name="title" defaultValue={cohort.title} required />
        )}
      </Field>

      <Field
        label="Дата старта"
        required
        hint="Сдвиг даты пересчитает открытие всех модулей и все дедлайны"
      >
        {(aria) => (
          <TextInput
            {...aria}
            name="startDate"
            type="date"
            defaultValue={startValue}
            required
          />
        )}
      </Field>

      <CheckboxField
        name="isActive"
        label="Поток активен"
        description="У закрытого потока студенты теряют его из списка активных"
        defaultChecked={cohort.isActive}
      />
    </ManageForm>
  )
}
