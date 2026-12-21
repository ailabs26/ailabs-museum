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
 * Gửi email qua SMTP. Chưa cấu hình `SMTP_HOST` → chế độ log: in người nhận, tiêu đề và bản text
 * (có link xác nhận) ra log để dev bấm thử, không gửi thật.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly from: string;
  private readonly transporter: Transporter | null;

  constructor(config: ConfigService) {
    this.from = config.getOrThrow<string>('mail.from');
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

  /** `true` khi gửi thật qua SMTP; `false` khi chỉ in ra log. */
  get isLive(): boolean {
    return this.transporter !== null;
  }

  async send(message: MailMessage): Promise<void> {
    if (!this.transporter) {
      this.logger.log(`[mail:log] Tới: ${message.to} · ${message.subject}\n${message.text}`);
      return;
    }
    await this.transporter.sendMail({ from: this.from, ...message });
  }
}
