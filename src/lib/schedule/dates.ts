// Работа с датами расписания.
//
// Абсолютные даты открытия модулей и дедлайнов нигде не хранятся: они всегда
// вычисляются как сдвиг в днях от Cohort.startDate. Смена даты старта потока
// пересчитывает всё расписание автоматически.
//
// Границы суток считаются в фиксированной зоне платформы (Москва, UTC+3), а не
// в зоне сервера: иначе дедлайн «до конца четверга» уезжал бы при смене
// хостинга или перезапуске в другом регионе.

const PLATFORM_UTC_OFFSET_MINUTES = 180
const MS_IN_DAY = 24 * 60 * 60 * 1000

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_IN_DAY)
}

/** Начало календарных суток указанной даты в зоне платформы. */
export function startOfPlatformDay(date: Date): Date {
  const shifted = new Date(date.getTime() + PLATFORM_UTC_OFFSET_MINUTES * 60_000)
  shifted.setUTCHours(0, 0, 0, 0)
  return new Date(shifted.getTime() - PLATFORM_UTC_OFFSET_MINUTES * 60_000)
}

/** Последняя миллисекунда календарных суток указанной даты в зоне платформы. */
export function endOfPlatformDay(date: Date): Date {
  const shifted = new Date(date.getTime() + PLATFORM_UTC_OFFSET_MINUTES * 60_000)
  shifted.setUTCHours(23, 59, 59, 999)
  return new Date(shifted.getTime() - PLATFORM_UTC_OFFSET_MINUTES * 60_000)
}

/** Момент открытия модуля — начало суток дня `startDate + openOffsetDays`. */
export function moduleOpensAt(cohortStart: Date, openOffsetDays: number): Date {
  return startOfPlatformDay(addDays(cohortStart, openOffsetDays))
}

/** Дедлайн задания — конец суток дня `startDate + dueOffsetDays`. */
export function assignmentDueAt(cohortStart: Date, dueOffsetDays: number): Date {
  return endOfPlatformDay(addDays(cohortStart, dueOffsetDays))
}

/** Целых суток между `from` и `to`; отрицательное значение — `to` в прошлом. */
export function daysBetween(from: Date, to: Date): number {
  const a = startOfPlatformDay(from).getTime()
  const b = startOfPlatformDay(to).getTime()
  return Math.round((b - a) / MS_IN_DAY)
}

const DATE_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  timeZone: 'Europe/Moscow',
})

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Moscow',
})

export function formatDate(date: Date): string {
  return DATE_FORMATTER.format(date)
}

/**
 * Значение для `<input type="date">` в зоне платформы.
 *
 * `toISOString().slice(0, 10)` здесь даёт дату на сутки раньше: полночь по
 * Москве — это ещё вчерашний день по UTC. Администратор видел бы в форме
 * 25 июля при фактическом старте 26-го и, сохранив форму не глядя, сдвигал бы
 * расписание всего потока на день назад.
 */
export function toDateInputValue(date: Date): string {
  const shifted = new Date(date.getTime() + PLATFORM_UTC_OFFSET_MINUTES * 60_000)
  return shifted.toISOString().slice(0, 10)
}

export function formatDateTime(date: Date): string {
  return DATE_TIME_FORMATTER.format(date)
}

/** «через 3 дня», «сегодня», «просрочено на 2 дня» — для дедлайнов. */
export function formatDeadlineDistance(deadline: Date, now: Date): string {
  const days = daysBetween(now, deadline)
  if (days === 0) return 'сегодня'
  if (days === 1) return 'завтра'
  if (days > 1) return `через ${days} ${pluralDays(days)}`
  const overdue = Math.abs(days)
  return `просрочено на ${overdue} ${pluralDays(overdue)}`
}

function pluralDays(count: number): string {
  const mod100 = count % 100
  if (mod100 >= 11 && mod100 <= 14) return 'дней'
  switch (count % 10) {
    case 1:
      return 'день'
    case 2:
    case 3:
    case 4:
      return 'дня'
    default:
      return 'дней'
  }
}
