import { describe, expect, test } from 'vitest'
import { gradeQuiz, isAnswerCorrect, type QuestionForGrading } from './grading'

const SINGLE: QuestionForGrading = {
  id: 'q1',
  kind: 'SINGLE',
  options: [
    { id: 'a', isCorrect: true },
    { id: 'b', isCorrect: false },
    { id: 'c', isCorrect: false },
  ],
}

const MULTIPLE: QuestionForGrading = {
  id: 'q2',
  kind: 'MULTIPLE',
  options: [
    { id: 'x', isCorrect: true },
    { id: 'y', isCorrect: true },
    { id: 'z', isCorrect: false },
  ],
}

const BOOLEAN: QuestionForGrading = {
  id: 'q3',
  kind: 'BOOLEAN',
  options: [
    { id: 'yes', isCorrect: false },
    { id: 'no', isCorrect: true },
  ],
}

describe('isAnswerCorrect — один верный ответ', () => {
  test('засчитывает верный вариант', () => {
    expect(isAnswerCorrect('SINGLE', ['a'], ['a'])).toBe(true)
  })

  test('не засчитывает неверный вариант', () => {
    expect(isAnswerCorrect('SINGLE', ['b'], ['a'])).toBe(false)
  })

  test('не засчитывает пустой ответ', () => {
    expect(isAnswerCorrect('SINGLE', [], ['a'])).toBe(false)
  })

  test('не засчитывает выбор двух вариантов', () => {
    expect(isAnswerCorrect('SINGLE', ['a', 'b'], ['a'])).toBe(false)
  })
})

describe('isAnswerCorrect — несколько верных ответов', () => {
  test('засчитывает полное совпадение', () => {
    expect(isAnswerCorrect('MULTIPLE', ['x', 'y'], ['x', 'y'])).toBe(true)
  })

  test('порядок выбора не важен', () => {
    expect(isAnswerCorrect('MULTIPLE', ['y', 'x'], ['x', 'y'])).toBe(true)
  })

  test('не засчитывает частично верный набор', () => {
    expect(isAnswerCorrect('MULTIPLE', ['x'], ['x', 'y'])).toBe(false)
  })

  test('не засчитывает верные плюс лишний', () => {
    expect(isAnswerCorrect('MULTIPLE', ['x', 'y', 'z'], ['x', 'y'])).toBe(false)
  })

  test('выбор всех вариантов подряд не даёт балл', () => {
    expect(isAnswerCorrect('MULTIPLE', ['x', 'y', 'z'], ['x'])).toBe(false)
  })

  test('дубли в ответе не ломают сравнение', () => {
    expect(isAnswerCorrect('MULTIPLE', ['x', 'x', 'y'], ['x', 'y'])).toBe(true)
  })

  test('пустой ответ не засчитывается', () => {
    expect(isAnswerCorrect('MULTIPLE', [], ['x'])).toBe(false)
  })
})

describe('gradeQuiz — неизвестный тип вопроса', () => {
  test('трактуется как «один верный ответ», а не как множественный выбор', () => {
    // Регрессия: раньше kind приводился через `as`, и любое неизвестное
    // значение проваливалось в ветку MULTIPLE, где выбор единственного
    // верного варианта из двух правильных считался бы ошибкой — или наоборот,
    // выбор всех вариантов давал бы зачёт.
    const broken: QuestionForGrading = { ...MULTIPLE, kind: 'ЧТО-ТО_НОВОЕ' }

    const single = gradeQuiz([broken], new Map([['q2', ['x']]]), 100)
    expect(single.isPassed).toBe(true)

    const all = gradeQuiz([broken], new Map([['q2', ['x', 'y', 'z']]]), 1)
    expect(all.isPassed).toBe(false)
  })
})

describe('gradeQuiz', () => {
  test('считает процент и вердикт по проходному баллу', () => {
    const result = gradeQuiz(
      [SINGLE, MULTIPLE, BOOLEAN],
      new Map([
        ['q1', ['a']],
        ['q2', ['x', 'y']],
        ['q3', ['yes']],
      ]),
      60,
    )

    expect(result.correctCount).toBe(2)
    expect(result.scorePercent).toBe(67)
    expect(result.isPassed).toBe(true)
  })

  test('не сдан, если процент ниже проходного', () => {
    const result = gradeQuiz(
      [SINGLE, MULTIPLE, BOOLEAN],
      new Map([['q1', ['a']]]),
      60,
    )

    expect(result.scorePercent).toBe(33)
    expect(result.isPassed).toBe(false)
  })

  test('ровно проходной балл считается сдачей', () => {
    const result = gradeQuiz([SINGLE, BOOLEAN], new Map([['q1', ['a']]]), 50)

    expect(result.scorePercent).toBe(50)
    expect(result.isPassed).toBe(true)
  })

  test('отбрасывает id вариантов из чужого вопроса', () => {
    // Подделанная форма прислала в q1 вариант от q2
    const result = gradeQuiz([SINGLE], new Map([['q1', ['a', 'x']]]), 50)

    expect(result.graded[0]?.selectedIds).toEqual(['a'])
    expect(result.graded[0]?.isCorrect).toBe(true)
  })

  test('несуществующие id не дают балл сами по себе', () => {
    const result = gradeQuiz([SINGLE], new Map([['q1', ['подделка']]]), 50)

    expect(result.graded[0]?.selectedIds).toEqual([])
    expect(result.isPassed).toBe(false)
  })

  test('вопрос без ответа считается неверным, а не пропущенным', () => {
    const result = gradeQuiz([SINGLE, BOOLEAN], new Map(), 1)

    expect(result.correctCount).toBe(0)
    expect(result.scorePercent).toBe(0)
    expect(result.isPassed).toBe(false)
  })

  test('пустой тест не считается сданным', () => {
    const result = gradeQuiz([], new Map(), 0)

    expect(result.isPassed).toBe(false)
    expect(result.scorePercent).toBe(0)
  })
})
