import { ConflictException, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { AiIndexService } from './ai-index.service';
import { EmbeddingClient } from './embedding.client';

/** Chờ bấy lâu sau lần lưu nội dung cuối rồi mới lập chỉ mục: sửa liên tục nhiều lần chỉ tốn một lượt. */
export const AI_REINDEX_DEBOUNCE_MS = 60_000;

/**
 * Hẹn lập chỉ mục lại sau khi quản trị viên lưu hiện vật, bài viết, phòng...
 * Lập chỉ mục so hash từng đoạn nên chỉ embed phần thật sự đổi; lỗi (vd. hết quota) chỉ ghi log,
 * cron 04:00 hằng ngày vẫn là lưới an toàn.
 */
@Injectable()
export class AiReindexScheduler implements OnModuleDestroy {
  private readonly logger = new Logger(AiReindexScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  /** Ghi đè được trong test. */
  delayMs = AI_REINDEX_DEBOUNCE_MS;

  constructor(
    private readonly index: AiIndexService,
    private readonly embeddings: EmbeddingClient,
  ) {}

  get pending(): boolean {
    return this.timer !== null;
  }

  /** Hẹn (hoặc dời) lượt lập chỉ mục; gọi nhiều lần liên tiếp chỉ chạy một lần. */
  schedule(): void {
    if (!this.embeddings.configured) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.run();
    }, this.delayMs);
    this.timer.unref?.();
  }

  /** Chạy lập chỉ mục; nếu đang có lượt khác chạy thì hẹn lại để không bỏ sót thay đổi vừa lưu. */
  async run(): Promise<void> {
    try {
      const result = await this.index.rebuild();
      this.logger.log(`Tự lập chỉ mục sau khi lưu nội dung: embed ${result.embedded}, xóa ${result.removed}`);
    } catch (error) {
      if (error instanceof ConflictException) {
        this.schedule();
        return;
      }
      this.logger.warn(`Tự lập chỉ mục lỗi (cron 04:00 sẽ thử lại): ${(error as Error).message.slice(0, 200)}`);
    }
  }

  onModuleDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
