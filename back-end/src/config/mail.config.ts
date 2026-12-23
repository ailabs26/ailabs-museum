import { registerAs } from '@nestjs/config';

/**
 * Cấu hình gửi email (namespace 'mail'). Không đặt `SMTP_HOST` → không gửi được mail.
 * Dev không có SMTP thì đặt `MAIL_LOG_PREVIEW=true` để xem mail trong log. Gmail/Brevo/Resend đều có cổng SMTP.
 */
export const mailConfig = registerAs('mail', () => ({
  from: process.env.MAIL_FROM ?? 'Aura Museum <no-reply@aura-museum.local>',
  /** In mail (có email và link chứa token) ra log thay cho gửi thật. Production luôn tắt dù có đặt biến. */
  logPreview: process.env.NODE_ENV !== 'production' && process.env.MAIL_LOG_PREVIEW === 'true',
  smtp: {
    host: process.env.SMTP_HOST?.trim() || null,
    port: parseInt(process.env.SMTP_PORT ?? '587', 10),
    /** `true` cho cổng 465 (TLS ngay từ đầu); `false` cho 587 (STARTTLS). */
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER?.trim() || null,
    pass: process.env.SMTP_PASS || null,
  },
}));
