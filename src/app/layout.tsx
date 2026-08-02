import type { Metadata, Viewport } from 'next'
import { Literata, Manrope } from 'next/font/google'
import './globals.css'

// Антиква для заголовков и текстов уроков — контент здесь ближе к деловому
// документу, чем к интерфейсу. Гротеск для самого интерфейса и цифр.
const literata = Literata({
  subsets: ['cyrillic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-literata',
  display: 'swap',
})

const manrope = Manrope({
  subsets: ['cyrillic', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-manrope',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: 'Обучение MSA Consulting',
    template: '%s — MSA Consulting',
  },
  description: 'Платформа обучения MSA Consulting',
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  themeColor: '#540016',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="ru" className={`${literata.variable} ${manrope.variable}`}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  )
}
