import { describe, expect, test } from 'vitest'
import { SUBMISSION_STATUS } from './constants'
import { latestByAssignment, latestStatusByAssignment } from './submissions'

const submission = (
  assignmentId: string,
  attemptNumber: number,
  status: string,
) => ({ assignmentId, attemptNumber, status })

describe('latestByAssignment', () => {
  test('берёт версию с наибольшим номером попытки', () => {
    const latest = latestByAssignment([
      submission('a', 1, SUBMISSION_STATUS.REVISION_REQUESTED),
      submission('a', 3, SUBMISSION_STATUS.APPROVED),
      submission('a', 2, SUBMISSION_STATUS.SUBMITTED),
    ])

    expect(latest.get('a')?.attemptNumber).toBe(3)
  })

  test('не зависит от порядка на входе', () => {
    const ascending = latestByAssignment([
      submission('a', 1, SUBMISSION_STATUS.REVISION_REQUESTED),
      submission('a', 2, SUBMISSION_STATUS.APPROVED),
    ])
    const descending = latestByAssignment([
      submission('a', 2, SUBMISSION_STATUS.APPROVED),
      submission('a', 1, SUBMISSION_STATUS.REVISION_REQUESTED),
    ])

    expect(ascending.get('a')?.attemptNumber).toBe(2)
    expect(descending.get('a')?.attemptNumber).toBe(2)
  })

  test('разделяет работы по разным заданиям', () => {
    const latest = latestByAssignment([
      submission('a', 2, SUBMISSION_STATUS.APPROVED),
      submission('b', 1, SUBMISSION_STATUS.SUBMITTED),
    ])

    expect(latest.size).toBe(2)
    expect(latest.get('b')?.status).toBe(SUBMISSION_STATUS.SUBMITTED)
  })

  test('пустой список даёт пустую карту', () => {
    expect(latestByAssignment([]).size).toBe(0)
  })
})

describe('latestStatusByAssignment', () => {
  test('возвращает статус последней версии', () => {
    const statuses = latestStatusByAssignment([
      submission('a', 1, SUBMISSION_STATUS.SUBMITTED),
      submission('a', 2, SUBMISSION_STATUS.APPROVED),
    ])

    expect(statuses.get('a')).toBe(SUBMISSION_STATUS.APPROVED)
  })

  test('неизвестный статус не считается зачётом', () => {
    const statuses = latestStatusByAssignment([submission('a', 1, 'МУСОР')])

    expect(statuses.get('a')).not.toBe(SUBMISSION_STATUS.APPROVED)
    expect(statuses.get('a')).toBe(SUBMISSION_STATUS.SUBMITTED)
  })
})
