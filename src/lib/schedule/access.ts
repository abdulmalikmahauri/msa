// Правила допуска студента к модулям потока.
//
// Единственное место, где принимается решение «открыт модуль или нет».
// Функции чистые: на вход — снимок состояния, на выход — решение. Это позволяет
// покрыть их тестами и переиспользовать и на сервере, и при рендере.

import { moduleOpensAt } from './dates'

export const ACCESS_REASON = {
  OPEN: 'OPEN',
  NOT_YET_BY_DATE: 'NOT_YET_BY_DATE',
  PREVIOUS_NOT_COMPLETED: 'PREVIOUS_NOT_COMPLETED',
} as const

export type AccessReason = (typeof ACCESS_REASON)[keyof typeof ACCESS_REASON]

export type ModuleScheduleInput = {
  id: string
  order: number
  openOffsetDays: number
}

/** Снимок выполнения требований модуля конкретным студентом. */
export type ModuleCompletion = {
  /** У модуля есть тест */
  hasQuiz: boolean
  /** Тест сдан на проходной балл хотя бы в одной попытке */
  isQuizPassed: boolean
  /** Всего заданий в модуле */
  assignmentCount: number
  /** Заданий с вердиктом APPROVED */
  approvedAssignmentCount: number
}

export type ModuleAccess = {
  moduleId: string
  isOpen: boolean
  reason: AccessReason
  opensAt: Date
}

const EMPTY_COMPLETION: ModuleCompletion = {
  hasQuiz: false,
  isQuizPassed: false,
  assignmentCount: 0,
  approvedAssignmentCount: 0,
}

/** Модуль считается зачтённым, когда сдан его тест и приняты все задания. */
export function isModuleCompleted(completion: ModuleCompletion): boolean {
  const quizDone = !completion.hasQuiz || completion.isQuizPassed
  const assignmentsDone =
    completion.approvedAssignmentCount >= completion.assignmentCount
  return quizDone && assignmentsDone
}

/**
 * Вычисляет доступ ко всем модулям курса разом.
 *
 * Свободный режим (`sequentialAccess = false`, режим MVP): модуль открыт, как
 * только наступила его дата. Последовательный режим дополнительно требует, чтобы
 * все предыдущие модули были зачтены.
 */
export function computeModuleAccess(params: {
  cohortStart: Date
  sequentialAccess: boolean
  now: Date
  modules: ModuleScheduleInput[]
  completionByModuleId: ReadonlyMap<string, ModuleCompletion>
}): ModuleAccess[] {
  const { cohortStart, sequentialAccess, now, modules, completionByModuleId } =
    params

  const ordered = [...modules].sort((a, b) => a.order - b.order)
  const result: ModuleAccess[] = []
  let allPreviousCompleted = true

  for (const module of ordered) {
    const opensAt = moduleOpensAt(cohortStart, module.openOffsetDays)
    const isOpenByDate = now.getTime() >= opensAt.getTime()

    let isOpen: boolean
    let reason: AccessReason

    if (!isOpenByDate) {
      isOpen = false
      reason = ACCESS_REASON.NOT_YET_BY_DATE
    } else if (sequentialAccess && !allPreviousCompleted) {
      isOpen = false
      reason = ACCESS_REASON.PREVIOUS_NOT_COMPLETED
    } else {
      isOpen = true
      reason = ACCESS_REASON.OPEN
    }

    result.push({ moduleId: module.id, isOpen, reason, opensAt })

    const completion = completionByModuleId.get(module.id) ?? EMPTY_COMPLETION
    if (!isModuleCompleted(completion)) {
      allPreviousCompleted = false
    }
  }

  return result
}

export function accessReasonLabel(access: ModuleAccess): string {
  switch (access.reason) {
    case ACCESS_REASON.OPEN:
      return 'Доступен'
    case ACCESS_REASON.NOT_YET_BY_DATE:
      return 'Откроется по расписанию'
    case ACCESS_REASON.PREVIOUS_NOT_COMPLETED:
      return 'Нужно завершить предыдущий модуль'
  }
}
