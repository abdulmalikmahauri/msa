/**
 * Встраивание видео с внешних площадок.
 *
 * Своего видеохостинга в MVP нет: видео здесь вспомогательное, основной
 * контент — текст и документы. Разрешён закрытый список площадок — произвольный
 * URL в iframe означал бы, что любой автор урока может встроить чужую страницу.
 */

const EMBED_BUILDERS: Array<{
  match: RegExp
  build: (id: string) => string
  label: string
}> = [
  {
    match: /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/,
    build: (id) => `https://www.youtube-nocookie.com/embed/${id}`,
    label: 'YouTube',
  },
  {
    match: /rutube\.ru\/video\/([\w]+)/,
    build: (id) => `https://rutube.ru/play/embed/${id}`,
    label: 'Rutube',
  },
]

/** VK отдаёт готовую ссылку на плеер — разбирать её на части не нужно. */
const VK_EMBED = /^https:\/\/vk\.com\/video_ext\.php\?[\w=&%-]+$/

function toEmbedUrl(url: string): string | null {
  if (VK_EMBED.test(url)) return url

  for (const builder of EMBED_BUILDERS) {
    const found = url.match(builder.match)
    if (found?.[1]) return builder.build(found[1])
  }
  return null
}

export function VideoEmbed({ url }: { url: string }) {
  const embedUrl = toEmbedUrl(url)

  if (!embedUrl) {
    return (
      <p className="mb-[var(--spacing-block)] rounded-md border border-line bg-surface-sunk px-4 py-3 text-[0.875rem] text-ink-muted">
        Видео к уроку:{' '}
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-burgundy underline decoration-gold underline-offset-4"
        >
          открыть в новой вкладке
        </a>
      </p>
    )
  }

  return (
    <div className="mb-[var(--spacing-block)] overflow-hidden rounded-lg border border-line bg-ink shadow-[var(--shadow-raised)]">
      <iframe
        src={embedUrl}
        title="Видео к уроку"
        allow="accelerometer; clipboard-write; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        className="aspect-video w-full"
      />
    </div>
  )
}
