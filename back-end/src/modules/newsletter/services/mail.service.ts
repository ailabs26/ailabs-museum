import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Header thêm, vd `List-Unsubscribe` để hộp thư hiện nút hủy đăng ký. */
  headers?: Record<string, string>;
}

interface SmtpConfig {
  host: string | null;
  port: number;
  secure: boolean;
  user: string | null;
  pass: string | null;
}

/**
 * Gửi email qua SMTP. Chưa cấu hình `SMTP_HOST` thì `send()` báo lỗi, log không chứa người nhận hay link.
 * Riêng dev bật `MAIL_LOG_PREVIEW=true` thì mail (có link xác nhận) được in ra log để bấm thử.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly from: string;
  private readonly logPreview: boolean;
  private readonly transporter: Transporter | null;

  constructor(config: ConfigService) {
    this.from = config.getOrThrow<string>('mail.from');
    this.logPreview = config.getOrThrow<boolean>('mail.logPreview');
    const smtp = config.getOrThrow<SmtpConfig>('mail.smtp');
    this.transporter = smtp.host
      ? createTransport({
          host: smtp.host,
          port: smtp.port,
          secure: smtp.secure,
          auth: smtp.user ? { user: smtp.user, pass: smtp.pass ?? '' } : undefined,
          // Nội dung mail do server tự dựng: không cho đọc file/URL dù template có lỗi.
          disableFileAccess: true,
          disableUrlAccess: true,
        })
      : null;
  }

  /** `true` khi gửi thật qua SMTP. */
  get isLive(): boolean {
    return this.transporter !== null;
  }

  /** `true` khi `send()` xử lý được mail: có SMTP, hoặc dev bật xem trước trong log. */
  get canSend(): boolean {
    return this.isLive || this.logPreview;
  }

  async send(message: MailMessage): Promise<void> {
    if (!this.transporter) {
      if (!this.logPreview) throw new Error('Chưa cấu hình SMTP, email không được gửi');
      this.logger.log(`[mail:log] Tới: ${message.to} · ${message.subject}\n${message.text}`);
      return;
    }
    await this.transporter.sendMail({ from: this.from, ...message });
  }
}
