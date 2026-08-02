'use client'

import {
  addQuestionAction,
  deleteAssignmentAction,
  deleteAttachmentAction,
  deleteLessonAction,
  deleteModuleAction,
  deleteQuestionAction,
  saveAssignmentAction,
  saveLessonAction,
  saveQuizAction,
  updateModuleAction,
} from '../actions'
import { Badge } from '@/components/ui/badge'
import { Field, TextArea, TextInput } from '@/components/ui/field'
import {
  CheckboxField,
  DeleteButton,
  ManageForm,
} from '@/components/ui/manage-form'
import { parseQuestionKind, QUESTION_KIND_LABEL } from '@/lib/domain/constants'
import { formatFileSize } from '@/lib/format'

export type ModuleData = {
  id: string
  title: string
  order: number
  openOffsetDays: number
  lessons: Array<{
    id: string
    title: string
    contentHtml: string
    videoUrl: string | null
    attachments: Array<{ id: string; fileName: string; sizeBytes: number }>
  }>
  quiz: {
    id: string
    title: string
    passingScorePercent: number
    maxAttempts: number
    questions: Array<{
      id: string
      text: string
      kind: string
      options: Array<{ id: string; text: string; isCorrect: boolean }>
    }>
  } | null
  assignments: Array<{
    id: string
    title: string
    descriptionHtml: string
    dueOffsetDays: number
    allowLateSubmission: boolean
    requiresFile: boolean
  }>
}

/**
 * Редактор модуля. Всё раскрывается через <details>: в курсе из десяти модулей
 * с уроками одновременно развёрнутая форма нужна ровно одна, а нативный
 * disclosure не требует ни состояния, ни клиентского роутинга.
 */
export function ModuleSection({
  module,
  courseId,
  index,
}: {
  module: ModuleData
  courseId: string
  index: number
}) {
  return (
    <details className="group rounded-lg border border-line bg-surface shadow-[var(--shadow-raised)]">
      <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-4 sm:px-6">
        <span
          className="font-display text-xl font-semibold text-burgundy tabular"
          aria-hidden
        >
          {String(index).padStart(2, '0')}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[1.0625rem] font-semibold text-ink">
            {module.title}
          </span>
          <span className="mt-0.5 block text-[0.8125rem] text-ink-muted tabular">
            Открывается на {module.openOffsetDays}-й день · уроков{' '}
            {module.lessons.length} · заданий {module.assignments.length}
            {module.quiz && ` · тест на ${module.quiz.questions.length} вопр.`}
          </span>
        </span>
        <span className="shrink-0 text-[0.75rem] text-ink-faint transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>

      <div className="flex flex-col gap-6 border-t border-line px-5 py-5 sm:px-6">
        <section>
          <h3 className="eyebrow mb-3">Настройки модуля</h3>
          <ManageForm
            action={updateModuleAction}
            submitLabel="Сохранить модуль"
            footer={
              <DeleteButton
                action={deleteModuleAction}
                hidden={{ moduleId: module.id, courseId }}
                label="Удалить модуль"
                confirmText={`Удалить модуль «${module.title}» со всеми уроками, тестом и заданиями? Работы студентов по нему тоже удалятся.`}
              />
            }
          >
            <input type="hidden" name="moduleId" value={module.id} />
            <input type="hidden" name="courseId" value={courseId} />
            <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
              <Field label="Название" required>
                {(aria) => (
                  <TextInput {...aria} name="title" defaultValue={module.title} required />
                )}
              </Field>
              <Field
                label="День открытия"
                hint="Отсчёт от даты старта потока"
              >
                {(aria) => (
                  <TextInput
                    {...aria}
                    name="openOffsetDays"
                    type="number"
                    min={0}
                    max={730}
                    defaultValue={module.openOffsetDays}
                  />
                )}
              </Field>
            </div>
          </ManageForm>
        </section>

        <LessonsSection module={module} courseId={courseId} />
        <QuizSection module={module} courseId={courseId} />
        <AssignmentsSection module={module} courseId={courseId} />
      </div>
    </details>
  )
}

