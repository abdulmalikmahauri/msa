import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Container } from '@/components/layout/app-header'
import { Badge } from '@/components/ui/badge'
import { DataPair, Panel } from '@/components/ui/surface'
import { requireUser } from '@/lib/auth/guards'
import { db } from '@/lib/db'
import { getCoursePlan } from '@/lib/learn/queries'
import { formatDateTime } from '@/lib/schedule/dates'
import { QuizForm } from './quiz-form'

export const metadata: Metadata = { title: 'Тест' }

export default async function QuizPage({
  params,
}: {
  params: Promise<{ cohortId: string; quizId: string }>
}) {
  const { cohortId, quizId } = await params
  const user = await requireUser()

  const plan = await getCoursePlan(user.id, cohortId)
  if (!plan) notFound()

  const module = plan.modules.find(
    (m) => m.access.isOpen && m.quiz?.id === quizId,
  )
  if (!module?.quiz) notFound()

  const quizView = module.quiz
  const attemptsLeft = quizView.maxAttempts - quizView.attemptsUsed
  const canAttempt = !quizView.isPassed && attemptsLeft > 0

  // Правильные варианты не попадают в разметку: с сервера уходит только текст
  // вопросов и вариантов, оценка считается при отправке.
  const [quiz, attempts] = await Promise.all([
    db.quiz.findUnique({
      where: { id: quizId },
      select: {
        title: true,
        questions: {
          orderBy: { order: 'asc' },
          select: {
            id: true,
            text: true,
            kind: true,
            options: {
              orderBy: { order: 'asc' },
              select: { id: true, text: true },
            },
          },
        },
      },
    }),
    db.quizAttempt.findMany({
      where: { quizId, enrollmentId: plan.enrollmentId, completedAt: { not: null } },
      orderBy: { attemptNumber: 'desc' },
      select: {
        id: true,
        attemptNumber: true,
        scorePercent: true,
        isPassed: true,
        completedAt: true,
      },
    }),
  ])
  if (!quiz) notFound()

  return (
    <Container width="reading">
      <nav className="mb-6">
        <Link
          href={`/learn/${cohortId}`}
          className="text-[0.8125rem] font-semibold text-ink-muted underline decoration-gold underline-offset-4 transition-colors hover:text-burgundy"
        >
          ← {plan.courseTitle}
        </Link>
      </nav>

      <header className="mb-[var(--spacing-block)]">
        <p className="eyebrow mb-3">
          Модуль {String(module.index).padStart(2, '0')} · Тест
        </p>
        <h1 className="text-[clamp(1.6rem,1.3rem+1.2vw,2.25rem)] font-semibold leading-[1.2] text-ink">
          {quiz.title}
        </h1>
      </header>

      <Panel className="mb-[var(--spacing-block)] px-5 py-4 sm:px-6">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <DataPair label="Вопросов">{quiz.questions.length}</DataPair>
          <DataPair label="Проходной балл">
            {quizView.passingScorePercent}%
          </DataPair>
          <DataPair label="Попыток осталось">
            {Math.max(0, attemptsLeft)} из {quizView.maxAttempts}
          </DataPair>
          <DataPair label="Лучший результат">
            {quizView.bestScorePercent === null
              ? '—'
              : `${quizView.bestScorePercent}%`}
          </DataPair>
        </dl>
      </Panel>

      {quizView.isPassed && (
        <p className="mb-[var(--spacing-block)] rounded-md border border-status-approved/25 bg-status-approved-bg px-4 py-3 text-[0.9375rem] text-status-approved">
          Тест сдан на {quizView.bestScorePercent}%. Пересдавать не нужно.
        </p>
      )}

      {!quizView.isPassed && attemptsLeft <= 0 && (
        <p className="mb-[var(--spacing-block)] rounded-md border border-status-revision/25 bg-status-revision-bg px-4 py-3 text-[0.9375rem] text-status-revision">
          Попытки закончились. Напишите куратору, чтобы обсудить пересдачу.
        </p>
      )}

      {canAttempt && (
        <QuizForm
          cohortId={cohortId}
          quizId={quizId}
          questions={quiz.questions}
          attemptNumber={quizView.attemptsUsed + 1}
        />
      )}

      {attempts.length > 0 && (
        <section className="mt-[var(--spacing-block)]">
          <h2 className="eyebrow mb-3">Попытки</h2>
          <ul className="flex flex-col gap-2">
            {attempts.map((attempt) => (
              <li
                key={attempt.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-surface px-4 py-3"
              >
                <span className="text-[0.875rem] text-ink-muted tabular">
                  Попытка {attempt.attemptNumber} ·{' '}
                  {attempt.completedAt
                    ? formatDateTime(attempt.completedAt)
                    : '—'}
                </span>
                <Badge tone={attempt.isPassed ? 'approved' : 'revision'}>
                  {attempt.scorePercent}% ·{' '}
                  {attempt.isPassed ? 'сдан' : 'не сдан'}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Container>
  )
}
