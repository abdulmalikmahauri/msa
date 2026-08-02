import type { Metadata } from 'next'
import Link from 'next/link'
import { Container } from '@/components/layout/app-header'
import { Badge } from '@/components/ui/badge'
import { EmptyState, PageHeading, Panel } from '@/components/ui/surface'
import { requireAdmin } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { pluralize } from '@/lib/format'
import { CreateCourseForm } from './create-course-form'

export const metadata: Metadata = { title: 'Курсы' }

export default async function CoursesPage() {
  await requireAdmin()

  const courses = await db.course.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      title: true,
      description: true,
      isPublished: true,
      sequentialAccess: true,
      _count: { select: { modules: true, cohorts: true } },
    },
  })

  return (
    <Container>
      <PageHeading
        eyebrow="Администрирование"
        title="Курсы"
        description="Курс — это программа вне времени. Даты появляются у потока, поэтому один курс переиспользуется для любого числа запусков."
      />

      <Panel className="mb-[var(--spacing-block)] px-5 py-5 sm:px-6">
        <h2 className="eyebrow mb-4">Новый курс</h2>
        <CreateCourseForm />
      </Panel>

      {courses.length === 0 ? (
        <EmptyState
          title="Курсов пока нет"
          description="Создайте первый курс, добавьте модули и уроки, затем запустите поток и зачислите студентов."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {courses.map((course) => (
            <li key={course.id}>
              <Panel className="transition-shadow hover:shadow-[var(--shadow-float)]">
                <Link
                  href={`/manage/courses/${course.id}`}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6"
                >
                  <div className="min-w-0">
                    <h2 className="text-[1.0625rem] font-semibold text-ink">
                      {course.title}
                    </h2>
                    <p className="mt-1 text-[0.8125rem] text-ink-muted tabular">
                      {course._count.modules}{' '}
                      {pluralize(course._count.modules, 'модуль', 'модуля', 'модулей')}
                      {' · '}
                      {course._count.cohorts}{' '}
                      {pluralize(course._count.cohorts, 'поток', 'потока', 'потоков')}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {course.sequentialAccess && (
                      <Badge tone="neutral">Последовательный</Badge>
                    )}
                    <Badge tone={course.isPublished ? 'approved' : 'neutral'}>
                      {course.isPublished ? 'Опубликован' : 'Черновик'}
                    </Badge>
                  </div>
                </Link>
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </Container>
  )
}
