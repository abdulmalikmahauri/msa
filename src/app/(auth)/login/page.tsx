import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/session'
import { ROLE } from '@/lib/domain/constants'
import { LoginForm } from './login-form'

export const metadata: Metadata = { title: 'Вход' }

export default async function LoginPage() {
  const user = await getCurrentUser()
  if (user) {
    redirect(user.role === ROLE.ADMIN ? '/manage/cohorts' : '/learn')
  }

  return (
    <div>
      <p className="eyebrow mb-4">Личный кабинет</p>
      <h1 className="mb-2 text-[1.75rem] font-semibold leading-tight text-ink">
        Вход в обучение
      </h1>
      <p className="mb-8 text-[0.9375rem] leading-relaxed text-ink-muted">
        Доступ выдаёт администратор курса. Если письма с приглашением нет —
        напишите своему куратору.
      </p>
      <LoginForm />
    </div>
  )
}
