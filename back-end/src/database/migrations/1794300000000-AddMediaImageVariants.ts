import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Ảnh thu nhỏ (WebP) cho media ảnh, sinh khi upload hoặc bằng script `npm run media:variants`:
 * - `width`/`height`: kích thước ảnh gốc (đã xoay theo EXIF), `NULL` với media không phải ảnh hoặc chưa xử lý.
 * - `variants`: độ rộng → số byte của từng bản thu nhỏ đã lưu (file `<storage_key>.w<độ rộng>.webp`).
 * Cột mới có default nên không khóa bảng lâu; media cũ có `variants = {}` cho tới khi chạy script.
 */
export class AddMediaImageVariants1794300000000 implements MigrationInterface {
    name = 'AddMediaImageVariants1794300000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "media" ADD "width" integer`);
        await queryRunner.query(`ALTER TABLE "media" ADD "height" integer`);
        await queryRunner.query(`ALTER TABLE "media" ADD "variants" jsonb NOT NULL DEFAULT '{}'`);
        await queryRunner.query(`ALTER TABLE "media" ADD CONSTRAINT "CHK_media_dimensions" CHECK (("width" IS NULL AND "height" IS NULL) OR ("width" > 0 AND "height" > 0))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "media" DROP CONSTRAINT "CHK_media_dimensions"`);
        await queryRunner.query(`ALTER TABLE "media" DROP COLUMN "variants"`);
        await queryRunner.query(`ALTER TABLE "media" DROP COLUMN "height"`);
        await queryRunner.query(`ALTER TABLE "media" DROP COLUMN "width"`);
    }
}
