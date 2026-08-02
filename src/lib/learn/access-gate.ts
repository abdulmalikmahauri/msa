import 'server-only'

import { db } from '@/lib/db'
import { ENROLLMENT_STATUS, SUBMISSION_STATUS } from '@/lib/domain/constants'
import {
  computeModuleAccess,
  type ModuleCompletion,
} from '@/lib/schedule/access'

/**
 * Единственная точка, отвечающая на вопрос «можно ли этому студенту работать
 * с этим модулем прямо сейчас».
 *
 * Раньше проверка жила только на страницах: они фильтровали модули по
 * `access.isOpen` перед рендером, а Server Actions довольствовались фактом
 * зачисления. Из этого следовали две дыры.
 *
 * Первая: `Enrollment.status` не проверялся нигде. Кнопка «Отчислен» в
 * админке меняла строку в базе и ничего не отзывала — студент продолжал
 * читать материалы и сдавать работы.
 *
 * Вторая: модули и задания принадлежат курсу, а не потоку, поэтому их
 * идентификаторы общие для всех запусков курса. Зная id задания из потока, где
 * модуль уже открыт, студент другого потока мог отправить по нему работу через
 * прямой вызов экшена — в обход и расписания, и последовательного доступа.
 */

export type StudentGate = {
  enrollmentId: string
  cohortStartDate: Date
}

export async function openModuleGate(params: {
  userId: string
  cohortId: string
  moduleId: string
  now?: Date
}): Promise<StudentGate | null> {
  const now = params.now ?? new Date()

  const enrollment = await db.enrollment.findUnique({
    where: {
      cohortId_userId: { cohortId: params.cohortId, userId: params.userId },
    },
    select: {
      id: true,
      status: true,
      cohort: {
        select: {
          startDate: true,
          isActive: true,
          courseId: true,
          course: { select: { sequentialAccess: true } },
        },
      },
    },
  })

  // Отчисленный и завершивший обучение больше не работают с материалами;
  // закрытый поток тоже перестаёт принимать действия.
  if (!enrollment) return null
  if (enrollment.status !== ENROLLMENT_STATUS.ACTIVE) return null
  if (!enrollment.cohort.isActive) return null

  const module = await db.module.findUnique({
    where: { id: params.moduleId },
    select: { id: true, order: true, openOffsetDays: true, courseId: true },
  })
  if (!module || module.courseId !== enrollment.cohort.courseId) return null

  const gate: StudentGate = {
    enrollmentId: enrollment.id,
    cohortStartDate: enrollment.cohort.startDate,
  }

  // В свободном режиме доступ определяется одной датой, и разбирать зачёты
  // всех предыдущих модулей незачем.
  if (!enrollment.cohort.course.sequentialAccess) {
    const [access] = computeModuleAccess({
      cohortStart: enrollment.cohort.startDate,
      sequentialAccess: false,
      now,
      modules: [module],
      completionByModuleId: new Map(),
    })
    return access?.isOpen ? gate : null
  }

  const isOpen = await isOpenInSequentialMode({
    enrollmentId: enrollment.id,
    courseId: enrollment.cohort.courseId,
    cohortStart: enrollment.cohort.startDate,
    moduleId: module.id,
    now,
  })

  return isOpen ? gate : null
}

/** Последовательный режим требует состояния по всем предыдущим модулям. */
async function isOpenInSequentialMode(params: {
  enrollmentId: string
  courseId: string
  cohortStart: Date
  moduleId: string
  now: Date
}): Promise<boolean> {
  const modules = await db.module.findMany({
    where: { courseId: params.courseId },
    orderBy: { order: 'asc' },
    select: {
      id: true,
      order: true,
      openOffsetDays: true,
      quiz: { select: { id: true } },
      assignments: { select: { id: true } },
    },
  })

  const [passedQuizzes, submissions] = await Promise.all([
    db.quizAttempt.findMany({
      where: { enrollmentId: params.enrollmentId, isPassed: true },
      select: { quizId: true },
    }),
    db.submission.findMany({
      where: { enrollmentId: params.enrollmentId },
      orderBy: { attemptNumber: 'desc' },
      select: { assignmentId: true, status: true },
    }),
  ])

  const passedQuizIds = new Set(passedQuizzes.map((attempt) => attempt.quizId))
  const latestStatus = new Map<string, string>()
  for (const submission of submissions) {
    if (!latestStatus.has(submission.assignmentId)) {
      latestStatus.set(submission.assignmentId, submission.status)
    }
  }

  const completionByModuleId = new Map<string, ModuleCompletion>(
    modules.map((module) => [
      module.id,
      {
        hasQuiz: module.quiz !== null,
        isQuizPassed: module.quiz ? passedQuizIds.has(module.quiz.id) : false,
        assignmentCount: module.assignments.length,
        approvedAssignmentCount: module.assignments.filter(
          (assignment) =>
            latestStatus.get(assignment.id) === SUBMISSION_STATUS.APPROVED,
        ).length,
      },
    ]),
  )

  const access = computeModuleAccess({
    cohortStart: params.cohortStart,
    sequentialAccess: true,
    now: params.now,
    modules: modules.map((module) => ({
      id: module.id,
      order: module.order,
      openOffsetDays: module.openOffsetDays,
    })),
    completionByModuleId,
  })

  return access.find((item) => item.moduleId === params.moduleId)?.isOpen ?? false
}

/**
 * Доступ к материалу урока для скачивания файла. Отдельная функция, потому что
 * файловый роут знает только id вложения и должен сам дойти до модуля.
 */
export async function canDownloadLessonAttachment(params: {
  userId: string
  courseId: string
  moduleId: string
  now?: Date
}): Promise<boolean> {
  const enrollments = await db.enrollment.findMany({
    where: {
      userId: params.userId,
      status: ENROLLMENT_STATUS.ACTIVE,
      cohort: { courseId: params.courseId, isActive: true },
    },
    select: { cohortId: true },
  })

  // Курс может идти в нескольких потоках: доступ есть, если модуль открыт хотя
  // бы в одном потоке, где студент реально учится.
  for (const enrollment of enrollments) {
    const gate = await openModuleGate({
      userId: params.userId,
      cohortId: enrollment.cohortId,
      moduleId: params.moduleId,
      now: params.now,
    })
    if (gate) return true
  }

  return false
}
