import { cn } from '@/lib/cn'

/**
 * Логотип MSA Consulting — типографическая сборка по брендбуку: плотный
 * гротеск, золотая черта, разряженное «CONSULTING».
 *
 * Фирменный знак с галстуком в букве M — векторный файл. Когда он появится в
 * brand_assets/, достаточно подменить содержимое этого компонента на <Image>:
 * все размеры и отступы вокруг логотипа заданы здесь и наружу не протекают.
 */
export function Logo({
  className,
  tone = 'light',
}: {
  className?: string
  /** light — на бордовом фоне, dark — на бумаге */
  tone?: 'light' | 'dark'
}) {
  const wordmark = tone === 'light' ? 'text-white' : 'text-burgundy'
  const caption = tone === 'light' ? 'text-gold' : 'text-gold-deep'
  const rule = tone === 'light' ? 'bg-gold' : 'bg-gold-deep'

  return (
    // w-fit обязателен: во flex-колонке родителя знак иначе растягивается на
    // всю ширину, и золотая черта уезжает через весь блок
    <span className={cn('inline-flex w-fit select-none flex-col', className)}>
      <span
        className={cn(
          'font-sans text-[1.375rem] font-extrabold leading-none tracking-[-0.01em]',
          wordmark,
        )}
      >
        MSA
      </span>
      <span className={cn('my-1 h-px w-full', rule)} />
      <span
        className={cn(
          'font-sans text-[0.5rem] font-semibold leading-none tracking-[0.34em]',
          caption,
        )}
      >
        CONSULTING
      </span>
    </span>
  )
}
