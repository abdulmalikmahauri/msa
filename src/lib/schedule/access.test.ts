import { describe, expect, test } from 'vitest'
import {
  ACCESS_REASON,
  computeModuleAccess,
  isModuleCompleted,
  type ModuleCompletion,
} from './access'
import {
  assignmentDueAt,
  daysBetween,
  formatDeadlineDistance,
  moduleOpensAt,
  toDateInputValue,
} from './dates'

// Поток стартует 1 сентября 2026, 00:00 по Москве
const COHORT_START = new Date('2026-09-01T00:00:00+03:00')

const MODULES = [
  { id: 'm1', order: 1, openOffsetDays: 0 },
  { id: 'm2', order: 2, openOffsetDays: 7 },
  { id: 'm3', order: 3, openOffsetDays: 14 },
]

function completion(overrides: Partial<ModuleCompletion> = {}): ModuleCompletion {
  return {
    hasQuiz: false,
    isQuizPassed: false,
    assignmentCount: 0,
    approvedAssignmentCount: 0,
    ...overrides,
  }
}

describe('moduleOpensAt', () => {
  test('открывает первый модуль в день старта потока', () => {
    const opensAt = moduleOpensAt(COHORT_START, 0)

    expect(opensAt.toISOString()).toBe('2026-08-31T21:00:00.000Z')
  })

  test('сдвигает открытие на указанное число дней', () => {
    const opensAt = moduleOpensAt(COHORT_START, 7)

    expect(opensAt.toISOString()).toBe('2026-09-07T21:00:00.000Z')
  })

  test('игнорирует время суток в дате старта потока', () => {
    const messyStart = new Date('2026-09-01T17:43:11+03:00')

    expect(moduleOpensAt(messyStart, 0).toISOString()).toBe(
      moduleOpensAt(COHORT_START, 0).toISOString(),
    )
  })
})

describe('assignmentDueAt', () => {
  test('дедлайн приходится на конец суток по московскому времени', () => {
    const dueAt = assignmentDueAt(COHORT_START, 7)

    // 8 сентября 23:59:59.999 MSK === 20:59:59.999 UTC
    expect(dueAt.toISOString()).toBe('2026-09-08T20:59:59.999Z')
  })

  test('работа, отправленная в 23:00 по Москве, не считается просроченной', () => {
    const dueAt = assignmentDueAt(COHORT_START, 7)
    const submittedAt = new Date('2026-09-08T23:00:00+03:00')

    expect(submittedAt.getTime() > dueAt.getTime()).toBe(false)
  })

  test('работа, отправленная в 00:30 следующих суток, просрочена', () => {
    const dueAt = assignmentDueAt(COHORT_START, 7)
    const submittedAt = new Date('2026-09-09T00:30:00+03:00')

    expect(submittedAt.getTime() > dueAt.getTime()).toBe(true)
  })
})

describe('isModuleCompleted', () => {
  test('модуль без теста и заданий зачтён сразу', () => {
    expect(isModuleCompleted(completion())).toBe(true)
  })

  test('несданный тест блокирует зачёт', () => {
    expect(
      isModuleCompleted(completion({ hasQuiz: true, isQuizPassed: false })),
    ).toBe(false)
  })

  test('непринятое задание блокирует зачёт', () => {
    expect(
      isModuleCompleted(
        completion({ assignmentCount: 2, approvedAssignmentCount: 1 }),
      ),
    ).toBe(false)
  })

  test('сданный тест и все принятые задания дают зачёт', () => {
    expect(
      isModuleCompleted(
        completion({
          hasQuiz: true,
          isQuizPassed: true,
          assignmentCount: 2,
          approvedAssignmentCount: 2,
        }),
      ),
    ).toBe(true)
  })
})

describe('computeModuleAccess — свободный режим', () => {
  test('открывает только модули, чья дата уже наступила', () => {
    const access = computeModuleAccess({
      cohortStart: COHORT_START,
      sequentialAccess: false,
      now: new Date('2026-09-08T12:00:00+03:00'),
      modules: MODULES,
      completionByModuleId: new Map(),
    })

    expect(access.map((a) => a.isOpen)).toEqual([true, true, false])
    expect(access[2]?.reason).toBe(ACCESS_REASON.NOT_YET_BY_DATE)
  })

  test('не блокирует второй модуль при несданном первом', () => {
    const access = computeModuleAccess({
      cohortStart: COHORT_START,
      sequentialAccess: false,
      now: new Date('2026-09-10T12:00:00+03:00'),
      modules: MODULES,
      completionByModuleId: new Map([
        ['m1', completion({ hasQuiz: true, isQuizPassed: false })],
      ]),
    })

    expect(access[1]?.isOpen).toBe(true)
    expect(access[1]?.reason).toBe(ACCESS_REASON.OPEN)
  })

  test('до старта потока закрыто всё', () => {
    const access = computeModuleAccess({
      cohortStart: COHORT_START,
      sequentialAccess: false,
      now: new Date('2026-08-25T12:00:00+03:00'),
      modules: MODULES,
      completionByModuleId: new Map(),
    })

    expect(access.every((a) => !a.isOpen)).toBe(true)
  })
})

