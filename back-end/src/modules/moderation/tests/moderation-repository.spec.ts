import 'reflect-metadata';
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { resolve } from 'node:path';
import { DataSource } from 'typeorm';
import { Exhibit } from '../../exhibits/entities/exhibit.entity';
import { ExhibitRevision, RevisionState } from '../../exhibits/entities/exhibit-revision.entity';
import { ListQueueQueryDto } from '../dto/list-queue-query.dto';
import { ModerationRepository } from '../repositories/moderation.repository';

describe('ModerationRepository.queue — phân trang hàng chờ (offset/limit + COUNT(*))', () => {
  // Chỉ dựng metadata: không initialize(), không kết nối DB, không cấu hình môi trường hay migration.
  const db = new DataSource({ type: 'postgres', entities: [resolve(__dirname, '../../**/entities/*.entity.ts')], synchronize: false });
  before(async () => {
    await (db as unknown as { buildMetadatas(): Promise<void> }).buildMetadatas();
  });

  const ID = '30000000-0000-4000-8000-000000000001';

  /** Chạy queue() với query runner giả: ghi lại SQL + tham số, trả bản ghi tùy câu lệnh. */
  async function run(query: Partial<ListQueueQueryDto>, populated: boolean) {
    const calls: Array<{ sql: string; params: unknown[] }> = [];
    const runner = db.createQueryRunner();
    runner.query = async (sql: string, params: unknown[] = []) => {
      calls.push({ sql, params });
      const records = sql.includes('COUNT(') ? [{ count: populated ? '21' : '0' }]
        : !populated ? []
        : [{ rev_id: ID, rev_exhibit_id: '10000000-0000-4000-8000-000000000001', rev_revision_no: 1,
          rev_state: 'in_review', rev_content: { name: 'Bình gốm' }, rev_created_at: new Date() }];
      return { records, raw: records, affected: records.length };
    };
    runner.release = async () => undefined;
    const revisions = db.getRepository(ExhibitRevision);
    const create = revisions.createQueryBuilder.bind(revisions);
    revisions.createQueryBuilder = () => create('rev', runner);
    try {
      const result = await new ModerationRepository(revisions, db.getRepository(Exhibit))
        .queue(Object.assign(new ListQueueQueryDto(), query));
      const page = calls.find((c) => !c.sql.includes('COUNT('))!;
      const count = calls.find((c) => c.sql.includes('COUNT('))!;
      return { result, page, count };
    } finally {
      delete (revisions as Partial<typeof revisions>).createQueryBuilder;
    }
  }

  for (const populated of [false, true]) {
    it(`trang 1: một câu trang không DISTINCT, sắp created_at/id tăng dần, LIMIT 20 (populated=${populated})`, async () => {
      const { result, page } = await run({}, populated);
      assert.equal(result.items.length, populated ? 1 : 0);
      if (populated) assert.equal(result.items[0].id, ID);
      assert.equal(result.total, populated ? 21 : 0);
      assert.doesNotMatch(page.sql, /DISTINCT/);
      assert.match(page.sql, /ORDER BY "rev"\."created_at" ASC, "rev"\."id" ASC/);
      assert.match(page.sql, /LIMIT 20 OFFSET 0/);
      assert.ok(page.params.includes(RevisionState.IN_REVIEW));
    });
  }

  it('đếm bằng COUNT(*) (không DISTINCT), bỏ ORDER BY / LIMIT, giữ đủ điều kiện lọc', async () => {
    const { count } = await run({}, true);
    assert.match(count.sql, /COUNT\(\*\)/);
    assert.doesNotMatch(count.sql, /DISTINCT|ORDER BY|LIMIT|OFFSET/);
    assert.match(count.sql, /"rev"\."state" = /);
    assert.ok(count.params.includes(RevisionState.IN_REVIEW));
  });

  it('queue / findDetail / findHistory chỉ chọn id, email, display_name của người dùng — không nạp password_hash', async () => {
    const sql: string[] = [];
    const runner = db.createQueryRunner();
    runner.query = async (query: string) => {
      sql.push(query);
      const records = query.includes('COUNT(') ? [{ count: '0' }] : [];
      return { records, raw: records, affected: 0 };
    };
    runner.release = async () => undefined;
    const revisions = db.getRepository(ExhibitRevision);
    const create = revisions.createQueryBuilder.bind(revisions);
    revisions.createQueryBuilder = () => create('rev', runner);
    try {
      const repository = new ModerationRepository(revisions, db.getRepository(Exhibit));
      await repository.queue(new ListQueueQueryDto());
      await repository.findDetail(ID);
      await repository.findHistory(ID);
    } finally {
      delete (revisions as Partial<typeof revisions>).createQueryBuilder;
    }
    const selects = sql.filter((query) => !query.includes('COUNT('));
    assert.equal(selects.length, 3);
    for (const query of selects) {
      assert.doesNotMatch(query, /password_hash|totp/i);
      assert.match(query, /"createdBy"\."email"/);
      assert.match(query, /"createdBy"\."display_name"/);
    }
    // Chi tiết và lịch sử còn hiển thị người duyệt.
    for (const query of selects.slice(1)) assert.match(query, /"reviewedBy"\."email"/);
  });

  it('trang 2 + lọc phòng: OFFSET 20 ở câu trang, room_id áp dụng cho cả trang và phép đếm', async () => {
    const roomId = '60000000-0000-4000-8000-000000000001';
    const { result, page, count } = await run({ page: 2, pageSize: 20, roomId }, true);
    assert.deepEqual({ page: result.page, pageSize: result.pageSize }, { page: 2, pageSize: 20 });
    assert.match(page.sql, /LIMIT 20 OFFSET 20/);
    for (const call of [page, count]) {
      assert.match(call.sql, /"exhibit"\."room_id" = /);
      assert.ok(call.params.includes(roomId));
    }
  });
});
