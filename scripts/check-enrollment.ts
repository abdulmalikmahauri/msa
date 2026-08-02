import { PrismaClient } from '@prisma/client'

/** Диагностика зачислений: pnpm exec tsx scripts/check-enrollment.ts <email> */

const db = new PrismaClient()

async function main() {
  const email = process.argv[2]?.toLowerCase()
  if (!email) {
    console.error('Использование: tsx scripts/check-enrollment.ts <email>')
    process.exitCode = 1
    return
  }

  const enrollments = await db.enrollment.findMany({
    where: { user: { email } },
    select: {
      status: true,
      cohort: { select: { id: true, title: true, isActive: true } },
    },
  })

  console.info(JSON.stringify(enrollments, null, 2))
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