function LessonsSection({
  module,
  courseId,
}: {
  module: ModuleData
  courseId: string
}) {
  return (
    <section>
      <h3 className="eyebrow mb-3">Уроки</h3>

      <div className="mb-3 flex flex-col gap-2">
        {module.lessons.map((lesson) => (
          <details
            key={lesson.id}
            className="rounded-md border border-line bg-surface-sunk/50"
          >
            <summary className="cursor-pointer list-none px-4 py-2.5 text-[0.9375rem] text-ink">
              {lesson.title}
              {lesson.attachments.length > 0 && (
                <span className="ml-2 text-[0.75rem] text-ink-faint">
                  · файлов {lesson.attachments.length}
                </span>
              )}
            </summary>
            <div className="border-t border-line px-4 py-4">
              <LessonForm
                courseId={courseId}
                moduleId={module.id}
                lesson={lesson}
              />
            </div>
          </details>
        ))}
        {module.lessons.length === 0 && (
          <p className="text-[0.875rem] text-ink-faint">
            Уроков пока нет.
          </p>
        )}
      </div>

      <details className="rounded-md border border-dashed border-line-strong">
        <summary className="cursor-pointer list-none px-4 py-2.5 text-[0.875rem] font-semibold text-ink-muted">
          + Добавить урок
        </summary>
        <div className="border-t border-line px-4 py-4">
          <LessonForm courseId={courseId} moduleId={module.id} />
        </div>
      </details>
    </section>
  )
}

