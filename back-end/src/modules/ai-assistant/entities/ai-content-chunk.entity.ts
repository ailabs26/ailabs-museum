import { Check, Column, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type AiSourceType = 'exhibit' | 'post';

/**
 * Một đoạn nội dung công khai đã embed để tìm kiếm ngữ nghĩa. Vector lưu `real[]` và so cosine trong RAM:
 * kho nội dung bảo tàng nhỏ (vài trăm đoạn) nên không cần pgvector.
 */
@Entity('ai_content_chunks')
@Index('UQ_ai_content_chunks_source', ['sourceType', 'sourceId', 'chunkIndex'], { unique: true })
@Check('CHK_ai_content_chunks_source_type', '"source_type" IN (\'exhibit\', \'post\')')
export class AiContentChunk {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'source_type', type: 'varchar', length: 16 })
  sourceType!: AiSourceType;

  @Column({ name: 'source_id', type: 'uuid' })
  sourceId!: string;

  @Column({ name: 'chunk_index', type: 'smallint' })
  chunkIndex!: number;

  @Column({ type: 'varchar', length: 300 })
  title!: string;

  /** Đường dẫn trên trang khách, vd `/collection/<phòng>/exhibits/<id>` hoặc `/posts/<slug>`. */
  @Column({ type: 'varchar', length: 300 })
  url!: string;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'real', array: true })
  embedding!: number[];

  /** SHA-256 của (model + nội dung): giống nhau → không gọi embed lại. */
  @Column({ name: 'content_hash', type: 'char', length: 64 })
  contentHash!: string;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
