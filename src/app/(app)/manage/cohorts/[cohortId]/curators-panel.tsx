'use client'

import { assignCuratorAction, removeCuratorAction } from '../actions'
import { Field, Select } from '@/components/ui/field'
import { DeleteButton, ManageForm } from '@/components/ui/manage-form'
import { Panel, PanelHeader } from '@/components/ui/surface'
import { parseRole, ROLE_LABEL } from '@/lib/domain/constants'

export function CuratorsPanel({
  cohortId,
  curators,
  candidates,
}: {
  cohortId: string
  curators: Array<{ id: string; name: string; email: string }>
  candidates: Array<{ id: string; name: string; email: string; role: string }>
}) {
  const assigned = new Set(curators.map((curator) => curator.id))
  const available = candidates.filter((person) => !assigned.has(person.id))

  return (
    <Panel>
      <PanelHeader
        eyebrow="Доступ"
        title="Кураторы потока"
        description="Куратор видит очередь проверки и прогресс только по своим потокам."
      />

      {curators.length > 0 && (
        <ul className="divide-y divide-line border-b border-line">
          {curators.map((curator) => (
            <li
              key={curator.id}
              className="flex items-center justify-between gap-3 px-5 py-3 sm:px-6"
            >
              <div className="min-w-0">
                <p className="truncate text-[0.9375rem] text-ink">
                  {curator.name}
                </p>
                <p className="truncate text-[0.75rem] text-ink-faint">
                  {curator.email}
                </p>
              </div>
              <DeleteButton
                action={removeCuratorAction}
                hidden={{ cohortId, userId: curator.id }}
                label="Снять"
                confirmText={`Снять ${curator.name} с этого потока?`}
              />
            </li>
          ))}
        </ul>
      )}

      <div className="px-5 py-5 sm:px-6">
        {available.length === 0 ? (
          <p className="text-[0.875rem] text-ink-muted">
            {candidates.length === 0
              ? 'Кураторов пока нет — заведите их в разделе «Люди».'
              : 'Все кураторы уже назначены на этот поток.'}
          </p>
        ) : (
          <ManageForm action={assignCuratorAction} submitLabel="Назначить">
            <input type="hidden" name="cohortId" value={cohortId} />
            <Field label="Кого назначить" required>
              {(aria) => (
                <Select {...aria} name="userId" required defaultValue="">
                  <option value="" disabled>
                    Выберите человека
                  </option>
                  {available.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name} — {ROLE_LABEL[parseRole(person.role)]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </ManageForm>
        )}
      </div>
    </Panel>
  )
}
