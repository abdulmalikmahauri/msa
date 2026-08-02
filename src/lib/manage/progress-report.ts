import 'server-only'

import { db } from '@/lib/db'
import {
  CELL_STATE,
  parseEnrollmentStatus,
  SUBMISSION_STATUS,
  type CellState,
  type EnrollmentStatus,
  type SubmissionStatus,
} from '@/lib/domain/constants'
import { latestStatusByAssignment } from '@/lib/domain/submissions'

/**
 * Сводка по потоку для куратора и администратора.
 *
 * Одна таблица «студент × модуль» отвечает на вопрос, ради которого сюда
 * заходят: у кого что не сдано. Проценты прохождения показываются рядом, но
 * основное — это ячейки со статусами.
 */

export type StudentRow = {
  userId: string
  name: string
  email: string
  status: EnrollmentStatus
  hasAccepted: boolean
  lessonsCompleted: number
  quizzesPassed: number
  approvedAssignments: number
  cells: Array<{ moduleId: string; state: CellState }>
}

export type CohortReport = {
  moduleTitles: Array<{ id: string; index: number; title: string }>
  lessonTotal: number
  quizTotal: number
  assignmentTotal: number
  rows: StudentRow[]
  pendingReviewCount: number
}

export async function buildCohortReport(cohortId: string): Promise<CohortReport | null> {
  const cohort = await db.cohort.findUnique({
    where: { id: cohortId },
    select: {
      course: {
        select: {
          modules: {
            orderBy: { order: 'asc' },
            select: {
              id: true,
              title: true,
              lessons: { select: { id: true } },
              quiz: { select: { id: true } },
              assignments: { select: { id: true } },
            },
          },
        },
      },
      enrollments: {
        orderBy: { user: { name: 'asc' } },
        select: {
          id: true,
          status: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              consentAcceptedAt: true,
            },
          },
          lessonProgress: { select: { lessonId: true } },
          quizAttempts: {
            where: { isPassed: true },
            select: { quizId: true },
          },
          submissions: {
            select: { assignmentId: true, status: true, attemptNumber: true },
          },
        },
      },
    },
  })
  if (!cohort) return null

  const modules = cohort.course.modules
  const lessonTotal = modules.reduce((sum, m) => sum + m.lessons.length, 0)
  const quizTotal = modules.filter((m) => m.quiz !== null).length
  const assignmentTotal = modules.reduce((sum, m) => sum + m.assignments.length, 0)

  const rows: StudentRow[] = cohort.enrollments.map((enrollment) => {
    const completedLessons = new Set(
      enrollment.lessonProgress.map((p) => p.lessonId),
    )
    const passedQuizzes = new Set(enrollment.quizAttempts.map((a) => a.quizId))

    const latestByAssignment = latestStatusByAssignment(enrollment.submissions)

    const cells = modules.map((module) => ({
      moduleId: module.id,
      state: resolveCellState(module, passedQuizzes, latestByAssignment),
    }))

    return {
      userId: enrollment.user.id,
      name: enrollment.user.name,
      email: enrollment.user.email,
      status: parseEnrollmentStatus(enrollment.status),
      // Согласие проставляется при принятии приглашения вместе с паролем,
      // поэтому оно и служит признаком — тянуть в память хеш пароля ради
      // проверки на null незачем.
      hasAccepted: enrollment.user.consentAcceptedAt !== null,
      lessonsCompleted: completedLessons.size,
      quizzesPassed: passedQuizzes.size,
      approvedAssignments: [...latestByAssignment.values()].filter(
        (status) => status === SUBMISSION_STATUS.APPROVED,
      ).length,
      cells,
    }
  })

  // Отдельный проход, а не инкремент внутри map выше: тот собирает строки и не
  // должен по пути менять внешний счётчик. Считаются именно работы, а не
  // модули: в модуле может быть несколько заданий на проверке разом.
  const pendingReviewCount = cohort.enrollments.reduce(
    (total, enrollment) =>
      total +
      [...latestStatusByAssignment(enrollment.submissions).values()].filter(
        (status) => status === SUBMISSION_STATUS.SUBMITTED,
      ).length,
    0,
  )

  return {
    moduleTitles: modules.map((module, index) => ({
      id: module.id,
      index: index + 1,
      title: module.title,
    })),
    lessonTotal,
    quizTotal,
    assignmentTotal,
    rows,
    pendingReviewCount,
  }
}

function resolveCellState(
  module: {
    quiz: { id: string } | null
    assignments: Array<{ id: string }>
  },
  passedQuizzes: ReadonlySet<string>,
  latestByAssignment: ReadonlyMap<string, SubmissionStatus>,
): CellState {
  const needsQuiz = module.quiz !== null
  const hasWork = needsQuiz || module.assignments.length > 0

  if (!hasWork) return CELL_STATE.NOTHING_REQUIRED

  const statuses = module.assignments.map(
    (assignment) => latestByAssignment.get(assignment.id) ?? null,
  )

  // Порядок проверок — по срочности для куратора: сначала то, что ждёт его
  // действия, потом то, что ждёт действия студента.
  if (statuses.includes(SUBMISSION_STATUS.SUBMITTED)) return CELL_STATE.IN_REVIEW
  if (statuses.includes(SUBMISSION_STATUS.REVISION_REQUESTED)) {
    return CELL_STATE.REVISION
  }
  if (statuses.includes(null)) return CELL_STATE.NOT_SUBMITTED

  if (needsQuiz && !passedQuizzes.has(module.quiz!.id)) {
    return CELL_STATE.NOT_SUBMITTED
  }

  return CELL_STATE.APPROVED
}