function LessonForm({
  courseId,
  moduleId,
  lesson,
}: {
  courseId: string
  moduleId: string
  lesson?: ModuleData['lessons'][number]
}) {
  return (
    <div className="flex flex-col gap-4">
      <ManageForm
        action={saveLessonAction}
        submitLabel={lesson ? 'Сохранить урок' : 'Добавить урок'}
        footer={
          lesson && (
            <DeleteButton
              action={deleteLessonAction}
              hidden={{ lessonId: lesson.id, courseId }}
              label="Удалить урок"
              confirmText={`Удалить урок «${lesson.title}»?`}
            />
          )
        }
      >
        <input type="hidden" name="courseId" value={courseId} />
        <input type="hidden" name="moduleId" value={moduleId} />
        {lesson && <input type="hidden" name="lessonId" value={lesson.id} />}

        <Field label="Название урока" required>
          {(aria) => (
            <TextInput
              {...aria}
              name="title"
              defaultValue={lesson?.title}
              required
            />
          )}
        </Field>

        <Field
          label="Содержание"
          hint="HTML: <p>, <h2>, <ul>, <ol>, <strong>, <a>, <blockquote>, <table>"
        >
          {(aria) => (
            <TextArea
              {...aria}
              name="contentHtml"
              rows={10}
              defaultValue={lesson?.contentHtml}
              className="font-mono text-[0.8125rem]"
              placeholder="<p>Текст урока…</p>"
            />
          )}
        </Field>

        <Field
          label="Ссылка на видео"
          hint="YouTube, Rutube или ссылка на плеер VK. Необязательно"
        >
          {(aria) => (
            <TextInput
              {...aria}
              name="videoUrl"
              type="url"
              defaultValue={lesson?.videoUrl ?? ''}
              placeholder="https://rutube.ru/video/..."
            />
          )}
        </Field>

        <Field label="Прикрепить файлы" hint="Можно выбрать несколько">
          {(aria) => (
            <input
              {...aria}
              name="attachments"
              type="file"
              multiple
              className="w-full cursor-pointer rounded-md border border-dashed border-line-strong bg-surface px-3.5 py-2.5 text-[0.8125rem] text-ink-muted file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-burgundy file:px-3 file:py-1 file:text-[0.75rem] file:font-semibold file:text-white"
            />
          )}
        </Field>
      </ManageForm>

      {lesson && lesson.attachments.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {lesson.attachments.map((file) => (
            <li
              key={file.id}
              className="flex items-center justify-between gap-3 rounded border border-line bg-surface px-3 py-2"
            >
              <span className="truncate text-[0.8125rem] text-ink">
                {file.fileName}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="text-[0.75rem] text-ink-faint tabular">
                  {formatFileSize(file.sizeBytes)}
                </span>
                <DeleteButton
                  action={deleteAttachmentAction}
                  hidden={{ attachmentId: file.id, courseId }}
                  label="Убрать"
                  confirmText={`Удалить файл «${file.fileName}»?`}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function QuizSection({
  module,
  courseId,
}: {
  module: ModuleData
  courseId: string
}) {
  const { quiz } = module

  return (
    <section>
      <h3 className="eyebrow mb-3">Тест модуля</h3>

      <div className="mb-4 rounded-md border border-line bg-surface-sunk/50 px-4 py-4">
        <ManageForm
          action={saveQuizAction}
          submitLabel={quiz ? 'Сохранить тест' : 'Создать тест'}
        >
          <input type="hidden" name="courseId" value={courseId} />
          <input type="hidden" name="moduleId" value={module.id} />
          <div className="grid gap-3 sm:grid-cols-[1fr_10rem_10rem]">
            <Field label="Название теста" required>
              {(aria) => (
                <TextInput
                  {...aria}
                  name="title"
                  defaultValue={quiz?.title ?? `Проверка знаний: ${module.title}`}
                  required
                />
              )}
            </Field>
            <Field label="Проходной балл, %">
              {(aria) => (
                <TextInput
                  {...aria}
                  name="passingScorePercent"
                  type="number"
                  min={1}
                  max={100}
                  defaultValue={quiz?.passingScorePercent ?? 70}
                />
              )}
            </Field>
            <Field label="Попыток">
              {(aria) => (
                <TextInput
                  {...aria}
                  name="maxAttempts"
                  type="number"
                  min={1}
                  max={20}
                  defaultValue={quiz?.maxAttempts ?? 3}
                />
              )}
            </Field>
          </div>
        </ManageForm>
      </div>

      {quiz && (
        <>
          {quiz.questions.length > 0 && (
            <ol className="mb-3 flex flex-col gap-2">
              {quiz.questions.map((question, index) => (
                <li
                  key={question.id}
                  className="rounded-md border border-line bg-surface px-4 py-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[0.9375rem] text-ink">
                        <span className="mr-2 font-semibold text-gold-deep tabular">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        {question.text}
                      </p>
                      <ul className="mt-2 flex flex-col gap-0.5">
                        {question.options.map((option) => (
                          <li
                            key={option.id}
                            className={
                              option.isCorrect
                                ? 'text-[0.8125rem] font-semibold text-status-approved'
                                : 'text-[0.8125rem] text-ink-muted'
                            }
                          >
                            {option.isCorrect ? '✓ ' : '· '}
                            {option.text}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <Badge tone="neutral">
                        {QUESTION_KIND_LABEL[parseQuestionKind(question.kind)]}
                      </Badge>
                      <DeleteButton
                        action={deleteQuestionAction}
                        hidden={{ questionId: question.id, courseId }}
                        confirmText="Удалить вопрос?"
                      />
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}

          <details className="rounded-md border border-dashed border-line-strong">
            <summary className="cursor-pointer list-none px-4 py-2.5 text-[0.875rem] font-semibold text-ink-muted">
              + Добавить вопрос
            </summary>
            <div className="border-t border-line px-4 py-4">
              <ManageForm action={addQuestionAction} submitLabel="Добавить вопрос">
                <input type="hidden" name="courseId" value={courseId} />
                <input type="hidden" name="quizId" value={quiz.id} />

                <Field label="Вопрос" required>
                  {(aria) => (
                    <TextArea {...aria} name="text" rows={2} required />
                  )}
                </Field>

                <Field
                  label="Варианты ответа"
                  required
                  hint="По одному на строку. Верный отметьте звёздочкой в начале. Несколько звёздочек — вопрос с несколькими верными ответами."
                >
                  {(aria) => (
                    <TextArea
                      {...aria}
                      name="options"
                      rows={5}
                      required
                      className="font-mono text-[0.8125rem]"
                      placeholder={'*Верный вариант\nНеверный вариант\nЕщё один'}
                    />
                  )}
                </Field>
              </ManageForm>
            </div>
          </details>
        </>
      )}
    </section>
  )
}

function AssignmentsSection({
  module,
  courseId,
}: {
  module: ModuleData
  courseId: string
}) {
  return (
    <section>
      <h3 className="eyebrow mb-3">Домашние задания</h3>

      <div className="mb-3 flex flex-col gap-2">
        {module.assignments.map((assignment) => (
          <details
            key={assignment.id}
            className="rounded-md border border-line bg-surface-sunk/50"
          >
            <summary className="cursor-pointer list-none px-4 py-2.5 text-[0.9375rem] text-ink">
              {assignment.title}
              <span className="ml-2 text-[0.75rem] text-ink-faint tabular">
                · дедлайн на {assignment.dueOffsetDays}-й день
              </span>
            </summary>
            <div className="border-t border-line px-4 py-4">
              <AssignmentForm
                courseId={courseId}
                moduleId={module.id}
                assignment={assignment}
              />
            </div>
          </details>
        ))}
        {module.assignments.length === 0 && (
          <p className="text-[0.875rem] text-ink-faint">Заданий пока нет.</p>
        )}
      </div>

      <details className="rounded-md border border-dashed border-line-strong">
        <summary className="cursor-pointer list-none px-4 py-2.5 text-[0.875rem] font-semibold text-ink-muted">
          + Добавить задание
        </summary>
        <div className="border-t border-line px-4 py-4">
          <AssignmentForm courseId={courseId} moduleId={module.id} />
        </div>
      </details>
    </section>
  )
}

function AssignmentForm({
  courseId,
  moduleId,
  assignment,
}: {
  courseId: string
  moduleId: string
  assignment?: ModuleData['assignments'][number]
}) {
  return (
    <ManageForm
      action={saveAssignmentAction}
      submitLabel={assignment ? 'Сохранить задание' : 'Добавить задание'}
      footer={
        assignment && (
          <DeleteButton
            action={deleteAssignmentAction}
            hidden={{ assignmentId: assignment.id, courseId }}
            label="Удалить задание"
            confirmText={`Удалить задание «${assignment.title}»? Отправленные работы студентов удалятся вместе с ним.`}
          />
        )
      }
    >
      <input type="hidden" name="courseId" value={courseId} />
      <input type="hidden" name="moduleId" value={moduleId} />
      {assignment && (
        <input type="hidden" name="assignmentId" value={assignment.id} />
      )}

      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <Field label="Название задания" required>
          {(aria) => (
            <TextInput
              {...aria}
              name="title"
              defaultValue={assignment?.title}
              required
            />
          )}
        </Field>
        <Field label="День дедлайна" hint="Отсчёт от старта потока">
          {(aria) => (
            <TextInput
              {...aria}
              name="dueOffsetDays"
              type="number"
              min={0}
              max={730}
              defaultValue={assignment?.dueOffsetDays ?? 7}
            />
          )}
        </Field>
      </div>

      <Field label="Условие задания" hint="HTML, как в уроке">
        {(aria) => (
          <TextArea
            {...aria}
            name="descriptionHtml"
            rows={6}
            defaultValue={assignment?.descriptionHtml}
            className="font-mono text-[0.8125rem]"
            placeholder="<p>Что нужно сделать и по каким критериям оценивается…</p>"
          />
        )}
      </Field>

      <div className="flex flex-col gap-2">
        <CheckboxField
          name="allowLateSubmission"
          label="Принимать после дедлайна"
          description="Работа примется с пометкой «просрочено»"
          defaultChecked={assignment?.allowLateSubmission ?? true}
        />
        <CheckboxField
          name="requiresFile"
          label="Обязательно приложить файл"
          description="Текстового ответа будет недостаточно"
          defaultChecked={assignment?.requiresFile ?? false}
        />
      </div>
    </ManageForm>
  )
}
