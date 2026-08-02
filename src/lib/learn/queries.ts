import 'server-only'

import { db } from '@/lib/db'
import {
  ENROLLMENT_STATUS,
  parseSubmissionStatus,
  SUBMISSION_STATUS,
  type SubmissionStatus,
} from '@/lib/domain/constants'
import { latestByAssignment } from '@/lib/domain/submissions'
import {
  computeModuleAccess,
  isModuleCompleted,
  type ModuleAccess,
  type ModuleCompletion,
} from '@/lib/schedule/access'
import { assignmentDueAt, moduleOpensAt } from '@/lib/schedule/dates'

/**
 * Сборка учебного плана студента.
 *
 * Данные тянутся одним запросом с вложенными связями, а расписание и допуск
 * считаются в памяти чистыми функциями из lib/schedule. Так решение «открыт
 * ли модуль» живёт в одном месте и покрыто тестами, а не размазано по SQL.
 */

export type LessonView = {
  id: string
  title: string
  isCompleted: boolean
}

export type QuizView = {
  id: string
  title: string
  passingScorePercent: number
  maxAttempts: number
  attemptsUsed: number
  bestScorePercent: number | null
  isPassed: boolean
  questionCount: number
}

export type AssignmentView = {
  id: string
  title: string
  dueAt: Date
  isOverdue: boolean
  allowLateSubmission: boolean
  /** null — работа ещё не отправлялась */
  status: SubmissionStatus | null
  isLate: boolean
  attemptNumber: number
  reviewComment: string | null
}

export type ModuleView = {
  id: string
  index: number
  title: string
  access: ModuleAccess
  isCompleted: boolean
  lessons: LessonView[]
  quiz: QuizView | null
  assignments: AssignmentView[]
}

export type CoursePlan = {
  enrollmentId: string
  cohortId: string
  cohortTitle: string
  courseTitle: string
  courseDescription: string
  startDate: Date
  modules: ModuleView[]
}

/**
 * Только поля, которые действительно попадают в ModuleView.
 *
 * `include` без `select` тянул бы contentHtml всех уроков и descriptionHtml
 * всех заданий курса — на странице одного урока это означало бы вычитать и
 * выбросить весь текстовый контент программы.
 */
const MODULE_SELECT = {
  id: true,
  order: true,
  title: true,
  openOffsetDays: true,
  lessons: {
    orderBy: { order: 'asc' },
    select: { id: true, title: true },
  },
  quiz: {
    select: {
      id: true,
      title: true,
      passingScorePercent: true,
      maxAttempts: true,
      questions: { select: { id: true } },
    },
  },
  assignments: {
    orderBy: { order: 'asc' },
    select: {
      id: true,
      title: true,
      dueOffsetDays: true,
      allowLateSubmission: true,
    },
  },
} as const

