import { Logo } from '@/components/brand/logo'

/**
 * Экраны входа. Слева — бордовое поле с логотипом, справа — форма на бумаге.
 * На бордовом фоне здесь нет ничего, что нужно долго читать: это единственное
 * место в продукте, где фирменный цвет работает как заливка, а не как акцент.
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,26rem)_1fr]">
      <aside className="relative flex flex-col justify-between overflow-hidden bg-burgundy px-6 py-8 lg:px-10 lg:py-12">
        {/* Мягкое световое пятно — фактура, а не градиентный шаблон */}
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-gold/10 blur-3xl"
        />
        <Logo className="relative" />

        <div className="relative mt-10 hidden lg:block">
          <p className="eyebrow mb-4 text-white/50 before:bg-gold">
            Платформа обучения
          </p>
          <p className="font-display text-[1.75rem] font-medium leading-[1.3] text-white">
            Программы для собственников и руководителей
          </p>
          <p className="mt-4 max-w-sm text-[0.9375rem] leading-relaxed text-white/60">
            Материалы, задания и обратная связь куратора — в одном месте,
            по расписанию вашего потока.
          </p>
        </div>

        <p className="relative mt-8 hidden text-[0.75rem] text-white/40 lg:block">
          MSA Consulting
        </p>
      </aside>

      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  )
}
