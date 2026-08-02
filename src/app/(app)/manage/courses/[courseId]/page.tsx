import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Container } from '@/components/layout/app-header'
import { PageHeading, Panel } from '@/components/ui/surface'
import { requireAdmin } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { CourseSettingsForm } from './course-settings-form'
import { AddModuleForm } from './add-module-form'
import { ModuleSection } from './module-section'

export const metadata: Metadata = { title: 'Редактор курса' }

export default async function CourseEditorPage({
  params,
}: {
  params: Promise<{ courseId: string }>
}) {
  const { courseId } = await params
  await requireAdmin()

  const course = await db.course.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      title: true,
      description: true,
      isPublished: true,
      sequentialAccess: true,
      cohorts: {
        orderBy: { startDate: 'desc' },
        select: { id: true, title: true, _count: { select: { enrollments: true } } },
      },
      modules: {
        orderBy: { order: 'asc' },
        select: {
          id: true,
          title: true,
          order: true,
          openOffsetDays: true,
          lessons: {
            orderBy: { order: 'asc' },
            select: {
              id: true,
              title: true,
              contentHtml: true,
              videoUrl: true,
              attachments: {
                orderBy: { createdAt: 'asc' },
                select: { id: true, fileName: true, sizeBytes: true },
              },
            },
          },
          quiz: {
            select: {
              id: true,
              title: true,
              passingScorePercent: true,
              maxAttempts: true,
              questions: {
                orderBy: { order: 'asc' },
                select: {
                  id: true,
                  text: true,
                  kind: true,
                  options: {
                    orderBy: { order: 'asc' },
                    select: { id: true, text: true, isCorrect: true },
                  },
                },
              },
            },
          },
          assignments: {
            orderBy: { order: 'asc' },
            select: {
              id: true,
              title: true,
              descriptionHtml: true,
              dueOffsetDays: true,
              allowLateSubmission: true,
              requiresFile: true,
            },
          },
        },
      },
    },
  })
  if (!course) notFound()

  const lastOffset = course.modules.reduce(
    (max, module) => Math.max(max, module.openOffsetDays),
    0,
  )

  return (
    <Container>
      <nav className="mb-6">
        <Link
          href="/manage/courses"
          className="text-[0.8125rem] font-semibold text-ink-muted underline decoration-gold underline-offset-4 transition-colors hover:text-burgundy"
        >
          ← Все курсы
        </Link>
      </nav>

      <PageHeading eyebrow="Редактор курса" title={course.title} />

      <Panel className="mb-[var(--spacing-block)] px-5 py-5 sm:px-6">
        <h2 className="eyebrow mb-4">Настройки курса</h2>
        <CourseSettingsForm course={course} />
      </Panel>

      {course.cohorts.length > 0 && (
        <Panel className="mb-[var(--spacing-block)] px-5 py-4 sm:px-6">
          <h2 className="eyebrow mb-3">Потоки по этому курсу</h2>
          <ul className="flex flex-wrap gap-2">
            {course.cohorts.map((cohort) => (
              <li key={cohort.id}>
                <Link
                  href={`/manage/cohorts/${cohort.id}`}
                  className="inline-flex rounded-md border border-line px-3 py-1.5 text-[0.8125rem] text-ink transition-colors hover:border-gold hover:bg-gold-soft/25"
                >
                  {cohort.title}
                  <span className="ml-2 text-ink-faint tabular">
                    {cohort._count.enrollments}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h2 className="eyebrow">Модули и содержание</h2>
        <p className="text-[0.75rem] text-ink-faint tabular">
          Всего модулей {course.modules.length}
          {lastOffset > 0 && ` · программа рассчитана на ${lastOffset} дней`}
        </p>
      </div>

      <div className="mb-4 flex flex-col gap-3">
        {course.modules.map((module, index) => (
          <ModuleSection
            key={module.id}
            module={module}
            courseId={course.id}
            index={index + 1}
          />
        ))}
      </div>

      <Panel className="px-5 py-5 sm:px-6">
        <h2 className="eyebrow mb-4">Новый модуль</h2>
        <AddModuleForm
          courseId={course.id}
          suggestedOffset={course.modules.length === 0 ? 0 : lastOffset + 7}
        />
      </Panel>
    </Container>
  )
}
