import { PrismaClient } from '@prisma/client'

// В dev-режиме Next.js пересоздаёт модули при hot reload — без кеша на
// globalThis это порождает новый пул соединений на каждую перезагрузку.
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = db
}
