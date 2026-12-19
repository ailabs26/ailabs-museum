import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Index cho khóa ngoại `hotspots.revision_id` (trước đây không có): nạp hotspot của các revision xuất bản bằng `IN`
 * (API phòng công khai), chi tiết CMS, xóa hotspot theo revision và kiểm tra FK khi xóa revision đều phải quét cả bảng.
 * Kèm `display_order` để đọc ra đúng thứ tự hiển thị.
 */
export class AddHotspotsRevisionIndex1794500000000 implements MigrationInterface {
    name = 'AddHotspotsRevisionIndex1794500000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE INDEX "IDX_hotspots_revision_order" ON "hotspots" ("revision_id", "display_order") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_hotspots_revision_order"`);
    }
}
