import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import type { AiSourceType } from './ai-content-chunk.entity';

/**
 * Kết quả một câu hỏi: `answered` có câu trả lời; `no_context` không tìm thấy nội dung liên quan (không gọi LLM);
 * `error` nhà cung cấp lỗi; `limited` vượt trần/ngày; `disabled` trợ lý đang tắt hoặc chưa cấu hình.
 */
export enum AiQuestionStatus {
  ANSWERED = 'answered',
  NO_CONTEXT = 'no_context',
  ERROR = 'error',
  LIMITED = 'limited',
  DISABLED = 'disabled',
}

export const AI_QUESTION_STATUSES = Object.values(AiQuestionStatus);

export interface AiAnswerSource {
  type: AiSourceType;
  id: string;
  title: string;
  url: string;
  score: number;
}

/** Nhật ký câu hỏi — nguồn cho thống kê và xuất CSV. Không lưu IP hay định danh khách. */
@Entity('ai_questions')
@Index('IDX_ai_questions_created', ['createdAt'])
@Check('CHK_ai_questions_status', `"status" IN (${AI_QUESTION_STATUSES.map((status) => `'${status}'`).join(', ')})`)
export class AiQuestion {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'text' })
  question!: string;

  @Column({ type: 'text', nullable: true })
  answer!: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  sources!: AiAnswerSource[];

  @Column({ type: 'varchar', length: 12 })
  status!: AiQuestionStatus;

  /** Tên nhà cung cấp lúc trả lời (giữ lại cả khi bản ghi nhà cung cấp bị xóa). */
  @Column({ name: 'provider_name', type: 'varchar', length: 80, nullable: true })
  providerName!: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  model!: string | null;

  @Column({ name: 'prompt_tokens', type: 'integer', default: 0 })
  promptTokens!: number;

  @Column({ name: 'completion_tokens', type: 'integer', default: 0 })
  completionTokens!: number;

  @Column({ name: 'latency_ms', type: 'integer', default: 0 })
  latencyMs!: number;

  /** Điểm cosine của đoạn liên quan nhất (đánh giá chất lượng chỉ mục). */
  @Column({ name: 'top_score', type: 'real', nullable: true })
  topScore!: number | null;

  @Column({ type: 'varchar', length: 5 })
  locale!: string;

  /** Trang khách đang xem khi hỏi (hiện vật/bài viết), nếu có. */
  @Column({ name: 'scope_type', type: 'varchar', length: 16, nullable: true })
  scopeType!: AiSourceType | null;

  @Column({ name: 'scope_id', type: 'varchar', length: 140, nullable: true })
  scopeId!: string | null;

  /** Mô tả lỗi ngắn (không chứa API key) khi `status = error`. */
  @Column({ type: 'varchar', length: 300, nullable: true })
  error!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
