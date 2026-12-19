import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Index cho phân trang keyset + tìm kiếm của trang quản trị bản dịch.
 * - `(category, namespace)`: lọc phân loại rồi đi tiếp theo `namespace > cursor` không cần sort.
 * - GIN trigram trên biểu thức tìm kiếm: `ILIKE '%x%'` không phải quét toàn bảng. Biểu thức phải
 *   trùng khớp với `SEARCH_EXPRESSION` trong `TranslationsRepository` (dùng `||` vì `concat_ws` không IMMUTABLE).
 */
export class AddTranslationsPagingIndexes1794000000000 implements MigrationInterface {
    name = 'AddTranslationsPagingIndexes1794000000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
        await queryRunner.query(`CREATE INDEX "IDX_translations_category_namespace" ON "translations" ("category", "namespace")`);
        await queryRunner.query(`CREATE INDEX "IDX_translations_search_trgm" ON "translations" USING gin (("namespace" || ' ' || "context" || ' ' || coalesce("values"->>'vi', '')) gin_trgm_ops)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_translations_search_trgm"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_translations_category_namespace"`);
    }
}
