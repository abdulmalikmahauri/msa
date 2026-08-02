import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import {
  EMAIL_KIND,
  ENROLLMENT_STATUS,
  SUBMISSION_STATUS,
} from '@/lib/domain/constants'
import { deadlineReminderEmail } from '@/lib/mail/templates'
import { sendMail } from '@/lib/mail/transport'
import { assignmentDueAt, daysBetween, formatDateTime } from '@/lib/schedule/dates'

/**
 * Напоминания о дедлайне за сутки.
 *
 * Отдельного планировщика в MVP нет: роут дёргается внешним cron (в Yandex
 * Cloud — триггер таймера) раз в сутки. Повторную отправку исключает
 * уникальный индекс EmailLog(userId, kind, refId), поэтому лишний вызов
 * безопасен.
 */

export const dynamic = 'force-dynamic'

/**
 * Fail-closed: без CRON_SECRET роут не работает вообще.
 *
 * Раньше он открывался, когда NODE_ENV не равен 'production'. Достаточно было
 * запустить сервер без выставленной переменной окружения — и публичный адрес
 * становился кнопкой массовой рассылки писем всем активным студентам без
 * какой-либо аутентификации.
 */
function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false

  const provided = request.headers.get('authorization')?.replace(/^Bearer /, '')
  if (!provided) return false

  const a = Buffer.from(provided)
  const b = Buffer.from(secret)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return new NextResponse('Нет доступа', { status: 401 })
  }

  const now = new Date()
  let sent = 0
  let skipped = 0

  const cohorts = await db.cohort.findMany({
    where: { isActive: true },
    select: {
      id: true,
      startDate: true,
      course: {
        select: {
          modules: {
            select: {
              assignments: {
                select: { id: true, title: true, dueOffsetDays: true },
              },
            },
          },
        },
      },
      enrollments: {
        where: { status: ENROLLMENT_STATUS.ACTIVE },
        select: {
          id: true,
          user: { select: { id: true, name: true, email: true } },
          submissions: {
            orderBy: { attemptNumber: 'desc' },
            select: { assignmentId: true, status: true },
          },
        },
      },
    },
  })

  for (const cohort of cohorts) {
    const assignments = cohort.course.modules.flatMap((m) => m.assignments)

    // Дедлайн ровно завтра — напоминание уходит один раз за сутки до срока
    const dueTomorrow = assignments
      .map((assignment) => ({
        assignment,
        dueAt: assignmentDueAt(cohort.startDate, assignment.dueOffsetDays),
      }))
      .filter(({ dueAt }) => daysBetween(now, dueAt) === 1)

    if (dueTomorrow.length === 0) continue

    for (const enrollment of cohort.enrollments) {
      const latestStatus = new Map<string, string>()
      for (const submission of enrollment.submissions) {
        if (!latestStatus.has(submission.assignmentId)) {
          latestStatus.set(submission.assignmentId, submission.status)
        }
      }

      for (const { assignment, dueAt } of dueTomorrow) {
        const status = latestStatus.get(assignment.id)
        // Напоминаем только тем, от кого ещё ждут действия
        const needsAction =
          status === undefined || status === SUBMISSION_STATUS.REVISION_REQUESTED
        if (!needsAction) continue

        const logged = await db.emailLog
          .create({
            data: {
              userId: enrollment.user.id,
              kind: EMAIL_KIND.DEADLINE_REMINDER,
              refId: `${cohort.id}:${assignment.id}`,
            },
          })
          .catch(() => null)

        // Запись уже есть — письмо отправлялось раньше
        if (!logged) {
          skipped += 1
          continue
        }

        const delivered = await sendMail(
          deadlineReminderEmail({
            to: enrollment.user.email,
            name: enrollment.user.name,
            assignmentTitle: assignment.title,
            deadlineText: formatDateTime(dueAt),
            assignmentUrl: new URL(
              `/learn/${cohort.id}/assignment/${assignment.id}`,
              process.env.APP_URL ?? 'http://localhost:3000',
            ).toString(),
          }),
        )

        if (delivered) {
          sent += 1
        } else {
          // Письмо не ушло — снимаем отметку, чтобы следующий запуск повторил
          await db.emailLog.delete({ where: { id: logged.id } }).catch(() => undefined)
        }
      }
    }
  }

  return NextResponse.json({ sent, skipped, checkedCohorts: cohorts.length })
}
