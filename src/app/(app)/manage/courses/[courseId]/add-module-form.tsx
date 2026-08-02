'use client'

import { createModuleAction } from '../actions'
import { Field, TextInput } from '@/components/ui/field'
import { ManageForm } from '@/components/ui/manage-form'

export function AddModuleForm({
  courseId,
  suggestedOffset,
}: {
  courseId: string
  /** Следующий модуль обычно через неделю после предыдущего — подставляем */
  suggestedOffset: number
}) {
  return (
    <ManageForm
      action={createModuleAction}
      submitLabel="Добавить модуль"
      size="md"
    >
      <input type="hidden" name="courseId" value={courseId} />
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <Field label="Название модуля" required>
          {(aria) => (
            <TextInput
              {...aria}
              name="title"
              required
              placeholder="Диагностика бизнеса"
            />
          )}
        </Field>
        <Field label="День открытия" hint="Отсчёт от старта потока">
          {(aria) => (
            <TextInput
              {...aria}
              name="openOffsetDays"
              type="number"
              min={0}
              max={730}
              defaultValue={suggestedOffset}
            />
          )}
        </Field>
      </div>
    </ManageForm>
  )
}
