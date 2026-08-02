'use client'

import { updateCourseAction } from '../actions'
import { Field, TextArea, TextInput } from '@/components/ui/field'
import { CheckboxField, ManageForm } from '@/components/ui/manage-form'

export function CourseSettingsForm({
  course,
}: {
  course: {
    id: string
    title: string
    description: string
    isPublished: boolean
    sequentialAccess: boolean
  }
}) {
  return (
    <ManageForm
      action={updateCourseAction}
      submitLabel="Сохранить курс"
      size="md"
    >
      <input type="hidden" name="courseId" value={course.id} />

      <Field label="Название" required>
        {(aria) => (
          <TextInput {...aria} name="title" defaultValue={course.title} required />
        )}
      </Field>

      <Field label="Описание">
        {(aria) => (
          <TextArea
            {...aria}
            name="description"
            rows={3}
            defaultValue={course.description}
          />
        )}
      </Field>

      <div className="flex flex-col gap-3">
        <CheckboxField
          name="isPublished"
          label="Курс опубликован"
          description="Черновик виден только администратору"
          defaultChecked={course.isPublished}
        />
        <CheckboxField
          name="sequentialAccess"
          label="Последовательное прохождение"
          description="Следующий модуль откроется только после сдачи теста и зачёта всех заданий предыдущего. По умолчанию выключено: на первом потоке жёсткая блокировка чаще создаёт затыки, чем дисциплину."
          defaultChecked={course.sequentialAccess}
        />
      </div>
    </ManageForm>
  )
}
