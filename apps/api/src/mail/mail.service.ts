import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { Transporter } from 'nodemailer';
import type { InlineImage } from './brand-email';

/**
 * Sends e-mail through any SMTP server (Gmail / Google Workspace, Resend, Brevo...).
 * Until SMTP_HOST is set, e-mails are printed in the API console instead — handy in development.
 */
@Injectable()
export class MailService {
  private log = new Logger('Mail');
  private transporter?: Transporter;

  constructor() {
    if (process.env.SMTP_HOST) {
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT ?? 587),
        secure: Number(process.env.SMTP_PORT ?? 587) === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
      });
    }
  }

  get configured() {
    return !!this.transporter;
  }

  async send(to: string, subject: string, text: string, html?: string, attachments?: InlineImage[]) {
    if (!this.transporter) {
      this.log.warn(`(SMTP not configured) e-mail to ${to}: ${subject}\n${text}`);
      return;
    }
    await this.transporter.sendMail({ from: process.env.MAIL_FROM ?? 'CreaNova Hub <no-reply@creanova.ma>', to, subject, text, html, attachments });
  }
}
