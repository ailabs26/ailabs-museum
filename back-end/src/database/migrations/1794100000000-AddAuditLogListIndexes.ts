import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Index cho danh sách nhật ký CMS (mới nhất trước, lọc theo người thực hiện / hành động).
 * Trước đây chỉ có `(resource_type, resource_id, occurred_at)` nên mỗi trang phải quét + sắp xếp cả bảng.
 * Btree tăng dần vẫn phục vụ `ORDER BY occurred_at DESC, id DESC` bằng cách quét ngược.
 */
export class AddAuditLogListIndexes1794100000000 implements MigrationInterface {
    name = 'AddAuditLogListIndexes1794100000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE INDEX "IDX_audit_logs_time" ON "audit_logs" ("occurred_at", "id")`);
        await queryRunner.query(`CREATE INDEX "IDX_audit_logs_actor_time" ON "audit_logs" ("actor_id", "occurred_at", "id") WHERE "actor_id" IS NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_audit_logs_action_time" ON "audit_logs" ("action", "occurred_at", "id")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_audit_logs_action_time"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_audit_logs_actor_time"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_audit_logs_time"`);
    }
}
