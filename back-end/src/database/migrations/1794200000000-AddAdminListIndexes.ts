import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Partial index cho các danh sách CMS sắp theo thời gian:
 * - Thư viện media (chưa xóa, mới nhất trước) và thùng rác media (mới xóa trước).
 * - Hàng chờ kiểm duyệt (revision `in_review`, cũ nhất trước) — tập nhỏ trong bảng revision lớn dần theo mỗi lần sửa.
 * Btree tăng dần vẫn phục vụ `ORDER BY … DESC` bằng cách quét ngược.
 */
export class AddAdminListIndexes1794200000000 implements MigrationInterface {
    name = 'AddAdminListIndexes1794200000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE INDEX "IDX_media_library_created" ON "media" ("created_at", "id") WHERE "is_deleted" = false`);
        await queryRunner.query(`CREATE INDEX "IDX_media_trash_deleted" ON "media" ("deleted_at", "id") WHERE "is_deleted" = true`);
        await queryRunner.query(`CREATE INDEX "IDX_exhibit_revisions_review_queue" ON "exhibit_revisions" ("created_at", "id") WHERE "state" = 'in_review'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_exhibit_revisions_review_queue"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_media_trash_deleted"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_media_library_created"`);
    }
}
