import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Exhibit } from './exhibit.entity';
import { Hotspot } from './hotspot.entity';
import { Media } from '../../media/entities/media.entity';
import { User } from '../../users/entities/user.entity';
import { SUPPORTED_LOCALES } from '../../translations/constants/locales';
import { SEARCH_FOLD_FROM, SEARCH_FOLD_TO } from '../utils/search-fold';

export enum RevisionState {
  DRAFT = 'draft',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

/**
 * Văn bản tìm kiếm công khai (NFC, chữ thường, bỏ dấu theo `utils/search-fold`) của revision đã duyệt: tên + mô tả
 * mọi ngôn ngữ (object đa ngôn ngữ)
 * và dạng chuỗi thường (seed/dữ liệu cũ), nối bằng U+001F để `LIKE '%q%'` không khớp vắt qua hai trường.
 * Revision chưa duyệt → NULL (không tìm công khai, không tốn chỗ). Dùng `||` + `coalesce` vì `concat_ws` không IMMUTABLE.
 *
 * Biểu thức của cột generated `public_search_text`: PHẢI trùng migration FoldExhibitPublicSearchText (test
 * `public-search-sql.spec` kiểm tra). Thêm ngôn ngữ vào `SUPPORTED_LOCALES` hoặc đổi bảng gập dấu → cần migration
 * tạo lại cột. `normalize`, `lower`, `translate` đều IMMUTABLE nên dùng được trong cột generated.
 */
export const PUBLIC_SEARCH_TEXT_EXPRESSION = (() => {
  const parts = (['name', 'description'] as const).flatMap((field) => [
    ...SUPPORTED_LOCALES.map((lang) => `coalesce("content"->'${field}'->>'${lang}', '')`),
    `coalesce(CASE WHEN jsonb_typeof("content"->'${field}') = 'string' THEN "content"->>'${field}' END, '')`,
  ]);
  const joined = parts.join(` || E'\\x1f' || `);
  return `CASE WHEN "state" = 'approved' THEN translate(lower(normalize(${joined}, NFC)), '${SEARCH_FOLD_FROM}', '${SEARCH_FOLD_TO}') END`;
})();

export interface ExhibitRevisionContent {
  name: string;
  description: string;
  position: { x: number; y: number; z: number };
  transcript?: string | null;
  placeholderShape?: string;
  placeholderColor?: string;
}

@Entity('exhibit_revisions')
@Index('UQ_exhibit_revisions_exhibit_no', ['exhibitId', 'revisionNo'], {
  unique: true,
})
// Index một phần cho từng slot media: phục vụ BR-21 (countUsage) và kiểm tra
// "media được revision public hiện hành tham chiếu" khi phân phối file.
@Index('IDX_exhibit_revisions_model_media', ['modelMediaId'], { where: '"model_media_id" IS NOT NULL' })
@Index('IDX_exhibit_revisions_image_media', ['imageMediaId'], { where: '"image_media_id" IS NOT NULL' })
@Index('IDX_exhibit_revisions_audio_media', ['audioMediaId'], { where: '"audio_media_id" IS NOT NULL' })
@Index('IDX_exhibit_revisions_audio_en_media', ['audioEnMediaId'], {
  where: '"audio_en_media_id" IS NOT NULL',
})
@Index('IDX_exhibit_revisions_subtitle_vi_media', ['subtitleViMediaId'], {
  where: '"subtitle_vi_media_id" IS NOT NULL',
})
@Index('IDX_exhibit_revisions_subtitle_en_media', ['subtitleEnMediaId'], {
  where: '"subtitle_en_media_id" IS NOT NULL',
})
// Hàng chờ kiểm duyệt: revision in_review, cũ nhất trước.
@Index('IDX_exhibit_revisions_review_queue', ['createdAt', 'id'], { where: '"state" = \'in_review\'' })
// GIN trigram (`gin_trgm_ops`) trên `public_search_text`: TypeORM không mô tả được opclass nên migration quản lý.
@Index('IDX_exhibit_revisions_public_search_trgm', { synchronize: false })
@Check('CHK_exhibit_revisions_no', '"revision_no" >= 1')
@Check(
  'CHK_exhibit_revisions_state',
  '"state" IN (\'draft\', \'in_review\', \'approved\', \'rejected\')',
)
export class ExhibitRevision {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'exhibit_id', type: 'uuid' })
  exhibitId!: string;

  @ManyToOne(() => Exhibit, (exhibit) => exhibit.revisions, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'exhibit_id' })
  exhibit!: Exhibit;

  @Column({ name: 'revision_no', type: 'integer' })
  revisionNo!: number;

  @Column({ type: 'varchar', length: 16, default: RevisionState.DRAFT })
  state!: RevisionState;

  @Column({ type: 'jsonb' })
  content!: ExhibitRevisionContent;

  /** Chỉ để tìm kiếm công khai (Postgres tự tính); không đọc/ghi từ ứng dụng. */
  @Column({
    name: 'public_search_text',
    type: 'text',
    nullable: true,
    select: false,
    insert: false,
    update: false,
    generatedType: 'STORED',
    asExpression: PUBLIC_SEARCH_TEXT_EXPRESSION,
  })
  publicSearchText?: string | null;

  @Column({ name: 'model_media_id', type: 'uuid', nullable: true })
  modelMediaId!: string | null;

  @ManyToOne(() => Media, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'model_media_id' })
  modelMedia!: Media | null;

  @Column({ name: 'image_media_id', type: 'uuid', nullable: true })
  imageMediaId!: string | null;

  @ManyToOne(() => Media, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'image_media_id' })
  imageMedia!: Media | null;

  /** Audio guide tiếng Việt (tên cột giữ nguyên từ trước khi có audio đa ngôn ngữ). */
  @Column({ name: 'audio_media_id', type: 'uuid', nullable: true, comment: 'Audio guide tiếng Việt' })
  audioMediaId!: string | null;

  @ManyToOne(() => Media, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'audio_media_id' })
  audioMedia!: Media | null;

  /** Audio guide tiếng Anh. */
  @Column({ name: 'audio_en_media_id', type: 'uuid', nullable: true })
  audioEnMediaId!: string | null;

  @ManyToOne(() => Media, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'audio_en_media_id' })
  audioEnMedia!: Media | null;

  /** Phụ đề WebVTT tiếng Việt, đi kèm audio tiếng Việt. */
  @Column({ name: 'subtitle_vi_media_id', type: 'uuid', nullable: true })
  subtitleViMediaId!: string | null;

  @ManyToOne(() => Media, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'subtitle_vi_media_id' })
  subtitleViMedia!: Media | null;

  /** Phụ đề WebVTT tiếng Anh, đi kèm audio tiếng Anh. */
  @Column({ name: 'subtitle_en_media_id', type: 'uuid', nullable: true })
  subtitleEnMediaId!: string | null;

  @ManyToOne(() => Media, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'subtitle_en_media_id' })
  subtitleEnMedia!: Media | null;

  @Column({ name: 'created_by', type: 'uuid' })
  createdById!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  createdBy!: User;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedById!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reviewed_by' })
  reviewedBy!: User | null;

  @Column({ type: 'text', nullable: true })
  reason!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt!: Date | null;

  @OneToMany(() => Hotspot, (hotspot) => hotspot.revision)
  hotspots!: Hotspot[];
}
