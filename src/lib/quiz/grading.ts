import {
  parseQuestionKind,
  QUESTION_KIND,
  type QuestionKind,
} from '@/lib/domain/constants'

/**
 * Оценка теста. Вынесено из серверных экшенов в чистую функцию: правила
 * начисления баллов нужно уметь проверять тестами, а не только через форму.
 */

export type GradedQuestion = {
  questionId: string
  selectedIds: string[]
  isCorrect: boolean
}

/**
 * Вопрос засчитывается только при полном совпадении множества ответов.
 * Частично верный набор в MULTIPLE — неверный ответ: иначе выбор всех вариантов
 * подряд давал бы балл за каждый вопрос с несколькими правильными.
 */
export function isAnswerCorrect(
  kind: QuestionKind,
  selectedIds: readonly string[],
  correctIds: readonly string[],
): boolean {
  const unique = [...new Set(selectedIds)]

  if (kind === QUESTION_KIND.SINGLE || kind === QUESTION_KIND.BOOLEAN) {
    return unique.length === 1 && correctIds.includes(unique[0]!)
  }

  if (unique.length === 0 || unique.length !== correctIds.length) return false
  return unique.every((id) => correctIds.includes(id))
}

export type QuestionForGrading = {
  id: string
  kind: string
  options: ReadonlyArray<{ id: string; isCorrect: boolean }>
}

export type QuizResult = {
  graded: GradedQuestion[]
  correctCount: number
  scorePercent: number
  isPassed: boolean
}

export function gradeQuiz(
  questions: readonly QuestionForGrading[],
  selectionByQuestionId: ReadonlyMap<string, readonly string[]>,
  passingScorePercent: number,
): QuizResult {
  const graded = questions.map((question) => {
    // Отбрасываем id вариантов, не принадлежащих вопросу: они могли прийти
    // из подделанной формы.
    const selectedIds = (selectionByQuestionId.get(question.id) ?? []).filter(
      (id) => question.options.some((option) => option.id === id),
    )
    const correctIds = question.options
      .filter((option) => option.isCorrect)
      .map((option) => option.id)

    return {
      questionId: question.id,
      selectedIds,
      // Тип вопроса проверяется, а не приводится: неизвестное значение здесь
      // означало бы неверно засчитанную попытку
      isCorrect: isAnswerCorrect(
        parseQuestionKind(question.kind),
        selectedIds,
        correctIds,
      ),
    }
  })

  const correctCount = graded.filter((g) => g.isCorrect).length
  const scorePercent =
    questions.length === 0
      ? 0
      : Math.round((correctCount / questions.length) * 100)

  return {
    graded,
    correctCount,
    scorePercent,
    isPassed: questions.length > 0 && scorePercent >= passingScorePercent,
  }
}
