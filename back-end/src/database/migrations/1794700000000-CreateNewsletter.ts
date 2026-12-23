import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Bản tin email hiện vật mới: người đăng ký (double opt-in) + danh sách hiện vật đã thông báo.
 * Hiện vật đang công khai lúc chạy migration được đánh dấu "đã thông báo" để bản tin đầu tiên
 * không gửi dồn cả kho — chỉ hiện vật công khai SAU thời điểm này mới là "mới".
 */
export class CreateNewsletter1794700000000 implements MigrationInterface {
    name = 'CreateNewsletter1794700000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "newsletter_subscribers" (
            "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
            "email" character varying(254) NOT NULL,
            "locale" character varying(2) NOT NULL DEFAULT 'vi',
            "status" character varying(12) NOT NULL DEFAULT 'pending',
            "confirm_token_hash" character(64),
            "confirm_expires_at" TIMESTAMP WITH TIME ZONE,
            "confirm_sent_at" TIMESTAMP WITH TIME ZONE,
            "unsubscribe_token" character varying(64) NOT NULL,
            "consented_at" TIMESTAMP WITH TIME ZONE NOT NULL,
            "confirmed_at" TIMESTAMP WITH TIME ZONE,
            "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "CHK_newsletter_subscribers_locale" CHECK ("locale" IN ('vi', 'en')),
            CONSTRAINT "CHK_newsletter_subscribers_status" CHECK ("status" IN ('pending', 'active')),
            CONSTRAINT "PK_newsletter_subscribers" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_newsletter_subscribers_email" ON "newsletter_subscribers" ("email") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_newsletter_subscribers_unsubscribe_token" ON "newsletter_subscribers" ("unsubscribe_token") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_newsletter_subscribers_confirm_token" ON "newsletter_subscribers" ("confirm_token_hash") WHERE "confirm_token_hash" IS NOT NULL`);

        await queryRunner.query(`CREATE TABLE "newsletter_announced_exhibits" (
            "exhibit_id" uuid NOT NULL,
            "announced_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_newsletter_announced_exhibits" PRIMARY KEY ("exhibit_id"))`);
        await queryRunner.query(`ALTER TABLE "newsletter_announced_exhibits" ADD CONSTRAINT "FK_newsletter_announced_exhibits_exhibit" FOREIGN KEY ("exhibit_id") REFERENCES "exhibits"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);

        // Cùng định nghĩa "công khai" với ExhibitsRepository.buildPublicSearchIdQuery().
        await queryRunner.query(`INSERT INTO "newsletter_announced_exhibits" ("exhibit_id")
            SELECT e."id" FROM "exhibits" e
            INNER JOIN "rooms" r ON r."id" = e."room_id"
            INNER JOIN "exhibit_revisions" pr ON pr."id" = e."published_revision_id"
            WHERE e."is_deleted" = false AND e."visibility" = 'visible' AND e."archived_at" IS NULL
              AND pr."state" = 'approved' AND r."status" = 'active' AND r."is_deleted" = false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "newsletter_announced_exhibits" DROP CONSTRAINT "FK_newsletter_announced_exhibits_exhibit"`);
        await queryRunner.query(`DROP TABLE "newsletter_announced_exhibits"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_newsletter_subscribers_confirm_token"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_newsletter_subscribers_unsubscribe_token"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_newsletter_subscribers_email"`);
        await queryRunner.query(`DROP TABLE "newsletter_subscribers"`);
    }
}
