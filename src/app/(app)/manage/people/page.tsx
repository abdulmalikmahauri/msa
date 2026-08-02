import type { Metadata } from 'next'
import { Container } from '@/components/layout/app-header'
import { Badge } from '@/components/ui/badge'
import { PageHeading, Panel, PanelHeader } from '@/components/ui/surface'
import { requireAdmin } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { parseRole, ROLE, ROLE_LABEL } from '@/lib/domain/constants'
import { formatDate } from '@/lib/schedule/dates'
import { CreateStaffForm } from './create-staff-form'

export const metadata: Metadata = { title: 'Люди' }

export default async function PeoplePage() {
  await requireAdmin()

  const [staff, students] = await Promise.all([
    db.user.findMany({
      where: { role: { in: [ROLE.ADMIN, ROLE.CURATOR] } },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        passwordHash: true,
        createdAt: true,
        _count: { select: { curatedCohorts: true } },
      },
    }),
    db.user.findMany({
      where: { role: ROLE.STUDENT },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        email: true,
        passwordHash: true,
        createdAt: true,
        _count: { select: { enrollments: true } },
      },
    }),
  ])

  return (
    <Container>
      <PageHeading
        eyebrow="Администрирование"
        title="Люди"
        description="Студенты появляются здесь автоматически при зачислении на поток. Кураторов и администраторов заводите вручную."
      />

      <Panel className="mb-[var(--spacing-block)] px-5 py-5 sm:px-6">
        <h2 className="eyebrow mb-4">Добавить куратора или администратора</h2>
        <CreateStaffForm />
      </Panel>

      <Panel className="mb-[var(--spacing-block)]">
        <PanelHeader title="Команда" description={`Всего ${staff.length}`} />
        <ul className="divide-y divide-line">
          {staff.map((person) => (
            <li
              key={person.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6"
            >
              <div className="min-w-0">
                <p className="truncate text-[0.9375rem] text-ink">
                  {person.name}
                </p>
                <p className="truncate text-[0.75rem] text-ink-faint tabular">
                  {person.email} · потоков {person._count.curatedCohorts}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {!person.passwordHash && (
                  <Badge tone="neutral">Не принял приглашение</Badge>
                )}
                <Badge tone={person.role === ROLE.ADMIN ? 'gold' : 'neutral'}>
                  {ROLE_LABEL[parseRole(person.role)]}
                </Badge>
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel>
        <PanelHeader title="Студенты" description={`Всего ${students.length}`} />
        {students.length === 0 ? (
          <p className="px-5 py-6 text-[0.875rem] text-ink-muted sm:px-6">
            Студенты появятся здесь после зачисления на поток.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {students.map((person) => (
              <li
                key={person.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6"
              >
                <div className="min-w-0">
                  <p className="truncate text-[0.9375rem] text-ink">
                    {person.name}
                  </p>
                  <p className="truncate text-[0.75rem] text-ink-faint tabular">
                    {person.email} · потоков {person._count.enrollments} ·
                    добавлен {formatDate(person.createdAt)}
                  </p>
                </div>
                {!person.passwordHash && (
                  <Badge tone="neutral">Не принял приглашение</Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Container>
  )
}
