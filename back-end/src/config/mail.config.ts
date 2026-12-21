import { registerAs } from '@nestjs/config';

/**
 * Cấu hình gửi email (namespace 'mail'). Không đặt `SMTP_HOST` → MailService chỉ in mail ra log
 * (dev chạy được ngay, không cần tài khoản nhà cung cấp). Gmail/Brevo/Resend đều có cổng SMTP.
 */
export const mailConfig = registerAs('mail', () => ({
  from: process.env.MAIL_FROM ?? 'Aura Museum <no-reply@aura-museum.local>',
  smtp: {
    host: process.env.SMTP_HOST?.trim() || null,
    port: parseInt(process.env.SMTP_PORT ?? '587', 10),
    /** `true` cho cổng 465 (TLS ngay từ đầu); `false` cho 587 (STARTTLS). */
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER?.trim() || null,
    pass: process.env.SMTP_PASS || null,
  },
}));
