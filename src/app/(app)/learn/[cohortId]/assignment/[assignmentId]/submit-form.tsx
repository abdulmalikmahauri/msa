'use client'

import { useActionState, useRef, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { submitAssignmentAction, type LearnActionState } from '../../actions'
import { Button } from '@/components/ui/button'
import {
  Field,
  FormError,
  FormSuccess,
  TextArea,
} from '@/components/ui/field'
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  MAX_UPLOAD_BYTES,
} from '@/lib/domain/constants'
import { formatFileSize } from '@/lib/format'

const INITIAL: LearnActionState = {}
const ACCEPT = ALLOWED_UPLOAD_MIME_TYPES.join(',')

function SubmitButton({ blocked }: { blocked: boolean }) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending || blocked}>
      {pending ? 'Отправляем…' : 'Отправить на проверку'}
    </Button>
  )
}

export function SubmitAssignmentForm({
  cohortId,
  assignmentId,
  requiresFile,
}: {
  cohortId: string
  assignmentId: string
  requiresFile: boolean
}) {
  const [state, formAction] = useActionState(submitAssignmentAction, INITIAL)
  const [files, setFiles] = useState<File[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  const oversized = files.filter((file) => file.size > MAX_UPLOAD_BYTES)

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="cohortId" value={cohortId} />
      <input type="hidden" name="assignmentId" value={assignmentId} />

      <FormError>{state.error}</FormError>
      <FormSuccess>{state.success}</FormSuccess>

      <Field
        label="Ответ"
        hint={
          requiresFile
            ? 'К этому заданию обязательно приложить файл'
            : 'Можно ответить текстом, приложить файл или сделать и то, и другое'
        }
      >
        {(aria) => (
          <TextArea
            {...aria}
            name="textAnswer"
            rows={8}
            placeholder="Опишите решение, выводы, расчёты…"
          />
        )}
      </Field>

      <div className="flex flex-col gap-2">
        <label
          htmlFor="assignment-files"
          className="text-[0.8125rem] font-semibold text-ink-muted"
        >
          Файлы
          {requiresFile && <span className="ml-1 text-status-revision">*</span>}
        </label>
        <input
          ref={inputRef}
          id="assignment-files"
          name="files"
          type="file"
          multiple
          accept={ACCEPT}
          required={requiresFile}
          onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
          className="w-full cursor-pointer rounded-md border border-dashed border-line-strong bg-surface px-3.5 py-3 text-[0.875rem] text-ink-muted transition-colors file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-burgundy file:px-3 file:py-1.5 file:text-[0.8125rem] file:font-semibold file:text-white hover:border-gold"
        />
        <p className="text-[0.75rem] text-ink-faint">
          PDF, Word, Excel, PowerPoint, изображения, ZIP. До{' '}
          {formatFileSize(MAX_UPLOAD_BYTES)} на файл.
        </p>

        {files.length > 0 && (
          <ul className="flex flex-col gap-1">
            {files.map((file) => (
              <li
                key={`${file.name}-${file.size}`}
                className="flex items-center justify-between gap-3 text-[0.8125rem]"
              >
                <span className="truncate text-ink">{file.name}</span>
                <span
                  className={
                    file.size > MAX_UPLOAD_BYTES
                      ? 'shrink-0 font-semibold text-status-revision tabular'
                      : 'shrink-0 text-ink-faint tabular'
                  }
                >
                  {formatFileSize(file.size)}
                </span>
              </li>
            ))}
          </ul>
        )}

        {oversized.length > 0 && (
          <p className="text-[0.8125rem] text-status-revision">
            Файл больше {formatFileSize(MAX_UPLOAD_BYTES)} загрузить не
            получится — уменьшите или разбейте на части.
          </p>
        )}
      </div>

      <div className="flex items-center gap-3">
        {/* Отправка с заведомо слишком большим файлом гарантированно упадёт на
            сервере — не стоит тратить время студента на загрузку впустую */}
        <SubmitButton blocked={oversized.length > 0} />
        {files.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setFiles([])
              if (inputRef.current) inputRef.current.value = ''
            }}
          >
            Убрать файлы
          </Button>
        )}
      </div>
    </form>
  )
}
