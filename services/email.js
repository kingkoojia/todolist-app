import nodemailer from 'nodemailer';

let transporter = null;

export function getTransporter() {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || '587');
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;

  if (!host || !user || !pass) {
    console.log('⚠ SMTP 未配置，邮件提醒功能不可用');
    console.log('  如需启用，请设置 SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS');
    return null;
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  transporter.from = from;
  return transporter;
}

export function getFromEmail() {
  return process.env.SMTP_FROM || process.env.SMTP_USER || '';
}

export async function sendReminderEmail(to, subject, html) {
  const t = getTransporter();
  if (!t) return false;

  try {
    await t.sendMail({
      from: getFromEmail(),
      to,
      subject,
      html,
    });
    return true;
  } catch (err) {
    console.error('发送邮件失败:', err.message);
    return false;
  }
}
