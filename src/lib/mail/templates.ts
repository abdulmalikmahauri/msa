import type { MailMessage } from './transport'

/**
 * Шаблоны писем. Вёрстка намеренно простая, табличная и с инлайн-стилями —
 * почтовые клиенты не поддерживают современный CSS. Фирменные цвета MSA
 * продублированы здесь константами: письмо не имеет доступа к CSS платформы.
 */

const BURGUNDY = '#540016'
const GOLD = '#dba360'
const INK = '#241416'
const MUTED = '#6b5b5e'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function layout(params: {
  heading: string
  bodyHtml: string
  ctaLabel?: string
  ctaUrl?: string
}): string {
  const cta =
    params.ctaLabel && params.ctaUrl
      ? `<tr><td style="padding:8px 0 24px;">
           <a href="${params.ctaUrl}"
              style="display:inline-block;background:${BURGUNDY};color:#ffffff;
                     text-decoration:none;padding:14px 28px;border-radius:6px;
                     font-weight:600;font-size:15px;">${escapeHtml(params.ctaLabel)}</a>
         </td></tr>`
      : ''

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"
    style="background:#faf7f4;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;">
  <tr><td align="center">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0"
      style="max-width:560px;background:#ffffff;border-radius:10px;overflow:hidden;
             border:1px solid #eadfd6;">
      <tr><td style="background:${BURGUNDY};padding:22px 32px;">
        <div style="color:#ffffff;font-size:22px;font-weight:700;letter-spacing:0.5px;">MSA</div>
        <div style="color:${GOLD};font-size:11px;letter-spacing:4px;margin-top:4px;">CONSULTING</div>
      </td></tr>
      <tr><td style="padding:32px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="font-size:21px;font-weight:700;color:${INK};padding-bottom:16px;">
            ${escapeHtml(params.heading)}
          </td></tr>
          <tr><td style="font-size:15px;line-height:1.65;color:${INK};padding-bottom:24px;">
            ${params.bodyHtml}
          </td></tr>
          ${cta}
        </table>
      </td></tr>
      <tr><td style="padding:18px 32px;border-top:1px solid #eadfd6;
                     font-size:12px;color:${MUTED};line-height:1.6;">
        Письмо отправлено автоматически платформой обучения MSA Consulting.
        Отвечать на него не нужно.
      </td></tr>
    </table>
  </td></tr>
</table>`
}

export function inviteEmail(params: {
  to: string
  name: string
  cohortTitle: string
  courseTitle: string
  inviteUrl: string
}): MailMessage {
  const heading = 'Вас зачислили на обучение'
  const bodyHtml = `
    <p style="margin:0 0 12px;">${escapeHtml(params.name)}, здравствуйте.</p>
    <p style="margin:0 0 12px;">
      Вы зачислены на курс <strong>${escapeHtml(params.courseTitle)}</strong>,
      поток «${escapeHtml(params.cohortTitle)}».
    </p>
    <p style="margin:0;">
      Чтобы получить доступ к материалам, задайте пароль по ссылке ниже.
      Ссылка действует 7 дней.
    </p>`

  return {
    to: params.to,
    subject: `Доступ к курсу «${params.courseTitle}» — MSA Consulting`,
    html: layout({
      heading,
      bodyHtml,
      ctaLabel: 'Задать пароль и войти',
      ctaUrl: params.inviteUrl,
    }),
    text: `${params.name}, здравствуйте.\n\nВы зачислены на курс «${params.courseTitle}», поток «${params.cohortTitle}».\nЗадайте пароль по ссылке (действует 7 дней):\n${params.inviteUrl}`,
  }
}

export function reviewDoneEmail(params: {
  to: string
  name: string
  assignmentTitle: string
  isApproved: boolean
  comment: string
  submissionUrl: string
}): MailMessage {
  const verdict = params.isApproved ? 'зачтена' : 'отправлена на доработку'
  const heading = params.isApproved
    ? 'Работа зачтена'
    : 'Работа на доработку'

  const commentBlock = params.comment.trim()
    ? `<p style="margin:16px 0 0;padding:14px 16px;background:#faf7f4;
          border-left:3px solid ${GOLD};border-radius:4px;">
         <strong style="display:block;margin-bottom:6px;">Комментарий куратора</strong>
         ${escapeHtml(params.comment).replace(/\n/g, '<br>')}
       </p>`
    : ''

  const bodyHtml = `
    <p style="margin:0 0 12px;">${escapeHtml(params.name)}, здравствуйте.</p>
    <p style="margin:0;">
      Ваша работа по заданию «${escapeHtml(params.assignmentTitle)}» ${verdict}.
    </p>
    ${commentBlock}`

  return {
    to: params.to,
    subject: `${heading}: ${params.assignmentTitle}`,
    html: layout({
      heading,
      bodyHtml,
      ctaLabel: params.isApproved ? 'Открыть курс' : 'Доработать и отправить',
      ctaUrl: params.submissionUrl,
    }),
    text: `${params.name}, здравствуйте.\n\nВаша работа по заданию «${params.assignmentTitle}» ${verdict}.\n${params.comment ? `\nКомментарий куратора: ${params.comment}\n` : ''}\n${params.submissionUrl}`,
  }
}

export function deadlineReminderEmail(params: {
  to: string
  name: string
  assignmentTitle: string
  deadlineText: string
  assignmentUrl: string
}): MailMessage {
  const heading = 'Завтра дедлайн по заданию'
  const bodyHtml = `
    <p style="margin:0 0 12px;">${escapeHtml(params.name)}, здравствуйте.</p>
    <p style="margin:0;">
      Задание «${escapeHtml(params.assignmentTitle)}» нужно сдать
      до ${escapeHtml(params.deadlineText)}. Работа ещё не отправлена.
    </p>`

  return {
    to: params.to,
    subject: `Завтра дедлайн: ${params.assignmentTitle}`,
    html: layout({
      heading,
      bodyHtml,
      ctaLabel: 'Открыть задание',
      ctaUrl: params.assignmentUrl,
    }),
    text: `${params.name}, здравствуйте.\n\nЗадание «${params.assignmentTitle}» нужно сдать до ${params.deadlineText}. Работа ещё не отправлена.\n\n${params.assignmentUrl}`,
  }
}

export function passwordResetEmail(params: {
  to: string
  name: string
  resetUrl: string
}): MailMessage {
  const heading = 'Восстановление пароля'
  const bodyHtml = `
    <p style="margin:0 0 12px;">${escapeHtml(params.name)}, здравствуйте.</p>
    <p style="margin:0;">
      Мы получили запрос на смену пароля. Ссылка действует 1 час.
      Если запрос был не от вас — просто проигнорируйте письмо,
      текущий пароль останется прежним.
    </p>`

  return {
    to: params.to,
    subject: 'Восстановление пароля — MSA Consulting',
    html: layout({
      heading,
      bodyHtml,
      ctaLabel: 'Задать новый пароль',
      ctaUrl: params.resetUrl,
    }),
    text: `${params.name}, здравствуйте.\n\nСсылка для смены пароля (действует 1 час):\n${params.resetUrl}\n\nЕсли запрос был не от вас, проигнорируйте письмо.`,
  }
}
