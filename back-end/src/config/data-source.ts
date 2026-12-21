import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { AuditLog } from '../modules/audit/entities/audit-log.entity';
import { ContentReport } from '../modules/content-reports/entities/content-report.entity';
import { PostComment } from '../modules/posts/entities/post-comment.entity';
import { PostLike } from '../modules/posts/entities/post-like.entity';
import { PostMedia } from '../modules/posts/entities/post-media.entity';
import { Post } from '../modules/posts/entities/post.entity';
import { ExhibitRevision } from '../modules/exhibits/entities/exhibit-revision.entity';
import { Exhibit } from '../modules/exhibits/entities/exhibit.entity';
import { Hotspot } from '../modules/exhibits/entities/hotspot.entity';
import { Media } from '../modules/media/entities/media.entity';
import { MediaUploadJob } from '../modules/media/entities/media-upload-job.entity';
import { AiContentChunk } from '../modules/ai-assistant/entities/ai-content-chunk.entity';
import { AiProvider } from '../modules/ai-assistant/entities/ai-provider.entity';
import { AiQuestion } from '../modules/ai-assistant/entities/ai-question.entity';
import { AiSettings } from '../modules/ai-assistant/entities/ai-settings.entity';
import { NewsletterAnnouncedExhibit } from '../modules/newsletter/entities/newsletter-announced-exhibit.entity';
import { NewsletterSubscriber } from '../modules/newsletter/entities/newsletter-subscriber.entity';
import { Notification } from '../modules/notifications/entities/notification.entity';
import { Permission } from '../modules/roles/entities/permission.entity';
import { RefreshSession } from '../modules/auth/entities/refresh-session.entity';
import { UserRecoveryCode } from '../modules/auth/entities/user-recovery-code.entity';
import { RolePermission } from '../modules/roles/entities/role-permission.entity';
import { Role } from '../modules/roles/entities/role.entity';
import { Room } from '../modules/rooms/entities/room.entity';
import { Translation } from '../modules/translations/entities/translation.entity';
import { PartnerApiKey } from '../modules/partner-api-keys/entities/partner-api-key.entity';
import { UserRole } from '../modules/users/entities/user-role.entity';
import { User } from '../modules/users/entities/user.entity';

config();

/**
 * TLS cho kết nối DB (Supabase bắt buộc). Có `DATABASE_SSL_CA` → xác thực chứng chỉ bằng CA
 * của Supabase; không có → dùng CA tin cậy của Node trong production.
 */
function sslOptions() {
  if (process.env.DATABASE_SSL !== 'true') return undefined;
  const caPath = process.env.DATABASE_SSL_CA;
  return caPath ? { ca: readFileSync(caPath, 'utf8') } : { rejectUnauthorized: process.env.NODE_ENV === 'production' };
}

export const dataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  ssl: sslOptions(),
  poolSize: Number(process.env.DATABASE_POOL_MAX ?? 10),
  connectTimeoutMS: 5000,
  extra: { idleTimeoutMillis: 30000 },
  entities: [
    Room,
    Exhibit,
    ExhibitRevision,
    Hotspot,
    Media,
    MediaUploadJob,
    User,
    Role,
    Permission,
    UserRole,
    RolePermission,
    RefreshSession,
    ContentReport,
    NewsletterSubscriber,
    NewsletterAnnouncedExhibit,
    AiProvider,
    AiSettings,
    AiContentChunk,
    AiQuestion,
    Post,
    PostLike,
    PostComment,
    PostMedia,
    AuditLog,
    Translation,
    PartnerApiKey,
    Notification,
    UserRecoveryCode,
  ],
  migrations: [__dirname + '/../database/migrations/*{.ts,.js}'],
  synchronize: false,
});
