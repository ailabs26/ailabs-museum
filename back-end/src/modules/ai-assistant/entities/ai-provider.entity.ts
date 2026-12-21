import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/**
 * Loại nhà cung cấp LLM. Mọi loại đều gọi qua endpoint kiểu OpenAI (`POST {baseUrl}/chat/completions`);
 * loại chỉ quyết định base URL gợi ý và header phụ (OpenRouter muốn biết tên ứng dụng).
 */
export enum AiProviderKind {
  GOOGLE = 'google',
  OPENROUTER = 'openrouter',
  OPENAI = 'openai',
  GROQ = 'groq',
  DEEPSEEK = 'deepseek',
  OLLAMA = 'ollama',
  CUSTOM = 'custom',
}

export const AI_PROVIDER_KINDS = Object.values(AiProviderKind);

/**
 * Nhà cung cấp LLM trả lời câu hỏi, do quản trị viên cấu hình. Tối đa một bản ghi `is_active`.
 * API key chỉ lưu dạng mã hóa AES-256-GCM (`sealSecret`), API chỉ trả 4 ký tự cuối.
 */
@Entity('ai_providers')
@Index('UQ_ai_providers_active', ['isActive'], { unique: true, where: '"is_active" = true' })
@Check('CHK_ai_providers_kind', `"kind" IN (${AI_PROVIDER_KINDS.map((kind) => `'${kind}'`).join(', ')})`)
@Check('CHK_ai_providers_temperature', '"temperature" >= 0 AND "temperature" <= 2')
@Check('CHK_ai_providers_max_tokens', '"max_tokens" BETWEEN 64 AND 8192')
export class AiProvider {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 80 })
  name!: string;

  @Column({ type: 'varchar', length: 16 })
  kind!: AiProviderKind;

  /** Không có `/chat/completions` ở cuối, vd `https://openrouter.ai/api/v1`. */
  @Column({ name: 'base_url', type: 'varchar', length: 300 })
  baseUrl!: string;

  @Column({ type: 'varchar', length: 120 })
  model!: string;

  /** `v1.<iv>.<tag>.<ct>`; null với nhà cung cấp không cần khóa (Ollama chạy máy nhà). */
  @Column({ name: 'api_key_sealed', type: 'text', nullable: true, select: false })
  apiKeySealed!: string | null;

  @Column({ name: 'api_key_last4', type: 'varchar', length: 4, nullable: true })
  apiKeyLast4!: string | null;

  @Column({ type: 'real', default: 0.3 })
  temperature!: number;

  @Column({ name: 'max_tokens', type: 'integer', default: 800 })
  maxTokens!: number;

  @Column({ name: 'is_active', type: 'boolean', default: false })
  isActive!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
