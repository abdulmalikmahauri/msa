/**
 * Форматирование, общее для сервера и клиента.
 *
 * Отдельный модуль нужен потому, что lib/storage помечен `server-only`:
 * форма отправки работы показывает размер выбранного файла до отправки и
 * не может импортировать серверный модуль.
 */

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`
  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`
}

export function pluralize(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  const mod100 = count % 100
  if (mod100 >= 11 && mod100 <= 14) return many
  switch (count % 10) {
    case 1:
      return one
    case 2:
    case 3:
    case 4:
      return few
    default:
      return many
  }
}
