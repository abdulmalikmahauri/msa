'use client'

import { createCohortAction } from './actions'
import { Field, Select, TextInput } from '@/components/ui/field'
import { ManageForm } from '@/components/ui/manage-form'

export function CreateCohortForm({
  courses,
}: {
  courses: Array<{ id: string; title: string; _count: { modules: number } }>
}) {
  return (
    <ManageForm
      action={createCohortAction}
      submitLabel="Создать поток"
      size="md"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Курс" required>
          {(aria) => (
            <Select {...aria} name="courseId" required defaultValue="">
              <option value="" disabled>
                Выберите курс
              </option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title} ({course._count.modules} мод.)
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label="Название потока" required>
          {(aria) => (
            <TextInput
              {...aria}
              name="title"
              required
              placeholder="Сентябрь 2026"
            />
          )}
        </Field>
      </div>

      <Field
        label="Дата старта"
        required
        hint="От неё считаются открытие модулей и дедлайны. Дату можно изменить позже — расписание пересчитается."
      >
        {(aria) => <TextInput {...aria} name="startDate" type="date" required />}
      </Field>
    </ManageForm>
  )
}
