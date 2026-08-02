import { AppHeader } from '@/components/layout/app-header'
import { requireUser } from '@/lib/auth/guards'

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireUser()

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader user={user} />
      <main className="flex-1">{children}</main>
      <footer className="border-t border-line px-4 py-6 text-center text-[0.75rem] text-ink-faint sm:px-6">
        MSA Consulting · платформа обучения
      </footer>
    </div>
  )
}
