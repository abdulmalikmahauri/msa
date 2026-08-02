import type { Metadata } from 'next'
import { ForgotForm } from './forgot-form'

export const metadata: Metadata = { title: 'Восстановление пароля' }

export default function ForgotPage() {
  return (
    <div>
      <p className="eyebrow mb-4">Доступ</p>
      <h1 className="mb-2 text-[1.75rem] font-semibold leading-tight text-ink">
        Восстановление пароля
      </h1>
      <p className="mb-8 text-[0.9375rem] leading-relaxed text-ink-muted">
        Укажите email, которым вы входите. Пришлём ссылку для смены пароля —
        она действует час.
      </p>
      <ForgotForm />
    </div>
  )
}
