import { Check, Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** Cài đặt trợ lý AI: một dòng duy nhất (`id = 1`), migration tạo sẵn với giá trị mặc định. */
@Entity('ai_settings')
@Check('CHK_ai_settings_singleton', '"id" = 1')
@Check('CHK_ai_settings_daily_limit', '"daily_limit" BETWEEN 0 AND 100000')
@Check('CHK_ai_settings_top_k', '"top_k" BETWEEN 1 AND 12')
@Check('CHK_ai_settings_min_score', '"min_score" >= 0 AND "min_score" <= 1')
export class AiSettings {
  @PrimaryColumn({ type: 'smallint', default: 1 })
  id!: number;

  /** Tắt → khách thấy "trợ lý tạm nghỉ", không gọi nhà cung cấp. */
  @Column({ type: 'boolean', default: false })
  enabled!: boolean;

  /** Trần số câu hỏi gửi LLM mỗi ngày (giờ Việt Nam) cho cả hệ thống; 0 = không giới hạn. */
  @Column({ name: 'daily_limit', type: 'integer', default: 500 })
  dailyLimit!: number;

  /** Số đoạn nội dung liên quan nhất đưa vào ngữ cảnh. */
  @Column({ name: 'top_k', type: 'smallint', default: 5 })
  topK!: number;

  /** Điểm cosine tối thiểu của đoạn tốt nhất; thấp hơn → trả "chưa có thông tin" mà không gọi LLM. */
  @Column({ name: 'min_score', type: 'real', default: 0.55 })
  minScore!: number;

  /** Lời dặn thêm cho trợ lý (giọng văn, lưu ý riêng của bảo tàng). */
  @Column({ name: 'extra_instructions', type: 'text', nullable: true })
  extraInstructions!: string | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
