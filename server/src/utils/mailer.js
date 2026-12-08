// Confirmation email — one sendMail path, provider picked by env vars:
//   RESEND_API_KEY set  → Resend (production, real delivery)
//   SMTP_HOST set       → Nodemailer + that SMTP server (e.g. Gmail app password)
//   neither set         → Ethereal test account in dev (preview URL logged),
//                         plain console log if Ethereal is unreachable.
// The registration flow treats email as best-effort: send AFTER the
// transaction commits, and never fail a registration because email failed.
const nodemailer = require('nodemailer');

let transporter = null;
let etherealAccount = null;
let etherealTried = false;

async function getTransporter() {
  if (transporter) return transporter;
  if (process.env.SMTP_HOST && process.env.SMTP_USER) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    return transporter;
  }
  // Ethereal: free fake SMTP inbox — proves the email renders without any
  // account. Falls back to console logging if the test-account API is down.
  // The attempt is cached: a network that blocks Ethereal must not pay for
  // a failed TLS handshake on every registration.
  // In production with no provider configured, never attempt Ethereal at
  // all: the lookup hangs for minutes on hosts where it is unreachable,
  // and production mail must come from a real provider (Resend/SMTP).
  if (process.env.NODE_ENV === 'production') return null;
  if (etherealTried) return null;
  etherealTried = true;
  try {
    etherealAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: { user: etherealAccount.user, pass: etherealAccount.pass },
    });
    console.log('[mail] Ethereal test account ready (dev). Preview URLs will be logged per email.');
  } catch (e) {
    console.log('[mail] Ethereal unavailable, using console sandbox:', e.message);
    transporter = null;
  }
  return transporter;
}

async function sendViaResend({ to, subject, text, html }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.SMTP_FROM || 'Evently <onboarding@resend.dev>',
      to: [to],
      subject,
      text,
      html,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Resend failed (${res.status}): ${body.slice(0, 200)}`);
  }
  return res.json().catch(() => ({}));
}

async function sendConfirmationEmail({ to, name, eventName, registrationId, ticketCategory, eventDate, ticketUrl }) {
  const subject = `Registration confirmed — ${eventName}`;
  const text = [
    `Hi ${name},`,
    '',
    `Your registration for "${eventName}" is confirmed.`,
    `Registration ID: ${registrationId}`,
    `Ticket: ${ticketCategory}`,
    eventDate ? `Event date: ${new Date(eventDate).toDateString()}` : '',
    ticketUrl ? `Your ticket: ${ticketUrl}` : '',
    '',
    'Please keep your registration ID safe — you may be asked for it at the venue.',
    'Thanks for registering!',
  ].filter(Boolean).join('\n');
  const html = [
    `<p>Hi ${name},</p>`,
    `<p>Your registration for <strong>${eventName}</strong> is confirmed.</p>`,
    `<p>Registration ID: <strong>${registrationId}</strong><br>Ticket: ${ticketCategory}` +
      (eventDate ? `<br>Event date: ${new Date(eventDate).toDateString()}` : '') + '</p>',
    ticketUrl ? `<p><a href="${ticketUrl}">View your ticket</a></p>` : '',
    '<p>Please keep your registration ID safe — you may be asked for it at the venue.</p>',
  ].join('\n');

  if (process.env.RESEND_API_KEY) {
    await sendViaResend({ to, subject, text, html });
    return { sent: true, mode: 'resend' };
  }

  const t = await getTransporter();
  if (!t) {
    console.log(`[mail sandbox] To: ${to}\nSubject: ${subject}\n${text}`);
    return { sent: false, mode: 'sandbox' };
  }
  const info = await t.sendMail({
    from: process.env.SMTP_FROM || 'Evently <no-reply@evently.demo>',
    to,
    subject,
    text,
    html,
  });
  const preview = nodemailer.getTestMessageUrl(info);
  if (preview) console.log(`[mail] Ethereal preview for ${to}: ${preview}`);
  return { sent: true, mode: etherealAccount ? 'ethereal' : 'smtp', previewUrl: preview || undefined };
}

module.exports = { sendConfirmationEmail };
