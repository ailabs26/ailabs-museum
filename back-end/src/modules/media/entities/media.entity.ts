import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

export enum MediaKind {
  MODEL = 'model',
  IMAGE = 'image',
  AUDIO = 'audio',
  /** Phụ đề WebVTT đi kèm audio guide. */
  SUBTITLE = 'subtitle',
}

export enum MediaProcessingState {
  PENDING = 'pending',
  READY = 'ready',
  FAILED = 'failed',
  /** File nghi ngờ: lưu ngoài thư mục public, không được gắn vào nội dung. */
  QUARANTINED = 'quarantined',
}

@Entity('media')
// Danh sách thư viện (mới nhất trước) và thùng rác (mới xóa trước) — xem migration AddAdminListIndexes.
@Index('IDX_media_library_created', ['createdAt', 'id'], { where: '"is_deleted" = false' })
@Index('IDX_media_trash_deleted', ['deletedAt', 'id'], { where: '"is_deleted" = true' })
@Check('CHK_media_kind', '"kind" IN (\'model\', \'image\', \'audio\', \'subtitle\')')
@Check(
  'CHK_media_state',
  '"processing_state" IN (\'pending\', \'ready\', \'failed\', \'quarantined\')',
)
@Check('CHK_media_size', '"size_bytes" > 0')
@Check('CHK_media_deleted', '"is_deleted" = ("deleted_at" IS NOT NULL)')
@Check('CHK_media_dimensions', '("width" IS NULL AND "height" IS NULL) OR ("width" > 0 AND "height" > 0)')
export class Media {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 12 })
  kind!: MediaKind;

  @Column({ name: 'storage_key', type: 'text', unique: true })
  storageKey!: string;

  @Column({ name: 'mime_type', type: 'varchar', length: 120 })
  mimeType!: string;

  // PostgreSQL bigint is returned as a string by the pg driver.
  @Column({ name: 'size_bytes', type: 'bigint' })
  sizeBytes!: string;

  @Column({ name: 'checksum_sha256', type: 'char', length: 64 })
  checksumSha256!: string;

  @Column({
    name: 'processing_state',
    type: 'varchar',
    length: 12,
    default: MediaProcessingState.PENDING,
  })
  processingState!: MediaProcessingState;

  /** Tên file gốc phía client (đã làm sạch) — chỉ để hiển thị, không dùng làm đường dẫn. */
  @Column({ name: 'original_name', type: 'varchar', length: 255, nullable: true })
  originalName!: string | null;

  @Column({ name: 'alt_text', type: 'varchar', length: 240, nullable: true })
  altText!: string | null;

  // Metadata quyền sử dụng (FR-97): nguồn, tác giả, giấy phép.
  @Column({ type: 'text', nullable: true })
  source!: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  author!: string | null;

  @Column({ type: 'text', nullable: true })
  license!: string | null;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdById!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  createdBy!: User | null;

  @Column({ name: 'is_deleted', type: 'boolean', default: false })
  isDeleted!: boolean;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  /** Kích thước ảnh gốc (đã xoay theo EXIF); `null` với media không phải ảnh hoặc chưa xử lý ảnh thu nhỏ. */
  @Column({ type: 'integer', nullable: true })
  width!: number | null;

  @Column({ type: 'integer', nullable: true })
  height!: number | null;

  /**
   * Ảnh thu nhỏ WebP đã lưu: độ rộng (chuỗi số) → số byte. File nằm ở `imageVariantKey(storageKey, độ rộng)`.
   * Rỗng = chưa có (media cũ chưa chạy `npm run media:variants`, hoặc ảnh gốc đã nhỏ hơn mọi độ rộng).
   */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  variants!: Record<string, number>;
}
