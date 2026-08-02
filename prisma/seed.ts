import { randomBytes } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { hashPassword } from '../src/lib/auth/password'
import {
  ENROLLMENT_STATUS,
  REVIEW_VERDICT,
  ROLE,
  SUBMISSION_STATUS,
} from '../src/lib/domain/constants'
import { slugify } from '../src/lib/domain/slug'
import {
  FINANCE_COURSE,
  GROWTH_COURSE,
  type DemoCourse,
} from './demo/courses'
import {
  DEMO_CURATORS,
  DEMO_STUDENTS,
  FINANCE_STUDENTS,
  REVIEW_COMMENTS,
  SUBMISSION_TEXTS,
  type DemoStudent,
} from './demo/people'

/**
 * Наполнение базы демо-данными.
 *
 * Сид полностью пересоздаёт содержимое: демо-данные должны быть
 * воспроизводимыми, а доливка поверх существующих даёт разное состояние при
 * каждом запуске и делает проверку сценариев бессмысленной.
 *
 * Пароль администратора берётся из SEED_ADMIN_PASSWORD, иначе генерируется и
 * печатается один раз. Жёстко зашитого пароля по умолчанию здесь нет намеренно:
 * такие пароли переживают деплой и доезжают до продакшена.
 */

const db = new PrismaClient()

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'msa-demo-2026'
const DAY_MS = 24 * 60 * 60 * 1000

/** Дата старта потока, сдвинутая от сегодняшнего дня. */
function startDateShiftedBy(days: number): Date {
  const date = new Date(Date.now() + days * DAY_MS)
  date.setHours(0, 0, 0, 0)
  return date
}

function daysAfter(start: Date, days: number, hour = 14): Date {
  const date = new Date(start.getTime() + days * DAY_MS)
  date.setHours(hour, 30, 0, 0)
  return date
}

/**
 * Момент из прошлого.
 *
 * Сценарии привязаны к дедлайнам, а часть дедлайнов ещё впереди — без этой
 * поправки в демо появлялись работы, «отправленные» через неделю от сегодня.
 * Даты сдачи и проверки всегда должны быть позади текущего момента.
 */
function pastMoment(date: Date, hoursAgoIfFuture: number): Date {
  const now = Date.now()
  if (date.getTime() < now) return date
  return new Date(now - hoursAgoIfFuture * 60 * 60 * 1000)
}

async function wipe() {
  // Порядок важен: SQLite не выполняет каскады в обход внешних ключей,
  // если удалять родителей раньше детей.
  await db.emailLog.deleteMany()
  await db.submissionReview.deleteMany()
  await db.submissionFile.deleteMany()
  await db.submission.deleteMany()
  await db.quizAnswer.deleteMany()
  await db.quizAttempt.deleteMany()
  await db.lessonProgress.deleteMany()
  await db.enrollment.deleteMany()
  await db.cohortCurator.deleteMany()
  await db.cohort.deleteMany()
  await db.quizOption.deleteMany()
  await db.quizQuestion.deleteMany()
  await db.quiz.deleteMany()
  await db.assignment.deleteMany()
  await db.lessonAttachment.deleteMany()
  await db.lesson.deleteMany()
  await db.module.deleteMany()
  await db.course.deleteMany()
  await db.session.deleteMany()
  await db.inviteToken.deleteMany()
  await db.passwordResetToken.deleteMany()
  await db.user.deleteMany()
}

