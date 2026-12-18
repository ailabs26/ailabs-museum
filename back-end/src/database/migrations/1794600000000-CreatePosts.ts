import { MigrationInterface, QueryRunner } from "typeorm";

/** Quyền mới của phân hệ bài viết và vai trò mặc định nhận chúng (khớp DEFAULT_ROLE_PERMISSIONS). */
const GRANTS: Record<string, string[]> = {
    'post:read': ['admin', 'moderator', 'editor'],
    'post:create': ['admin', 'editor'],
    'post:update': ['admin', 'editor'],
    'post:delete': ['admin'],
    'post:submit': ['admin', 'editor'],
    'post:publish': ['admin', 'moderator'],
    'post:reject': ['admin', 'moderator'],
    'comment:moderate': ['admin', 'moderator'],
};

/**
 * Bài viết (blog) do CMS soạn & duyệt; khách đọc, thả tim, bình luận chờ duyệt.
 * - `posts.content` là bản đang soạn, `posts.published` là bản khách đang đọc (null = chưa/không còn đăng).
 * - `post_media` ghi media bài đang dùng để media được phân phối (live) và không bị dọn rác.
 * Quyền được thêm thẳng ở đây (không phụ thuộc chạy lại seed) và chỉ gán cho vai trò mặc định còn hoạt động;
 * vai trò tự tạo do admin tự cấp.
 */
export class CreatePosts1794600000000 implements MigrationInterface {
    name = 'CreatePosts1794600000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "posts" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "slug" character varying(140) NOT NULL,
            "title" character varying(200) NOT NULL,
            "excerpt" character varying(400),
            "content" jsonb NOT NULL,
            "cover_media_id" uuid,
            "state" character varying(16) NOT NULL DEFAULT 'draft',
            "published" jsonb,
            "published_at" TIMESTAMP WITH TIME ZONE,
            "author_id" uuid NOT NULL,
            "reviewer_id" uuid,
            "review_note" text,
            "submitted_at" TIMESTAMP WITH TIME ZONE,
            "view_count" integer NOT NULL DEFAULT 0,
            "like_count" integer NOT NULL DEFAULT 0,
            "comment_count" integer NOT NULL DEFAULT 0,
            "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "is_deleted" boolean NOT NULL DEFAULT false,
            "deleted_at" TIMESTAMP WITH TIME ZONE,
            CONSTRAINT "CHK_posts_state" CHECK ("state" IN ('draft', 'in_review', 'rejected', 'published')),
            CONSTRAINT "PK_posts" PRIMARY KEY ("id"),
            CONSTRAINT "FK_posts_cover_media" FOREIGN KEY ("cover_media_id") REFERENCES "media"("id") ON DELETE SET NULL,
            CONSTRAINT "FK_posts_author" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT,
            CONSTRAINT "FK_posts_reviewer" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE SET NULL
        )`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_posts_slug_live" ON "posts" ("slug") WHERE "is_deleted" = false`);
        await queryRunner.query(`CREATE INDEX "IDX_posts_state_updated" ON "posts" ("state", "updated_at")`);
        await queryRunner.query(`CREATE INDEX "IDX_posts_published_at" ON "posts" ("published_at") WHERE "published" IS NOT NULL AND "is_deleted" = false`);

        await queryRunner.query(`CREATE TABLE "post_likes" (
            "post_id" uuid NOT NULL,
            "visitor_hash" character(64) NOT NULL,
            "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_post_likes" PRIMARY KEY ("post_id", "visitor_hash"),
            CONSTRAINT "FK_post_likes_post" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE
        )`);

        await queryRunner.query(`CREATE TABLE "post_comments" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "post_id" uuid NOT NULL,
            "author_name" character varying(80) NOT NULL,
            "body" text NOT NULL,
            "status" character varying(12) NOT NULL DEFAULT 'pending',
            "visitor_hash" character(64) NOT NULL,
            "moderated_by" uuid,
            "moderated_at" TIMESTAMP WITH TIME ZONE,
            "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "CHK_post_comments_status" CHECK ("status" IN ('pending', 'approved', 'rejected')),
            CONSTRAINT "PK_post_comments" PRIMARY KEY ("id"),
            CONSTRAINT "FK_post_comments_post" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE,
            CONSTRAINT "FK_post_comments_moderator" FOREIGN KEY ("moderated_by") REFERENCES "users"("id") ON DELETE SET NULL
        )`);
        await queryRunner.query(`CREATE INDEX "IDX_post_comments_post_status_created" ON "post_comments" ("post_id", "status", "created_at")`);
        await queryRunner.query(`CREATE INDEX "IDX_post_comments_status_created" ON "post_comments" ("status", "created_at")`);
        await queryRunner.query(`CREATE INDEX "IDX_post_comments_visitor_created" ON "post_comments" ("visitor_hash", "created_at")`);

        await queryRunner.query(`CREATE TABLE "post_media" (
            "post_id" uuid NOT NULL,
            "media_id" uuid NOT NULL,
            "live" boolean NOT NULL DEFAULT false,
            CONSTRAINT "PK_post_media" PRIMARY KEY ("post_id", "media_id"),
            CONSTRAINT "FK_post_media_post" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE,
            CONSTRAINT "FK_post_media_media" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE CASCADE
        )`);
        await queryRunner.query(`CREATE INDEX "IDX_post_media_media" ON "post_media" ("media_id")`);

        for (const [code, roles] of Object.entries(GRANTS)) {
            await queryRunner.query(`INSERT INTO "permissions" ("code") VALUES ($1) ON CONFLICT ("code") DO NOTHING`, [code]);
            await queryRunner.query(
                `INSERT INTO "role_permissions" ("role_id", "permission_id")
                 SELECT r.id, p.id FROM "roles" r CROSS JOIN "permissions" p
                 WHERE p.code = $1 AND r.code = ANY($2) AND r.is_deleted = false
                 ON CONFLICT DO NOTHING`,
                [code, roles],
            );
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `DELETE FROM "role_permissions" WHERE "permission_id" IN (SELECT id FROM "permissions" WHERE "code" = ANY($1))`,
            [Object.keys(GRANTS)],
        );
        await queryRunner.query(`DELETE FROM "permissions" WHERE "code" = ANY($1)`, [Object.keys(GRANTS)]);
        await queryRunner.query(`DROP TABLE "post_media"`);
        await queryRunner.query(`DROP TABLE "post_comments"`);
        await queryRunner.query(`DROP TABLE "post_likes"`);
        await queryRunner.query(`DROP TABLE "posts"`);
    }
}