describe('computeModuleAccess — последовательный режим', () => {
  test('блокирует второй модуль, пока первый не зачтён', () => {
    const access = computeModuleAccess({
      cohortStart: COHORT_START,
      sequentialAccess: true,
      now: new Date('2026-09-10T12:00:00+03:00'),
      modules: MODULES,
      completionByModuleId: new Map([
        ['m1', completion({ hasQuiz: true, isQuizPassed: false })],
      ]),
    })

    expect(access[1]?.isOpen).toBe(false)
    expect(access[1]?.reason).toBe(ACCESS_REASON.PREVIOUS_NOT_COMPLETED)
  })

  test('открывает второй модуль после зачёта первого', () => {
    const access = computeModuleAccess({
      cohortStart: COHORT_START,
      sequentialAccess: true,
      now: new Date('2026-09-10T12:00:00+03:00'),
      modules: MODULES,
      completionByModuleId: new Map([
        ['m1', completion({ hasQuiz: true, isQuizPassed: true })],
      ]),
    })

    expect(access[1]?.isOpen).toBe(true)
  })

  test('пропуск модуля в середине блокирует все последующие', () => {
    const access = computeModuleAccess({
      cohortStart: COHORT_START,
      sequentialAccess: true,
      now: new Date('2026-09-20T12:00:00+03:00'),
      modules: MODULES,
      completionByModuleId: new Map([
        ['m1', completion({ hasQuiz: true, isQuizPassed: true })],
        ['m2', completion({ assignmentCount: 1, approvedAssignmentCount: 0 })],
      ]),
    })

    expect(access.map((a) => a.isOpen)).toEqual([true, true, false])
    expect(access[2]?.reason).toBe(ACCESS_REASON.PREVIOUS_NOT_COMPLETED)
  })

  test('дата важнее зачёта: незаступивший модуль закрыт даже при полном зачёте', () => {
    const access = computeModuleAccess({
      cohortStart: COHORT_START,
      sequentialAccess: true,
      now: new Date('2026-09-02T12:00:00+03:00'),
      modules: MODULES,
      completionByModuleId: new Map([['m1', completion()]]),
    })

    expect(access[1]?.reason).toBe(ACCESS_REASON.NOT_YET_BY_DATE)
  })
})

describe('computeModuleAccess — порядок', () => {
  test('сортирует модули по order независимо от порядка на входе', () => {
    const access = computeModuleAccess({
      cohortStart: COHORT_START,
      sequentialAccess: true,
      now: new Date('2026-09-20T12:00:00+03:00'),
      modules: [MODULES[2]!, MODULES[0]!, MODULES[1]!],
      completionByModuleId: new Map(),
    })

    expect(access.map((a) => a.moduleId)).toEqual(['m1', 'm2', 'm3'])
  })
})

describe('formatDeadlineDistance', () => {
  const now = new Date('2026-09-01T12:00:00+03:00')

  test.each([
    ['2026-09-01T23:00:00+03:00', 'сегодня'],
    ['2026-09-02T23:00:00+03:00', 'завтра'],
    ['2026-09-04T23:00:00+03:00', 'через 3 дня'],
    ['2026-09-06T23:00:00+03:00', 'через 5 дней'],
    ['2026-09-22T23:00:00+03:00', 'через 21 день'],
    ['2026-09-12T23:00:00+03:00', 'через 11 дней'],
    ['2026-08-30T23:00:00+03:00', 'просрочено на 2 дня'],
  ])('%s -> %s', (deadline, expected) => {
    expect(formatDeadlineDistance(new Date(deadline), now)).toBe(expected)
  })
})

describe('daysBetween', () => {
  test('считает календарные сутки, а не полные 24 часа', () => {
    const from = new Date('2026-09-01T23:30:00+03:00')
    const to = new Date('2026-09-02T00:30:00+03:00')

    expect(daysBetween(from, to)).toBe(1)
  })
})

describe('toDateInputValue', () => {
  test('возвращает московскую дату, а не UTC', () => {
    // Регрессия: toISOString() давал 31 августа для потока, стартующего
    // 1 сентября, и сохранение формы сдвигало расписание на день назад
    expect(toDateInputValue(COHORT_START)).toBe('2026-09-01')
  })

  test('дата стабильна при любом времени суток', () => {
    expect(toDateInputValue(new Date('2026-09-01T00:00:00+03:00'))).toBe('2026-09-01')
    expect(toDateInputValue(new Date('2026-09-01T23:59:00+03:00'))).toBe('2026-09-01')
  })

  test('согласована с moduleOpensAt: то, что видит админ, и есть день открытия', () => {
    const opensAt = moduleOpensAt(COHORT_START, 0)

    expect(toDateInputValue(opensAt)).toBe(toDateInputValue(COHORT_START))
  })
})