async function createCourse(course: DemoCourse) {
  const created = await db.course.create({
    data: {
      slug: slugify(course.title),
      title: course.title,
      description: course.description,
      isPublished: course.isPublished,
      sequentialAccess: course.sequentialAccess,
    },
    select: { id: true },
  })

  for (const [index, module] of course.modules.entries()) {
    await db.module.create({
      data: {
        courseId: created.id,
        title: module.title,
        order: index + 1,
        openOffsetDays: module.openOffsetDays,
        lessons: {
          create: module.lessons.map((lesson, lessonIndex) => ({
            title: lesson.title,
            contentHtml: lesson.contentHtml,
            videoUrl: lesson.videoUrl ?? null,
            order: lessonIndex + 1,
          })),
        },
        assignments: {
          create: module.assignments.map((assignment, assignmentIndex) => ({
            title: assignment.title,
            descriptionHtml: assignment.descriptionHtml,
            dueOffsetDays: assignment.dueOffsetDays,
            requiresFile: assignment.requiresFile ?? false,
            order: assignmentIndex + 1,
          })),
        },
        ...(module.quiz
          ? {
              quiz: {
                create: {
                  title: module.quiz.title,
                  passingScorePercent: module.quiz.passingScorePercent,
                  maxAttempts: module.quiz.maxAttempts,
                  questions: {
                    create: module.quiz.questions.map((question, qIndex) => ({
                      text: question.text,
                      kind: question.kind,
                      order: qIndex + 1,
                      options: {
                        create: question.options.map((option, oIndex) => ({
                          text: option.text,
                          isCorrect: option.isCorrect,
                          order: oIndex + 1,
                        })),
                      },
                    })),
                  },
                },
              },
            }
          : {}),
      },
    })
  }

  return db.course.findUniqueOrThrow({
    where: { id: created.id },
    select: {
      id: true,
      title: true,
      modules: {
        orderBy: { order: 'asc' },
        select: {
          id: true,
          title: true,
          openOffsetDays: true,
          lessons: { orderBy: { order: 'asc' }, select: { id: true } },
          assignments: {
            orderBy: { order: 'asc' },
            select: { id: true, dueOffsetDays: true },
          },
          quiz: {
            select: {
              id: true,
              passingScorePercent: true,
              questions: {
                orderBy: { order: 'asc' },
                select: {
                  id: true,
                  options: { select: { id: true, isCorrect: true } },
                },
              },
            },
          },
        },
      },
    },
  })
}

type LoadedCourse = Awaited<ReturnType<typeof createCourse>>

/** Полностью верная или намеренно проваленная попытка теста. */
async function recordQuizAttempt(params: {
  enrollmentId: string
  quiz: NonNullable<LoadedCourse['modules'][number]['quiz']>
  attemptNumber: number
  shouldPass: boolean
  completedAt: Date
}) {
  const { quiz, shouldPass } = params

  const answers = quiz.questions.map((question) => {
    const correctIds = question.options
      .filter((option) => option.isCorrect)
      .map((option) => option.id)
    const wrongIds = question.options
      .filter((option) => !option.isCorrect)
      .map((option) => option.id)

    const selected = shouldPass ? correctIds : wrongIds.slice(0, 1)

    return {
      questionId: question.id,
      selectedOptionIds: JSON.stringify(selected),
      isCorrect: shouldPass,
    }
  })

  const scorePercent = shouldPass ? 100 : Math.round(100 / (quiz.questions.length + 1))
  const completedAt = pastMoment(params.completedAt, 30)

  await db.quizAttempt.create({
    data: {
      enrollmentId: params.enrollmentId,
      quizId: quiz.id,
      attemptNumber: params.attemptNumber,
      scorePercent,
      isPassed: shouldPass,
      startedAt: new Date(completedAt.getTime() - 12 * 60 * 1000),
      completedAt,
      answers: { create: answers },
    },
  })
}

async function recordSubmission(params: {
  enrollmentId: string
  assignmentId: string
  attemptNumber: number
  text: string
  status: string
  submittedAt: Date
  dueAt: Date
  review?: { verdict: string; comment: string; reviewerId: string; at: Date }
}) {
  // Сдвиг на часы, а не на сутки: две версии одной работы должны различаться
  // по времени, но обе оставаться в прошлом
  const submittedAt = pastMoment(params.submittedAt, 26 - params.attemptNumber * 4)

  const submission = await db.submission.create({
    data: {
      enrollmentId: params.enrollmentId,
      assignmentId: params.assignmentId,
      attemptNumber: params.attemptNumber,
      textAnswer: params.text,
      status: params.status,
      isLate: submittedAt.getTime() > params.dueAt.getTime(),
      submittedAt,
    },
    select: { id: true },
  })

  if (params.review) {
    await db.submissionReview.create({
      data: {
        submissionId: submission.id,
        reviewerId: params.review.reviewerId,
        verdict: params.review.verdict,
        comment: params.review.comment,
        reviewedAt: pastMoment(params.review.at, 2),
      },
    })
  }
}

