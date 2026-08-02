import { NextResponse, type NextRequest } from 'next/server'

/**
 * Content-Security-Policy с одноразовым nonce на запрос.
 *
 * Санитизация контента уроков — первая линия обороны, CSP — вторая: даже если
 * в разметку каким-то образом попадёт скрипт, без совпадающего nonce браузер
 * его не выполнит. `'unsafe-inline'` в script-src не используется намеренно —
 * иначе политика не защищает ни от чего.
 *
 * `strict-dynamic` нужен, чтобы загрузчик Next.js мог подтягивать свои чанки:
 * доверие передаётся от скрипта с nonce к скриптам, которые он подключает.
 */
export function middleware(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const isDev = process.env.NODE_ENV === 'development'

  const csp = [
    "default-src 'self'",
    // В dev-режиме Next.js использует eval для быстрой пересборки
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${isDev ? "'unsafe-eval'" : ''}`,
    // Tailwind и next/font подставляют стили инлайном; для стилей это
    // несопоставимо менее опасно, чем для скриптов
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    // Видео уроков встраивается с закрытого списка площадок
    "frame-src 'self' https://www.youtube-nocookie.com https://rutube.ru https://vk.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ]
    .filter(Boolean)
    .join('; ')

  const headers = new Headers(request.headers)
  headers.set('x-nonce', nonce)

  const response = NextResponse.next({ request: { headers } })
  response.headers.set('Content-Security-Policy', csp)

  return response
}

export const config = {
  matcher: [
    // Статика и оптимизированные картинки политики не требуют
    {
      source: '/((?!_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
}
