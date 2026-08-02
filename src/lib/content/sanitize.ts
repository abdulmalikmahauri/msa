import 'server-only'

import sanitizeHtml from 'sanitize-html'

/**
 * Очистка HTML уроков и заданий.
 *
 * Контент пишет администратор, и это доверенный источник — но доверие к роли
 * не должно быть единственной линией обороны. Скомпрометированный аккаунт
 * администратора иначе давал бы stored XSS против всех студентов и кураторов
 * курса. Санитизация выполняется при сохранении, а не при рендере: чистить
 * один раз на запись дешевле, чем на каждый просмотр.
 */

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'p', 'br', 'hr',
    'h2', 'h3', 'h4',
    'strong', 'b', 'em', 'i', 'u', 's',
    'ul', 'ol', 'li',
    'blockquote', 'code', 'pre',
    'a',
    'table', 'thead', 'tbody', 'tr', 'th', 'td',
  ],
  allowedAttributes: {
    a: ['href', 'title'],
    th: ['colspan', 'rowspan'],
    td: ['colspan', 'rowspan'],
  },
  // Ни javascript:, ни data: — только обычные ссылки и почта
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesAppliedToAttributes: ['href'],
  disallowedTagsMode: 'discard',
  transformTags: {
    // Внешняя ссылка из материалов не должна получать доступ к window.opener
    a: sanitizeHtml.simpleTransform('a', {
      rel: 'noopener noreferrer',
      target: '_blank',
    }),
  },
}

export function sanitizeLessonHtml(raw: string): string {
  return sanitizeHtml(raw, OPTIONS)
}
