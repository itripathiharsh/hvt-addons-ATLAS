import 'server-only';

/** Sends via SMTP when SMTP_HOST is set; otherwise returns false (in-app inbox only). */
export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  if (!process.env.SMTP_HOST) return false;
  try {
    const nodemailer = await import('nodemailer');
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    await transport.sendMail({ from: process.env.SMTP_FROM || 'Duedate <reminders@example.com>', to, subject, text });
    return true;
  } catch (e) {
    console.error('[email]', e);
    return false;
  }
}
