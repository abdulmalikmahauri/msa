import { PrismaClient } from '@prisma/client'
import { ENROLLMENT_STATUS } from '../src/lib/domain/constants'

/**
 * Сменить статус зачисления из консоли — для проверки сценариев доступа.
 *
 * Запуск: pnpm exec tsx scripts/set-enrollment-status.ts <email> <STATUS>
 */

const db = new PrismaClient()

async function main() {
  const [email, status] = process.argv.slice(2)
  const allowed: string[] = Object.values(ENROLLMENT_STATUS)

  if (!email || !status || !allowed.includes(status)) {
    console.error(
      `Использование: tsx scripts/set-enrollment-status.ts <email> <${allowed.join('|')}>`,
    )
    process.exitCode = 1
    return
  }

  const { count } = await db.enrollment.updateMany({
    where: { user: { email: email.toLowerCase() } },
    data: { status },
  })

  console.info(`Обновлено зачислений: ${count} -> ${status}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
