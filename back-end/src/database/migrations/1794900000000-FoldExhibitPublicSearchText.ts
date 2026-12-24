import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tìm kiếm công khai không dấu (issue #391): tạo lại cột generated `public_search_text` để chuẩn hóa NFC và gập dấu
 * (`translate` theo bảng trong `modules/exhibits/utils/search-fold.ts`). Biểu thức được chép nguyên văn vào đây để
 * migration không đổi theo code về sau; test `public-search-sql.spec` kiểm nó khớp `PUBLIC_SEARCH_TEXT_EXPRESSION`.
 * Giống migration tạo cột ban đầu: ghi lại bảng `exhibit_revisions` (khóa ghi trong lúc chạy).
 */
const EXPRESSION = "CASE WHEN \"state\" = 'approved' THEN translate(lower(normalize(coalesce(\"content\"->'name'->>'vi', '') || E'\\x1f' || coalesce(\"content\"->'name'->>'en', '') || E'\\x1f' || coalesce(\"content\"->'name'->>'fr', '') || E'\\x1f' || coalesce(\"content\"->'name'->>'zh', '') || E'\\x1f' || coalesce(\"content\"->'name'->>'ko', '') || E'\\x1f' || coalesce(\"content\"->'name'->>'ja', '') || E'\\x1f' || coalesce(CASE WHEN jsonb_typeof(\"content\"->'name') = 'string' THEN \"content\"->>'name' END, '') || E'\\x1f' || coalesce(\"content\"->'description'->>'vi', '') || E'\\x1f' || coalesce(\"content\"->'description'->>'en', '') || E'\\x1f' || coalesce(\"content\"->'description'->>'fr', '') || E'\\x1f' || coalesce(\"content\"->'description'->>'zh', '') || E'\\x1f' || coalesce(\"content\"->'description'->>'ko', '') || E'\\x1f' || coalesce(\"content\"->'description'->>'ja', '') || E'\\x1f' || coalesce(CASE WHEN jsonb_typeof(\"content\"->'description') = 'string' THEN \"content\"->>'description' END, ''), NFC)), 'àÀáÁạẠảẢãÃâÂầẦấẤậẬẩẨẫẪăĂằẰắẮặẶẳẲẵẴäÄåÅèÈéÉẹẸẻẺẽẼêÊềỀếẾệỆểỂễỄëËìÌíÍịỊỉỈĩĨîÎïÏòÒóÓọỌỏỎõÕôÔồỒốỐộỘổỔỗỖơƠờỜớỚợỢởỞỡỠöÖùÙúÚụỤủỦũŨưƯừỪứỨựỰửỬữỮûÛüÜỳỲýÝỵỴỷỶỹỸÿŸđĐçÇñÑ', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaeeeeeeeeeeeeeeeeeeeeeeeeiiiiiiiiiiiiiioooooooooooooooooooooooooooooooooooouuuuuuuuuuuuuuuuuuuuuuuuuuyyyyyyyyyyyyddccnn') END";

/** Biểu thức của AddExhibitPublicSearchText1794400000000, để `down` trả cột về như cũ. */
const PREVIOUS_EXPRESSION = "CASE WHEN \"state\" = 'approved' THEN lower(coalesce(\"content\"->'name'->>'vi', '') || E'\\x1f' || coalesce(\"content\"->'name'->>'en', '') || E'\\x1f' || coalesce(\"content\"->'name'->>'fr', '') || E'\\x1f' || coalesce(\"content\"->'name'->>'zh', '') || E'\\x1f' || coalesce(\"content\"->'name'->>'ko', '') || E'\\x1f' || coalesce(\"content\"->'name'->>'ja', '') || E'\\x1f' || coalesce(CASE WHEN jsonb_typeof(\"content\"->'name') = 'string' THEN \"content\"->>'name' END, '') || E'\\x1f' || coalesce(\"content\"->'description'->>'vi', '') || E'\\x1f' || coalesce(\"content\"->'description'->>'en', '') || E'\\x1f' || coalesce(\"content\"->'description'->>'fr', '') || E'\\x1f' || coalesce(\"content\"->'description'->>'zh', '') || E'\\x1f' || coalesce(\"content\"->'description'->>'ko', '') || E'\\x1f' || coalesce(\"content\"->'description'->>'ja', '') || E'\\x1f' || coalesce(CASE WHEN jsonb_typeof(\"content\"->'description') = 'string' THEN \"content\"->>'description' END, '')) END";

async function recreateColumn(queryRunner: QueryRunner, expression: string): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_exhibit_revisions_public_search_trgm"`);
    await queryRunner.query(`DELETE FROM "typeorm_metadata" WHERE "type" = 'GENERATED_COLUMN' AND "table" = 'exhibit_revisions' AND "name" = 'public_search_text'`);
    await queryRunner.query(`ALTER TABLE "exhibit_revisions" DROP COLUMN "public_search_text"`);
    await queryRunner.query(`ALTER TABLE "exhibit_revisions" ADD "public_search_text" text GENERATED ALWAYS AS (${expression}) STORED`);
    await queryRunner.query(
        `INSERT INTO "typeorm_metadata"("database", "schema", "table", "type", "name", "value") VALUES (current_database(), current_schema(), 'exhibit_revisions', 'GENERATED_COLUMN', 'public_search_text', $1)`,
        [expression],
    );
    await queryRunner.query(`CREATE INDEX "IDX_exhibit_revisions_public_search_trgm" ON "exhibit_revisions" USING gin ("public_search_text" gin_trgm_ops) WHERE "state" = 'approved'`);
}

export class FoldExhibitPublicSearchText1794900000000 implements MigrationInterface {
    name = 'FoldExhibitPublicSearchText1794900000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await recreateColumn(queryRunner, EXPRESSION);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await recreateColumn(queryRunner, PREVIOUS_EXPRESSION);
    }
}
