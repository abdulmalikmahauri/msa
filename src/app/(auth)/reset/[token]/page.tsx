import type { Metadata } from 'next'
import Link from 'next/link'
import { hashToken, isExpired } from '@/lib/auth/tokens'
import { db } from '@/lib/db'
import { ResetForm } from './reset-form'

export const metadata: Metadata = { title: 'Новый пароль' }

export default async function ResetPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params

  const record = await db.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { expiresAt: true, usedAt: true },
  })

  if (!record || record.usedAt || isExpired(record.expiresAt)) {
    return (
      <div>
        <p className="eyebrow mb-4">Доступ</p>
        <h1 className="mb-2 text-[1.75rem] font-semibold leading-tight text-ink">
          Ссылка устарела
        </h1>
        <p className="mb-8 text-[0.9375rem] leading-relaxed text-ink-muted">
          Ссылка для смены пароля действует час и срабатывает один раз.
          Запросите новую.
        </p>
        <Link
          href="/forgot"
          className="inline-flex h-11 items-center justify-center rounded-md bg-burgundy px-5 text-[0.9375rem] font-semibold text-white transition-colors hover:bg-burgundy-deep"
        >
          Запросить новую ссылку
        </Link>
      </div>
    )
  }

  return (
    <div>
      <p className="eyebrow mb-4">Доступ</p>
      <h1 className="mb-2 text-[1.75rem] font-semibold leading-tight text-ink">
        Новый пароль
      </h1>
      <p className="mb-8 text-[0.9375rem] leading-relaxed text-ink-muted">
        После смены пароля все активные сессии завершатся — на других
        устройствах нужно будет войти заново.
      </p>
      <ResetForm token={token} />
    </div>
  )
}
