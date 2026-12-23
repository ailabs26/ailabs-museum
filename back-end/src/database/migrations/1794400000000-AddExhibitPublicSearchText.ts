import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Tìm kiếm hiện vật công khai (`GET /api/rooms/search?q=`) bằng GIN trigram thay vì `ILIKE` ~20 biểu thức JSONB
 * trên mọi hiện vật mỗi request.
 * - Cột generated `public_search_text`: tên + mô tả mọi ngôn ngữ, chữ thường, chỉ revision đã duyệt (còn lại NULL).
 *   Cột thật (không phải index biểu thức) để recheck chỉ là `LIKE` trên chuỗi có sẵn và planner có thống kê
 *   ước lượng đúng số dòng khớp (từ khóa phổ biến → quét bảng, từ khóa hiếm → dùng index).
 * - Biểu thức PHẢI trùng `PUBLIC_SEARCH_TEXT_EXPRESSION` (entity); ghi vào `typeorm_metadata` như TypeORM để
 *   `migration:generate` không đòi tạo lại cột.
 * - Thêm cột generated STORED sẽ ghi lại bảng `exhibit_revisions` (khóa ghi trong lúc chạy).
 */
const EXPRESSION = `CASE WHEN "state" = 'approved' THEN lower(coalesce("content"->'name'->>'vi', '') || E'\\x1f' || coalesce("content"->'name'->>'en', '') || E'\\x1f' || coalesce("content"->'name'->>'fr', '') || E'\\x1f' || coalesce("content"->'name'->>'zh', '') || E'\\x1f' || coalesce("content"->'name'->>'ko', '') || E'\\x1f' || coalesce("content"->'name'->>'ja', '') || E'\\x1f' || coalesce(CASE WHEN jsonb_typeof("content"->'name') = 'string' THEN "content"->>'name' END, '') || E'\\x1f' || coalesce("content"->'description'->>'vi', '') || E'\\x1f' || coalesce("content"->'description'->>'en', '') || E'\\x1f' || coalesce("content"->'description'->>'fr', '') || E'\\x1f' || coalesce("content"->'description'->>'zh', '') || E'\\x1f' || coalesce("content"->'description'->>'ko', '') || E'\\x1f' || coalesce("content"->'description'->>'ja', '') || E'\\x1f' || coalesce(CASE WHEN jsonb_typeof("content"->'description') = 'string' THEN "content"->>'description' END, '')) END`;

export class AddExhibitPublicSearchText1794400000000 implements MigrationInterface {
    name = 'AddExhibitPublicSearchText1794400000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
        await queryRunner.query(`ALTER TABLE "exhibit_revisions" ADD "public_search_text" text GENERATED ALWAYS AS (${EXPRESSION}) STORED`);
        await queryRunner.query(`CREATE TABLE IF NOT EXISTS "typeorm_metadata" ("type" character varying NOT NULL, "database" character varying, "schema" character varying, "table" character varying, "name" character varying, "value" text)`);
        await queryRunner.query(
            `INSERT INTO "typeorm_metadata"("database", "schema", "table", "type", "name", "value") VALUES (current_database(), current_schema(), 'exhibit_revisions', 'GENERATED_COLUMN', 'public_search_text', $1)`,
            [EXPRESSION],
        );
        await queryRunner.query(`CREATE INDEX "IDX_exhibit_revisions_public_search_trgm" ON "exhibit_revisions" USING gin ("public_search_text" gin_trgm_ops) WHERE "state" = 'approved'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_exhibit_revisions_public_search_trgm"`);
        await queryRunner.query(`DELETE FROM "typeorm_metadata" WHERE "type" = 'GENERATED_COLUMN' AND "table" = 'exhibit_revisions' AND "name" = 'public_search_text'`);
        await queryRunner.query(`ALTER TABLE "exhibit_revisions" DROP COLUMN "public_search_text"`);
    }
}
