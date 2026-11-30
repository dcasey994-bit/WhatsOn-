// Sending email through Resend (the same account and domain as the sign-in
// emails). Needs RESEND_API_KEY in Netlify, in every deploy context.
export const SITE = process.env.VITE_SITE_URL || 'https://whatsonapp.uk'
export const STAFF_INBOX = process.env.STAFF_NOTIFY_EMAIL || 'hello@whatsonapp.uk'

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// The branded shell every WhatsOn? email uses. `body` is trusted HTML built
// by the caller with esc() around anything a user typed.
export function layout({ heading, body, button }) {
  return `<div style="background:#0f0f14;padding:32px 16px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
  <div style="max-width:480px;margin:0 auto;background:#1a1a24;border:1px solid #2a2a38;border-radius:14px;padding:32px 28px;color:#ffffff">
    <div style="font-size:28px;font-weight:900;letter-spacing:-0.5px;margin-bottom:24px"><span style="color:#00ff88">Whats</span><span style="color:#ffffff">On</span><span style="color:#00ff88">?</span></div>
    <h1 style="font-size:20px;margin:0 0 12px">${heading}</h1>
    ${body}
    ${button ? `<a href="${button.href}" style="display:inline-block;margin-top:12px;background:#00ff88;color:#0f0f14;font-weight:800;font-size:15px;text-decoration:none;padding:14px 24px;border-radius:10px">${button.label}</a>` : ''}
  </div>
  <p style="text-align:center;font-size:12px;color:#555570;margin:16px 0 0">WhatsOn? · Local live events! · <a href="${SITE}" style="color:#8888aa">whatsonapp.uk</a></p>
</div>`
}

export const para = html => `<p style="font-size:15px;line-height:1.5;color:#c9c9d6;margin:0 0 12px">${html}</p>`

export async function sendEmail({ to, subject, html, text, replyTo = 'hello@whatsonapp.uk' }) {
  if (!process.env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set')
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: 'WhatsOn? <no-reply@whatsonapp.uk>', reply_to: replyTo, to: [].concat(to), subject, html, text }),
  })
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`)
}
