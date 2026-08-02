import 'server-only'

import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import nodemailer, { type Transporter } from 'nodemailer'

/**
 * Отправка почты. Если SMTP_HOST не задан, письма пишутся в ./.mail — это
 * позволяет разрабатывать и проверять сценарии без внешних сервисов и без
 * риска отправить настоящее письмо студенту с тестовыми данными.
 */

export type MailMessage = {
  to: string
  subject: string
  html: string
  text: string
}

const MAIL_DIR = resolve('./.mail')

let cachedTransporter: Transporter | null = null

function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST)
}

function getTransporter(): Transporter {
  if (cachedTransporter) return cachedTransporter

  cachedTransporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASSWORD,
        }
      : undefined,
  })

  return cachedTransporter
}

async function writeToDisk(message: MailMessage): Promise<void> {
  await mkdir(MAIL_DIR, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const safeRecipient = message.to.replace(/[^a-zA-Z0-9@._-]/g, '_')
  const file = join(MAIL_DIR, `${stamp}--${safeRecipient}.html`)

  const document = [
    '<!doctype html><meta charset="utf-8">',
    `<!-- Кому: ${message.to} -->`,
    `<!-- Тема: ${message.subject} -->`,
    message.html,
  ].join('\n')

  await writeFile(file, document, 'utf8')
}

/**
 * Не бросает при сбое отправки: письмо — побочный эффект действия, и падение
 * SMTP не должно откатывать уже сохранённую проверку работы или зачисление.
 * Возвращает признак успеха для журналирования.
 */
export async function sendMail(message: MailMessage): Promise<boolean> {
  try {
    if (!isSmtpConfigured()) {
      await writeToDisk(message)
      return true
    }

    await getTransporter().sendMail({
      from: process.env.MAIL_FROM ?? 'MSA Consulting <noreply@localhost>',
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    })
    return true
  } catch {
    return false
  }
}
