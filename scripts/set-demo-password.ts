import { PrismaClient } from '@prisma/client'
import { hashPassword } from '../src/lib/auth/password'

/**
 * Задать пароль пользователю из консоли — для локальной проверки сценариев
 * без прохождения приглашения по почте.
 *
 * Использование: pnpm exec tsx scripts/set-demo-password.ts <email> <пароль>
 */

const db = new PrismaClient()

async function main() {
  const [email, password] = process.argv.slice(2)

  if (!email || !password) {
    console.error('Использование: tsx scripts/set-demo-password.ts <email> <пароль>')
    process.exitCode = 1
    return
  }

  const { count } = await db.user.updateMany({
    where: { email: email.toLowerCase() },
    data: {
      passwordHash: await hashPassword(password),
      consentAcceptedAt: new Date(),
    },
  })

  if (count === 0) {
    console.error(`Пользователь ${email} не найден`)
    process.exitCode = 1
    return
  }

  console.info(`Пароль задан: ${email}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
