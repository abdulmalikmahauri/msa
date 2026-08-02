import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Container } from '@/components/layout/app-header'
import { Badge } from '@/components/ui/badge'
import { DataPair, PageHeading, Panel, PanelHeader } from '@/components/ui/surface'
import { canManageCohort, requireStaff } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { ENROLLMENT_STATUS, ROLE } from '@/lib/domain/constants'
import { buildCohortReport } from '@/lib/manage/progress-report'
import { assignmentDueAt, formatDate, moduleOpensAt } from '@/lib/schedule/dates'
import { CohortSettingsForm } from './cohort-settings-form'
import { CuratorsPanel } from './curators-panel'
import { EnrollPanel } from './enroll-panel'
import { ProgressTable } from './progress-table'

export const metadata: Metadata = { title: 'Поток' }

export default async function CohortPage({
  params,
}: {
  params: Promise<{ cohortId: string }>
}) {
  const { cohortId } = await params
  const user = await requireStaff()
  const isAdmin = user.role === ROLE.ADMIN

  if (!(await canManageCohort(user, cohortId))) notFound()

  const cohort = await db.cohort.findUnique({
    where: { id: cohortId },
    select: {
      id: true,
      title: true,
      startDate: true,
      isActive: true,
      course: {
        select: {
          id: true,
          title: true,
          sequentialAccess: true,
          modules: {
            orderBy: { order: 'asc' },
            select: {
              id: true,
              title: true,
              openOffsetDays: true,
              assignments: {
                orderBy: { order: 'asc' },
                select: { id: true, title: true, dueOffsetDays: true },
              },
            },
          },
        },
      },
      curators: {
        select: { user: { select: { id: true, name: true, email: true } } },
      },
      enrollments: {
        orderBy: { user: { name: 'asc' } },
        select: {
          status: true,
          user: {
            select: { id: true, name: true, email: true, passwordHash: true },
          },
        },
      },
    },
  })
  if (!cohort) notFound()

  const [report, staffCandidates] = await Promise.all([
    buildCohortReport(cohortId),
    isAdmin
      ? db.user.findMany({
          where: { role: { in: [ROLE.CURATOR, ROLE.ADMIN] }, isActive: true },
          orderBy: { name: 'asc' },
          select: { id: true, name: true, email: true, role: true },
        })
      : Promise.resolve([]),
  ])
  if (!report) notFound()

  const activeCount = cohort.enrollments.filter(
    (e) => e.status === ENROLLMENT_STATUS.ACTIVE,
  ).length
  const notAcceptedCount = cohort.enrollments.filter(
    (e) => e.user.passwordHash === null,
  ).length

  return (
    <Container width="wide">
      <nav className="mb-6">
        <Link
          href="/manage/cohorts"
          className="text-[0.8125rem] font-semibold text-ink-muted underline decoration-gold underline-offset-4 transition-colors hover:text-burgundy"
        >
          ← Все потоки
        </Link>
      </nav>

      <PageHeading
        eyebrow={cohort.course.title}
        title={cohort.title}
        action={
          <div className="flex items-center gap-2">
            {report.pendingReviewCount > 0 && (
              <Link
                href="/review"
                className="inline-flex h-9 items-center rounded-md bg-status-review-bg px-3 text-[0.8125rem] font-semibold text-status-review transition-opacity hover:opacity-80"
              >
                На проверке: {report.pendingReviewCount}
              </Link>
            )}
            <Badge tone={cohort.isActive ? 'gold' : 'neutral'}>
              {cohort.isActive ? 'Активен' : 'Закрыт'}
            </Badge>
          </div>
        }
      />

      <Panel className="mb-[var(--spacing-block)] px-5 py-4 sm:px-6">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <DataPair label="Старт">{formatDate(cohort.startDate)}</DataPair>
          <DataPair label="Студентов">
            {activeCount}
            {notAcceptedCount > 0 && (
              <span className="ml-2 text-[0.8125rem] text-ink-faint">
                не приняли {notAcceptedCount}
              </span>
            )}
          </DataPair>
          <DataPair label="Модулей">{report.moduleTitles.length}</DataPair>
          <DataPair label="Режим доступа">
            {cohort.course.sequentialAccess ? 'Последовательный' : 'Свободный'}
          </DataPair>
        </dl>
      </Panel>

      <Panel className="mb-[var(--spacing-block)]">
        <PanelHeader
          eyebrow="Сводка"
          title="Прогресс потока"
          description="Столбцы — модули, ячейка показывает самое срочное состояние по модулю."
        />
        <ProgressTable report={report} />
      </Panel>

      <Panel className="mb-[var(--spacing-block)]">
        <PanelHeader
          eyebrow="Расписание"
          title="Что и когда открывается"
          description="Даты вычисляются от старта потока. Чтобы сдвинуть всё разом, измените дату старта."
        />
        <ul className="divide-y divide-line">
          {cohort.course.modules.map((module, index) => (
            <li
              key={module.id}
              className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-3 sm:px-6"
            >
              <span className="text-[0.9375rem] text-ink">
                <span className="mr-3 font-semibold text-burgundy tabular">
                  {String(index + 1).padStart(2, '0')}
                </span>
                {module.title}
              </span>
              <span className="text-[0.8125rem] text-ink-muted tabular">
                открытие{' '}
                {formatDate(moduleOpensAt(cohort.startDate, module.openOffsetDays))}
                {module.assignments.map((assignment) => (
                  <span key={assignment.id} className="ml-3 text-ink-faint">
                    ДЗ до{' '}
                    {formatDate(
                      assignmentDueAt(cohort.startDate, assignment.dueOffsetDays),
                    )}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Panel>

      {isAdmin && (
        <div className="grid gap-4 lg:grid-cols-2">
          <EnrollPanel
            cohortId={cohort.id}
            enrollments={cohort.enrollments.map((enrollment) => ({
              userId: enrollment.user.id,
              name: enrollment.user.name,
              email: enrollment.user.email,
              status: enrollment.status,
              hasAccepted: enrollment.user.passwordHash !== null,
            }))}
          />

          <div className="flex flex-col gap-4">
            <CuratorsPanel
              cohortId={cohort.id}
              curators={cohort.curators.map((link) => link.user)}
              candidates={staffCandidates}
            />

            <Panel className="px-5 py-5 sm:px-6">
              <h2 className="eyebrow mb-4">Настройки потока</h2>
              <CohortSettingsForm cohort={cohort} />
            </Panel>
          </div>
        </div>
      )}
    </Container>
  )
}