/** Разыгрывает сценарий студента внутри уже созданного зачисления. */
async function playScenario(params: {
  student: DemoStudent
  enrollmentId: string
  course: LoadedCourse
  startDate: Date
  curatorId: string
}) {
  const { student, enrollmentId, course, startDate, curatorId } = params
  const modules = course.modules
  const now = new Date()

  // Открытые к сегодняшнему дню модули — только по ним имеет смысл прогресс
  const openModules = modules.filter(
    (module) => startDate.getTime() + module.openOffsetDays * DAY_MS <= now.getTime(),
  )
  if (openModules.length === 0) return

  const markLessons = async (moduleCount: number) => {
    for (const module of openModules.slice(0, moduleCount)) {
      for (const lesson of module.lessons) {
        await db.lessonProgress.create({
          data: {
            enrollmentId,
            lessonId: lesson.id,
            completedAt: daysAfter(startDate, module.openOffsetDays + 1),
          },
        })
      }
    }
  }

  const firstModule = openModules[0]!
  const firstAssignment = firstModule.assignments[0]
  const dueAt = (offsetDays: number) => daysAfter(startDate, offsetDays, 23)

  switch (student.scenario) {
    case 'EXEMPLARY': {
      await markLessons(openModules.length)
      for (const module of openModules) {
        if (module.quiz) {
          await recordQuizAttempt({
            enrollmentId,
            quiz: module.quiz,
            attemptNumber: 1,
            shouldPass: true,
            completedAt: daysAfter(startDate, module.openOffsetDays + 2),
          })
        }
        for (const assignment of module.assignments) {
          await recordSubmission({
            enrollmentId,
            assignmentId: assignment.id,
            attemptNumber: 1,
            text: SUBMISSION_TEXTS.losses!,
            status: SUBMISSION_STATUS.APPROVED,
            submittedAt: daysAfter(startDate, assignment.dueOffsetDays - 2),
            dueAt: dueAt(assignment.dueOffsetDays),
            review: {
              verdict: REVIEW_VERDICT.APPROVED,
              comment: REVIEW_COMMENTS.approved!,
              reviewerId: curatorId,
              at: daysAfter(startDate, assignment.dueOffsetDays - 1),
            },
          })
        }
      }
      break
    }

    case 'ON_TRACK': {
      await markLessons(openModules.length)
      for (const [index, module] of openModules.entries()) {
        const isLast = index === openModules.length - 1
        if (module.quiz && !isLast) {
          await recordQuizAttempt({
            enrollmentId,
            quiz: module.quiz,
            attemptNumber: 1,
            shouldPass: true,
            completedAt: daysAfter(startDate, module.openOffsetDays + 2),
          })
        }
        for (const assignment of module.assignments) {
          // Последняя работа ещё у куратора — так очередь проверки не пуста
          await recordSubmission({
            enrollmentId,
            assignmentId: assignment.id,
            attemptNumber: 1,
            text: isLast ? SUBMISSION_TEXTS.role! : SUBMISSION_TEXTS.unit!,
            status: isLast
              ? SUBMISSION_STATUS.SUBMITTED
              : SUBMISSION_STATUS.APPROVED,
            submittedAt: daysAfter(startDate, assignment.dueOffsetDays - 1),
            dueAt: dueAt(assignment.dueOffsetDays),
            review: isLast
              ? undefined
              : {
                  verdict: REVIEW_VERDICT.APPROVED,
                  comment: REVIEW_COMMENTS.approved!,
                  reviewerId: curatorId,
                  at: daysAfter(startDate, assignment.dueOffsetDays),
                },
          })
        }
      }
      break
    }

    case 'REVISION': {
      await markLessons(2)
      if (firstAssignment) {
        await recordSubmission({
          enrollmentId,
          assignmentId: firstAssignment.id,
          attemptNumber: 1,
          text: SUBMISSION_TEXTS.lossesWeak!,
          status: SUBMISSION_STATUS.REVISION_REQUESTED,
          submittedAt: daysAfter(startDate, firstAssignment.dueOffsetDays - 1),
          dueAt: dueAt(firstAssignment.dueOffsetDays),
          review: {
            verdict: REVIEW_VERDICT.REVISION_REQUESTED,
            comment: REVIEW_COMMENTS.revision!,
            reviewerId: curatorId,
            at: daysAfter(startDate, firstAssignment.dueOffsetDays),
          },
        })
      }
      break
    }

    case 'RESUBMITTED': {
      await markLessons(2)
      if (firstAssignment) {
        // Две версии подряд: карточка проверки показывает историю
        await recordSubmission({
          enrollmentId,
          assignmentId: firstAssignment.id,
          attemptNumber: 1,
          text: SUBMISSION_TEXTS.lossesWeak!,
          status: SUBMISSION_STATUS.REVISION_REQUESTED,
          submittedAt: daysAfter(startDate, firstAssignment.dueOffsetDays - 3),
          dueAt: dueAt(firstAssignment.dueOffsetDays),
          review: {
            verdict: REVIEW_VERDICT.REVISION_REQUESTED,
            comment: REVIEW_COMMENTS.revision!,
            reviewerId: curatorId,
            at: daysAfter(startDate, firstAssignment.dueOffsetDays - 2),
          },
        })
        await recordSubmission({
          enrollmentId,
          assignmentId: firstAssignment.id,
          attemptNumber: 2,
          text: SUBMISSION_TEXTS.lossesFixed!,
          status: SUBMISSION_STATUS.SUBMITTED,
          submittedAt: daysAfter(startDate, firstAssignment.dueOffsetDays),
          dueAt: dueAt(firstAssignment.dueOffsetDays),
        })
      }
      break
    }

    case 'BEHIND': {
      await markLessons(openModules.length)
      if (firstModule.quiz) {
        await recordQuizAttempt({
          enrollmentId,
          quiz: firstModule.quiz,
          attemptNumber: 1,
          shouldPass: true,
          completedAt: daysAfter(startDate, firstModule.openOffsetDays + 3),
        })
      }
      break
    }

    case 'LATE_BUT_DONE': {
      await markLessons(2)
      if (firstAssignment) {
        await recordSubmission({
          enrollmentId,
          assignmentId: firstAssignment.id,
          attemptNumber: 1,
          text: SUBMISSION_TEXTS.unit!,
          status: SUBMISSION_STATUS.APPROVED,
          // Позже дедлайна — работа получит пометку «просрочено»
          submittedAt: daysAfter(startDate, firstAssignment.dueOffsetDays + 3),
          dueAt: dueAt(firstAssignment.dueOffsetDays),
          review: {
            verdict: REVIEW_VERDICT.APPROVED,
            comment: REVIEW_COMMENTS.approvedLate!,
            reviewerId: curatorId,
            at: daysAfter(startDate, firstAssignment.dueOffsetDays + 4),
          },
        })
      }
      break
    }

    case 'FAILING_QUIZ': {
      await markLessons(1)
      if (firstModule.quiz) {
        await recordQuizAttempt({
          enrollmentId,
          quiz: firstModule.quiz,
          attemptNumber: 1,
          shouldPass: false,
          completedAt: daysAfter(startDate, firstModule.openOffsetDays + 2),
        })
        await recordQuizAttempt({
          enrollmentId,
          quiz: firstModule.quiz,
          attemptNumber: 2,
          shouldPass: false,
          completedAt: daysAfter(startDate, firstModule.openOffsetDays + 4),
        })
      }
      break
    }

    case 'JUST_STARTED': {
      const lesson = firstModule.lessons[0]
      if (lesson) {
        await db.lessonProgress.create({
          data: {
            enrollmentId,
            lessonId: lesson.id,
            completedAt: daysAfter(startDate, firstModule.openOffsetDays + 1),
          },
        })
      }
      break
    }

    case 'NOT_ACCEPTED':
    case 'WITHDRAWN':
      // Приглашение не открыто или доступ отозван — прогресса нет по определению
      break
  }
}