/** Учебный план студента по конкретному зачислению. Null — доступа нет. */
export async function getCoursePlan(
  userId: string,
  cohortId: string,
  now: Date = new Date(),
): Promise<CoursePlan | null> {
  const enrollment = await db.enrollment.findUnique({
    // Отчисленный студент не должен видеть материалы: статус зачисления —
    // это контроль доступа, а не пометка для отчёта
    where: {
      cohortId_userId: { cohortId, userId },
      status: ENROLLMENT_STATUS.ACTIVE,
    },
    select: {
      id: true,
      cohort: {
        select: {
          id: true,
          title: true,
          startDate: true,
          course: {
            select: {
              title: true,
              description: true,
              sequentialAccess: true,
              modules: {
                orderBy: { order: 'asc' },
                select: MODULE_SELECT,
              },
            },
          },
        },
      },
    },
  })

  if (!enrollment) return null

  const { cohort } = enrollment
  const { course } = cohort

  const [progress, attempts, submissions] = await Promise.all([
    db.lessonProgress.findMany({
      where: { enrollmentId: enrollment.id },
      select: { lessonId: true },
    }),
    db.quizAttempt.findMany({
      where: { enrollmentId: enrollment.id, completedAt: { not: null } },
      select: { quizId: true, scorePercent: true, isPassed: true },
    }),
    db.submission.findMany({
      where: { enrollmentId: enrollment.id },
      select: {
        assignmentId: true,
        attemptNumber: true,
        status: true,
        isLate: true,
        review: { select: { comment: true } },
      },
    }),
  ])

  const completedLessons = new Set(progress.map((p) => p.lessonId))
  const latestSubmission = latestByAssignment(submissions)

  const attemptsByQuiz = new Map<string, typeof attempts>()
  for (const attempt of attempts) {
    const list = attemptsByQuiz.get(attempt.quizId) ?? []
    list.push(attempt)
    attemptsByQuiz.set(attempt.quizId, list)
  }

  const completionByModuleId = new Map<string, ModuleCompletion>()
  for (const module of course.modules) {
    const quizAttempts = module.quiz
      ? (attemptsByQuiz.get(module.quiz.id) ?? [])
      : []
    const approved = module.assignments.filter(
      (a) => latestSubmission.get(a.id)?.status === SUBMISSION_STATUS.APPROVED,
    ).length

    completionByModuleId.set(module.id, {
      hasQuiz: module.quiz !== null,
      isQuizPassed: quizAttempts.some((a) => a.isPassed),
      assignmentCount: module.assignments.length,
      approvedAssignmentCount: approved,
    })
  }

  const accessList = computeModuleAccess({
    cohortStart: cohort.startDate,
    sequentialAccess: course.sequentialAccess,
    now,
    modules: course.modules.map((m) => ({
      id: m.id,
      order: m.order,
      openOffsetDays: m.openOffsetDays,
    })),
    completionByModuleId,
  })
  const accessById = new Map(accessList.map((a) => [a.moduleId, a]))

  const modules: ModuleView[] = course.modules.map((module, position) => {
    const access = accessById.get(module.id) ?? {
      moduleId: module.id,
      isOpen: false,
      reason: 'NOT_YET_BY_DATE' as const,
      opensAt: moduleOpensAt(cohort.startDate, module.openOffsetDays),
    }
    const completion = completionByModuleId.get(module.id)!
    const quizAttempts = module.quiz
      ? (attemptsByQuiz.get(module.quiz.id) ?? [])
      : []

    return {
      id: module.id,
      index: position + 1,
      title: module.title,
      access,
      isCompleted: isModuleCompleted(completion),
      lessons: module.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        isCompleted: completedLessons.has(lesson.id),
      })),
      quiz: module.quiz
        ? {
            id: module.quiz.id,
            title: module.quiz.title,
            passingScorePercent: module.quiz.passingScorePercent,
            maxAttempts: module.quiz.maxAttempts,
            attemptsUsed: quizAttempts.length,
            bestScorePercent:
              quizAttempts.length > 0
                ? Math.max(...quizAttempts.map((a) => a.scorePercent))
                : null,
            isPassed: quizAttempts.some((a) => a.isPassed),
            questionCount: module.quiz.questions.length,
          }
        : null,
      assignments: module.assignments.map((assignment) => {
        const dueAt = assignmentDueAt(cohort.startDate, assignment.dueOffsetDays)
        const submission = latestSubmission.get(assignment.id)

        return {
          id: assignment.id,
          title: assignment.title,
          dueAt,
          isOverdue: now.getTime() > dueAt.getTime(),
          allowLateSubmission: assignment.allowLateSubmission,
          status: submission ? parseSubmissionStatus(submission.status) : null,
          isLate: submission?.isLate ?? false,
          attemptNumber: submission?.attemptNumber ?? 0,
          reviewComment: submission?.review?.comment ?? null,
        }
      }),
    }
  })

  return {
    enrollmentId: enrollment.id,
    cohortId: cohort.id,
    cohortTitle: cohort.title,
    courseTitle: course.title,
    courseDescription: course.description,
    startDate: cohort.startDate,
    modules,
  }
}

/**
 * Потоки студента для стартового экрана. Отчисленные показываются с пометкой
 * статуса — сам поток при этом уже недоступен, доступ отсекает getCoursePlan.
 */
export async function listStudentCohorts(userId: string) {
  return db.enrollment.findMany({
    where: { userId },
    orderBy: { cohort: { startDate: 'desc' } },
    select: {
      status: true,
      cohort: {
        select: {
          id: true,
          title: true,
          startDate: true,
          isActive: true,
          course: { select: { title: true, description: true } },
        },
      },
    },
  })
}

/**
 * Ближайшие несданные дедлайны студента — блок «что горит» на дашборде.
 * Считается из уже собранного плана, повторных запросов к БД не делает.
 */
export function collectPendingDeadlines(plan: CoursePlan, limit = 4) {
  return plan.modules
    .filter((module) => module.access.isOpen)
    .flatMap((module) =>
      module.assignments
        .filter(
          (a) =>
            a.status === null ||
            a.status === SUBMISSION_STATUS.REVISION_REQUESTED,
        )
        .map((a) => ({ ...a, moduleTitle: module.title, moduleIndex: module.index })),
    )
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
    .slice(0, limit)
}
