import 'server-only';
import { createTransport, type Transporter } from 'nodemailer';

let transporter: Transporter | null = null;

/** SMTP from the environment (locally the stack's mail catcher on :54725). */
export function mailConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

function transport() {
  transporter ??= createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined
  });
  return transporter;
}

export async function sendMail(input: {
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}) {
  await transport().sendMail({ from: process.env.SMTP_FROM, ...input });
}
