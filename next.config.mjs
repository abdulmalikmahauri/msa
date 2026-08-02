/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Самодостаточная сборка нужна только контейнеру: в образ попадают лишь
  // реально используемые зависимости. Локально она включает раскладку через
  // симлинки, на которую у Windows по умолчанию нет прав, — поэтому режим
  // задаётся флагом, а не всегда.
  ...(process.env.DOCKER_BUILD === '1' ? { output: 'standalone' } : {}),
  experimental: {
    serverActions: {
      bodySizeLimit: '25mb',
    },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          // Content-Security-Policy выставляется в middleware: она содержит
          // nonce, свой на каждый запрос, и статическим заголовком быть не может
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
        ],
      },
    ]
  },
}

export default nextConfig
