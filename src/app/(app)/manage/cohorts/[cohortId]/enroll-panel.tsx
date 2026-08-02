'use client'

import {
  enrollStudentsAction,
  resendInviteAction,
  setEnrollmentStatusAction,
} from '../actions'
import { Badge } from '@/components/ui/badge'
import { Field, TextArea } from '@/components/ui/field'
import { ManageForm } from '@/components/ui/manage-form'
import { Panel, PanelHeader } from '@/components/ui/surface'
import {
  ENROLLMENT_STATUS,
  ENROLLMENT_STATUS_LABEL,
  parseEnrollmentStatus,
  type EnrollmentStatus,
} from '@/lib/domain/constants'

type Enrollment = {
  userId: string
  name: string
  email: string
  status: string
  hasAccepted: boolean
}

export function EnrollPanel({
  cohortId,
  enrollments,
}: {
  cohortId: string
  enrollments: Enrollment[]
}) {
  return (
    <Panel>
      <PanelHeader
        eyebrow="Состав"
        title="Студенты потока"
        description={`Всего ${enrollments.length}`}
      />

      <div className="border-b border-line px-5 py-5 sm:px-6">
        <ManageForm action={enrollStudentsAction} submitLabel="Зачислить и пригласить">
          <input type="hidden" name="cohortId" value={cohortId} />
          <Field
            label="Список для зачисления"
            required
            hint="По одному на строку. Можно «Иван Петров <ivan@mail.ru>» или просто адрес. Уже зачисленные не продублируются."
          >
            {(aria) => (
              <TextArea
                {...aria}
                name="emails"
                rows={5}
                required
                className="font-mono text-[0.8125rem]"
                placeholder={'Иван Петров <ivan@mail.ru>\nanna@mail.ru'}
              />
            )}
          </Field>
        </ManageForm>
      </div>

      {enrollments.length > 0 && (
        <ul className="divide-y divide-line">
          {enrollments.map((enrollment) => (
            <li
              key={enrollment.userId}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6"
            >
              <div className="min-w-0">
                <p className="truncate text-[0.9375rem] text-ink">
                  {enrollment.name}
                </p>
                <p className="truncate text-[0.75rem] text-ink-faint">
                  {enrollment.email}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {!enrollment.hasAccepted && (
                  <>
                    <Badge tone="neutral">Не принял</Badge>
                    <form action={resendInviteAction}>
                      <input type="hidden" name="cohortId" value={cohortId} />
                      <input type="hidden" name="userId" value={enrollment.userId} />
                      <button
                        type="submit"
                        className="rounded px-2 py-1 text-[0.75rem] font-semibold text-ink-muted underline decoration-gold underline-offset-4 transition-colors hover:text-burgundy"
                      >
                        Выслать ещё раз
                      </button>
                    </form>
                  </>
                )}

                <StatusSwitch
                  cohortId={cohortId}
                  userId={enrollment.userId}
                  status={parseEnrollmentStatus(enrollment.status)}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function StatusSwitch({
  cohortId,
  userId,
  status,
}: {
  cohortId: string
  userId: string
  status: EnrollmentStatus
}) {
  return (
    <form action={setEnrollmentStatusAction}>
      <input type="hidden" name="cohortId" value={cohortId} />
      <input type="hidden" name="userId" value={userId} />
      <label className="sr-only" htmlFor={`status-${userId}`}>
        Статус студента {userId}
      </label>
      <select
        id={`status-${userId}`}
        name="status"
        defaultValue={status}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className="cursor-pointer rounded border border-line bg-surface px-2 py-1 text-[0.75rem] text-ink transition-colors hover:border-gold"
      >
        {Object.values(ENROLLMENT_STATUS).map((value) => (
          <option key={value} value={value}>
            {ENROLLMENT_STATUS_LABEL[value]}
          </option>
        ))}
      </select>
    </form>
  )
}
