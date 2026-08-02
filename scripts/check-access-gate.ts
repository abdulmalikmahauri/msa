import { PrismaClient } from '@prisma/client'
import { openModuleGate } from '../src/lib/learn/access-gate'

/**
 * Проверка шлюза доступа на реальных данных.
 *
 * Через него проходят все Server Actions студента, поэтому именно он решает,
 * можно ли сдать работу или пройти тест. Скрипт прогоняет по нему граничные
 * случаи: отчисление, закрытый по расписанию модуль, модуль чужого курса.
 *
 * Запуск: pnpm exec tsx scripts/check-access-gate.ts <email>
 */

const db = new PrismaClient()

const ok = (value: boolean) => (value ? 'ПРОЙДЕНО' : 'ПРОВАЛ')

async function main() {
  const email = (process.argv[2] ?? 'igor@example.ru').toLowerCase()

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, name: true },
  })
  if (!user) throw new Error(`Пользователь ${email} не найден`)

  const enrollment = await db.enrollment.findFirst({
    where: { userId: user.id },
    select: {
      status: true,
      cohortId: true,
      cohort: {
        select: {
          startDate: true,
          course: {
            select: {
              modules: {
                orderBy: { order: 'asc' },
                select: { id: true, title: true, openOffsetDays: true },
              },
            },
          },
        },
      },
    },
  })
  if (!enrollment) throw new Error('Зачислений нет')

  const modules = enrollment.cohort.course.modules
  const openModule = modules[0]!
  const futureModule = modules[modules.length - 1]!

  console.info(`Студент: ${user.name} (${email})`)
  console.info(`Статус зачисления: ${enrollment.status}\n`)

  const gateOpen = await openModuleGate({
    userId: user.id,
    cohortId: enrollment.cohortId,
    moduleId: openModule.id,
  })

  const gateFuture = await openModuleGate({
    userId: user.id,
    cohortId: enrollment.cohortId,
    moduleId: futureModule.id,
  })

  const gateForeign = await openModuleGate({
    userId: user.id,
    cohortId: enrollment.cohortId,
    moduleId: 'несуществующий-модуль',
  })

  const isWithdrawn = enrollment.status !== 'ACTIVE'

  console.info(
    `[${ok(isWithdrawn ? gateOpen === null : gateOpen !== null)}] Модуль «${openModule.title}» (открыт по дате): доступ ${gateOpen ? 'есть' : 'закрыт'}`,
  )
  console.info(
    `[${ok(gateFuture === null)}] Модуль «${futureModule.title}» (день ${futureModule.openOffsetDays}, ещё не наступил): доступ ${gateFuture ? 'есть' : 'закрыт'}`,
  )
  console.info(
    `[${ok(gateForeign === null)}] Несуществующий модуль: доступ ${gateForeign ? 'есть' : 'закрыт'}`,
  )
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
