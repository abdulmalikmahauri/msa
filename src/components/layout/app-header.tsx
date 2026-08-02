import Link from 'next/link'
import { Logo } from '@/components/brand/logo'
import { logoutAction } from '@/app/(auth)/actions'
import { ROLE, ROLE_LABEL, type Role } from '@/lib/domain/constants'

type NavItem = { href: string; label: string }

const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  STUDENT: [{ href: '/learn', label: 'Обучение' }],
  CURATOR: [
    { href: '/learn', label: 'Обучение' },
    { href: '/review', label: 'Проверка' },
    { href: '/manage/cohorts', label: 'Потоки' },
  ],
  ADMIN: [
    { href: '/review', label: 'Проверка' },
    { href: '/manage/cohorts', label: 'Потоки' },
    { href: '/manage/courses', label: 'Курсы' },
    { href: '/manage/people', label: 'Люди' },
  ],
}

/**
 * Единственный элемент навигационного хрома. Левого сайдбара нет намеренно:
 * студент здесь читает и сдаёт работы, разделов мало, а одна колонка
 * документной ширины одинаково работает и на телефоне, и на десктопе.
 */
export function AppHeader({
  user,
}: {
  user: { name: string; role: Role }
}) {
  const nav = NAV_BY_ROLE[user.role]
  const home = user.role === ROLE.ADMIN ? '/manage/cohorts' : '/learn'

  return (
    <header className="sticky top-0 z-40 border-b border-burgundy-deep/40 bg-burgundy">
      {/* Ширина совпадает с дефолтным Container: иначе логотип и заголовок
          страницы стоят на разных вертикалях и сетка «плывёт» */}
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-6 px-4 sm:px-6">
        <Link
          href={home}
          className="shrink-0 rounded-sm transition-opacity hover:opacity-85"
          aria-label="MSA Consulting, на главную"
        >
          <Logo />
        </Link>

        <nav
          aria-label="Основная навигация"
          className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
        >
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="whitespace-nowrap rounded-md px-3 py-2 text-[0.875rem] font-semibold text-white/75 transition-colors hover:bg-white/10 hover:text-white"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-[0.8125rem] font-semibold leading-tight text-white">
              {user.name}
            </p>
            <p className="text-[0.6875rem] leading-tight text-gold">
              {ROLE_LABEL[user.role]}
            </p>
          </div>
          <form action={logoutAction}>
            <button
              type="submit"
              className="rounded-md border border-white/20 px-3 py-1.5 text-[0.8125rem] font-semibold text-white/80 transition-colors hover:border-gold hover:text-gold"
            >
              Выйти
            </button>
          </form>
        </div>
      </div>
    </header>
  )
}

const WIDTHS = {
  reading: 'max-w-3xl',
  default: 'max-w-5xl',
  wide: 'max-w-6xl',
} as const

/**
 * Ширина колонки задаётся страницей, а не layout: урок читается в документной
 * ширине, таблица прогресса потока — в широкой.
 */
export function Container({
  width = 'default',
  children,
}: {
  width?: keyof typeof WIDTHS
  children: React.ReactNode
}) {
  return (
    <div
      className={`mx-auto w-full px-4 py-[var(--spacing-block)] sm:px-6 ${WIDTHS[width]}`}
    >
      {children}
    </div>
  )
}
