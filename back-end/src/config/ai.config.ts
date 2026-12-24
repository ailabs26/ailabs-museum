import { registerAs } from '@nestjs/config';
import { DEV_TOTP_ENCRYPTION_KEY } from './env.validation';

/**
 * Cấu hình trợ lý AI (namespace 'ai'). Chỉ phần embedding nằm ở env (dùng chung cho mọi nhà cung cấp
 * LLM, đổi khóa phải lập lại chỉ mục); nhà cung cấp LLM trả lời do quản trị viên cấu hình trong CMS.
 */
export const aiConfig = registerAs('ai', () => ({
  embedding: {
    apiKey: process.env.AI_EMBEDDING_API_KEY?.trim() || null,
    model: process.env.AI_EMBEDDING_MODEL?.trim() || 'gemini-embedding-001',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    dimensions: 768,
  },
  /** Khóa mã hóa API key nhà cung cấp lưu trong DB. */
  secretKey: process.env.AI_SECRET_KEY || process.env.TOTP_ENCRYPTION_KEY || DEV_TOTP_ENCRYPTION_KEY,
  /** Số ngày giữ lịch sử câu hỏi của khách. */
  questionRetentionDays: parseInt(process.env.AI_QUESTION_RETENTION_DAYS ?? '365', 10),
}));
