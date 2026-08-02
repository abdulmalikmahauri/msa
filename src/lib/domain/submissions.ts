import { parseSubmissionStatus, type SubmissionStatus } from './constants'

/**
 * Статус задания определяет его последняя версия, а не любая из отправленных.
 *
 * Правило доменное и использовалось в двух местах независимо (учебный план
 * студента и отчёт по потоку) — при изменении легко было поправить только одно.
 */

export type SubmissionLike = {
  assignmentId: string
  attemptNumber: number
  status: string
}

/**
 * Ожидает список, уже отсортированный по attemptNumber по убыванию, но не
 * полагается на это: сравнение по номеру попытки идёт явно, чтобы порядок
 * выборки в вызывающем коде не мог тихо сломать результат.
 */
export function latestByAssignment<T extends SubmissionLike>(
  submissions: readonly T[],
): Map<string, T> {
  const latest = new Map<string, T>()

  for (const submission of submissions) {
    const current = latest.get(submission.assignmentId)
    if (!current || submission.attemptNumber > current.attemptNumber) {
      latest.set(submission.assignmentId, submission)
    }
  }

  return latest
}

export function latestStatusByAssignment(
  submissions: readonly SubmissionLike[],
): Map<string, SubmissionStatus> {
  return new Map(
    [...latestByAssignment(submissions)].map(([assignmentId, submission]) => [
      assignmentId,
      parseSubmissionStatus(submission.status),
    ]),
  )
}
