import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/session'
import { ROLE } from '@/lib/domain/constants'

/** Корень только распределяет по ролям — публичной витрины в MVP нет. */
export default async function RootPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  redirect(user.role === ROLE.ADMIN ? '/manage/cohorts' : '/learn')
}
