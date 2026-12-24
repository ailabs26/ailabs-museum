import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { AI_TIMEZONE, AiRepository } from '../repositories/ai.repository';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Xóa lịch sử câu hỏi quá hạn lưu (`AI_QUESTION_RETENTION_DAYS`): không giữ lời khách gõ lâu hơn cần thiết. */
@Injectable()
export class AiQuestionCleanupService {
  private readonly logger = new Logger(AiQuestionCleanupService.name);

  constructor(
    private readonly repo: AiRepository,
    private readonly config: ConfigService,
  ) {}

  @Cron('45 3 * * *', { name: 'ai-question-cleanup', timeZone: AI_TIMEZONE })
  async handleCron(): Promise<void> {
    try {
      const deleted = await this.purgeExpired();
      if (deleted) this.logger.log(`Đã xóa ${deleted} câu hỏi trợ lý AI quá hạn lưu`);
    } catch (error) {
      this.logger.error('Dọn lịch sử câu hỏi trợ lý AI thất bại', error instanceof Error ? error.stack : String(error));
    }
  }

  /** Trả về số câu hỏi đã xóa. */
  purgeExpired(now = new Date()): Promise<number> {
    const days = this.config.getOrThrow<number>('ai.questionRetentionDays');
    return this.repo.deleteQuestionsBefore(new Date(now.getTime() - days * DAY_MS));
  }
}
