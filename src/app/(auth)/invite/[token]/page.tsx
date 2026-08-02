import type { Metadata } from 'next'
import Link from 'next/link'
import { hashToken, isExpired } from '@/lib/auth/tokens'
import { db } from '@/lib/db'
import { InviteForm } from './invite-form'

export const metadata: Metadata = { title: 'Приглашение' }

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params

  const invite = await db.inviteToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      expiresAt: true,
      usedAt: true,
      user: {
        select: {
          name: true,
          email: true,
          enrollments: {
            take: 1,
            orderBy: { createdAt: 'desc' },
            select: {
              cohort: {
                select: { title: true, course: { select: { title: true } } },
              },
            },
          },
        },
      },
    },
  })

  if (!invite || invite.usedAt || isExpired(invite.expiresAt)) {
    return <InviteExpired />
  }

  const enrollment = invite.user.enrollments[0]

  return (
    <div>
      <p className="eyebrow mb-4">Приглашение</p>
      <h1 className="mb-2 text-[1.75rem] font-semibold leading-tight text-ink">
        {invite.user.name}, добро пожаловать
      </h1>
      <p className="mb-8 text-[0.9375rem] leading-relaxed text-ink-muted">
        {enrollment ? (
          <>
            Вы зачислены на курс «{enrollment.cohort.course.title}», поток «
            {enrollment.cohort.title}». Задайте пароль, чтобы открыть материалы.
          </>
        ) : (
          <>Задайте пароль, чтобы войти в личный кабинет.</>
        )}
      </p>
      <InviteForm token={token} />
    </div>
  )
}

function InviteExpired() {
  return (
    <div>
      <p className="eyebrow mb-4">Приглашение</p>
      <h1 className="mb-2 text-[1.75rem] font-semibold leading-tight text-ink">
        Ссылка недействительна
      </h1>
      <p className="mb-8 text-[0.9375rem] leading-relaxed text-ink-muted">
        Приглашение действует 7 дней и открывается один раз. Если вы уже задали
        пароль — просто войдите. Если нет — попросите куратора выслать
        приглашение заново.
      </p>
      <Link
        href="/login"
        className="inline-flex h-11 items-center justify-center rounded-md bg-burgundy px-5 text-[0.9375rem] font-semibold text-white transition-colors hover:bg-burgundy-deep"
      >
        Перейти ко входу
      </Link>
    </div>
  )
}
