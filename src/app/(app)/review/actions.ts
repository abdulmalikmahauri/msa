'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireStaff, canManageCohort } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import {
  EMAIL_KIND,
  REVIEW_VERDICT,
  SUBMISSION_STATUS,
} from '@/lib/domain/constants'
import { reviewDoneEmail } from '@/lib/mail/templates'
import { sendMail } from '@/lib/mail/transport'

export type ReviewActionState = { error?: string }

/**
 * Проверка работы куратором. Вердикт пишется в SubmissionReview и дублируется
 * в Submission.status: статус нужен для очереди и списков, а review хранит
 * авторство и комментарий по конкретной версии.
 */
export async function reviewSubmissionAction(
  _prev: ReviewActionState,
  formData: FormData,
): Promise<ReviewActionState> {
  const submissionId = String(formData.get('submissionId') ?? '')
  const verdict = String(formData.get('verdict') ?? '')
  const comment = String(formData.get('comment') ?? '').trim()

  if (
    verdict !== REVIEW_VERDICT.APPROVED &&
    verdict !== REVIEW_VERDICT.REVISION_REQUESTED
  ) {
    return { error: 'Выберите решение по работе' }
  }

  // Возврат на доработку без объяснения бесполезен студенту: он не поймёт,
  // что именно исправлять, и вернётся с тем же.
  if (verdict === REVIEW_VERDICT.REVISION_REQUESTED && comment.length < 10) {
    return { error: 'Опишите, что нужно доработать — хотя бы пару предложений' }
  }

  const user = await requireStaff()

  const submission = await db.submission.findUnique({
    where: { id: submissionId },
    select: {
      id: true,
      status: true,
      review: { select: { id: true } },
      assignment: { select: { id: true, title: true } },
      enrollment: {
        select: {
          cohortId: true,
          user: { select: { id: true, name: true, email: true } },
        },
      },
    },
  })
  if (!submission) return { error: 'Работа не найдена' }

  if (!(await canManageCohort(user, submission.enrollment.cohortId))) {
    return { error: 'Нет доступа к этому потоку' }
  }

  // Работа уже проверена — второй вердикт по той же версии не пишем: студент
  // мог получить письмо и уже отправить доработку.
  if (submission.review || submission.status !== SUBMISSION_STATUS.SUBMITTED) {
    return { error: 'Эта версия работы уже проверена' }
  }

  await db.$transaction([
    db.submissionReview.create({
      data: {
        submissionId: submission.id,
        reviewerId: user.id,
        verdict,
        comment,
      },
    }),
    db.submission.update({
      where: { id: submission.id },
      data: { status: verdict },
    }),
  ])

  const isApproved = verdict === REVIEW_VERDICT.APPROVED
  const student = submission.enrollment.user

  // Письмо — побочный эффект: его сбой не должен откатывать проверку.
  const sent = await sendMail(
    reviewDoneEmail({
      to: student.email,
      name: student.name,
      assignmentTitle: submission.assignment.title,
      isApproved,
      comment,
      submissionUrl: new URL(
        `/learn/${submission.enrollment.cohortId}/assignment/${submission.assignment.id}`,
        process.env.APP_URL ?? 'http://localhost:3000',
      ).toString(),
    }),
  )

  if (sent) {
    await db.emailLog
      .create({
        data: {
          userId: student.id,
          kind: EMAIL_KIND.REVIEW_DONE,
          refId: submission.id,
        },
      })
      .catch(() => undefined)
  }

  revalidatePath('/review')
  revalidatePath(`/manage/cohorts/${submission.enrollment.cohortId}`)
  redirect('/review')
}