async function enroll(params: {
  course: LoadedCourse
  cohortId: string
  startDate: Date
  students: DemoStudent[]
  curatorId: string
  passwordHash: string
}) {
  for (const student of params.students) {
    const hasAccepted = student.scenario !== 'NOT_ACCEPTED'

    const user = await db.user.upsert({
      where: { email: student.email },
      create: {
        email: student.email,
        name: student.name,
        role: ROLE.STUDENT,
        passwordHash: hasAccepted ? params.passwordHash : null,
        consentAcceptedAt: hasAccepted ? new Date() : null,
      },
      update: {},
      select: { id: true },
    })

    const enrollment = await db.enrollment.create({
      data: {
        cohortId: params.cohortId,
        userId: user.id,
        status:
          student.scenario === 'WITHDRAWN'
            ? ENROLLMENT_STATUS.WITHDRAWN
            : ENROLLMENT_STATUS.ACTIVE,
      },
      select: { id: true },
    })

    await playScenario({
      student,
      enrollmentId: enrollment.id,
      course: params.course,
      startDate: params.startDate,
      curatorId: params.curatorId,
    })
  }
}

async function main() {
  console.info('Очищаем базу…')
  await wipe()

  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@msa.local').toLowerCase()
  const adminName = process.env.SEED_ADMIN_NAME ?? 'Минкаил Ахмадов'
  const providedAdminPassword = process.env.SEED_ADMIN_PASSWORD
  const adminPassword = providedAdminPassword || randomBytes(12).toString('base64url')

  console.info('Создаём пользователей…')
  const admin = await db.user.create({
    data: {
      email: adminEmail,
      name: adminName,
      role: ROLE.ADMIN,
      passwordHash: await hashPassword(adminPassword),
      consentAcceptedAt: new Date(),
    },
    select: { id: true, email: true },
  })

  // Один хеш на всех демо-пользователей: у них общий пароль, а считать scrypt
  // тринадцать раз — это тринадцать лишних секунд на каждый запуск сида.
  const demoHash = await hashPassword(DEMO_PASSWORD)

  const curators = []
  for (const curator of DEMO_CURATORS) {
    curators.push(
      await db.user.create({
        data: {
          email: curator.email,
          name: curator.name,
          role: ROLE.CURATOR,
          passwordHash: demoHash,
          consentAcceptedAt: new Date(),
        },
        select: { id: true, email: true, name: true },
      }),
    )
  }
  const [annaCurator, rustamCurator] = curators

  console.info('Создаём курсы…')
  const growth = await createCourse(GROWTH_COURSE)
  const finance = await createCourse(FINANCE_COURSE)

  console.info('Создаём потоки…')

  // Идёт три недели: открыты все четыре модуля, часть дедлайнов позади
  const activeStart = startDateShiftedBy(-21)
  const activeCohort = await db.cohort.create({
    data: {
      courseId: growth.id,
      title: 'Осенний поток',
      startDate: activeStart,
      isActive: true,
      curators: { create: [{ userId: annaCurator!.id }, { userId: admin.id }] },
    },
    select: { id: true },
  })

  // Ещё не стартовал: показывает состояние «всё закрыто по расписанию»
  const upcomingStart = startDateShiftedBy(10)
  const upcomingCohort = await db.cohort.create({
    data: {
      courseId: finance.id,
      title: 'Ноябрьский поток',
      startDate: upcomingStart,
      isActive: true,
      curators: { create: [{ userId: rustamCurator!.id }] },
    },
    select: { id: true },
  })

  console.info('Зачисляем студентов и разыгрываем сценарии…')
  await enroll({
    course: growth,
    cohortId: activeCohort.id,
    startDate: activeStart,
    students: DEMO_STUDENTS,
    curatorId: annaCurator!.id,
    passwordHash: demoHash,
  })

  await enroll({
    course: finance,
    cohortId: upcomingCohort.id,
    startDate: upcomingStart,
    students: FINANCE_STUDENTS,
    curatorId: rustamCurator!.id,
    passwordHash: demoHash,
  })

  const pending = await db.submission.count({
    where: { status: SUBMISSION_STATUS.SUBMITTED },
  })

  console.info(`
База наполнена.

  Администратор   ${admin.email} / ${providedAdminPassword ? '(из SEED_ADMIN_PASSWORD)' : adminPassword}
  Кураторы        ${DEMO_CURATORS.map((c) => c.email).join(', ')}
  Студенты        ${DEMO_STUDENTS.filter((s) => s.scenario !== 'NOT_ACCEPTED').map((s) => s.email).join(', ')}
  Общий пароль    ${DEMO_PASSWORD}

  Курсов          2
  Потоки          «Осенний поток» — идёт 3 недели, «Ноябрьский поток» — стартует через 10 дней
  Студентов       ${DEMO_STUDENTS.length} в активном потоке
  На проверке     ${pending} ${pending === 1 ? 'работа' : 'работы'}
`)
  if (!providedAdminPassword) {
    console.info('  Пароль администратора сгенерирован и показан один раз.')
    console.info('  Задайте SEED_ADMIN_PASSWORD в .env, чтобы выбрать свой.\n')
  }
}

main()
  .catch((error) => {
    console.error('Не удалось наполнить базу:', error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
