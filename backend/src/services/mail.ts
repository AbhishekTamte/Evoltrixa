import { env } from "../config/env";

interface Transport { sendMail(message: object): Promise<unknown> }

export const mailer = {
  configured: () => Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS),
  async send(to: string, subject: string, text: string): Promise<void> {
    if (!mailer.configured()) {
      // Local development only: the link is shown in the server window instead of being emailed.
      console.log(`\n--- Email not configured. Message for ${to} ---\n${subject}\n${text}\n---\n`);
      return;
    }
    const nodemailer = require("nodemailer") as { createTransport(options: object): Transport };
    const port = Number(env.SMTP_PORT || 587);
    const transport = nodemailer.createTransport({ host: env.SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465, auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } });
    await transport.sendMail({ from: env.MAIL_FROM || env.SMTP_USER, to, subject, text });
  },
};
