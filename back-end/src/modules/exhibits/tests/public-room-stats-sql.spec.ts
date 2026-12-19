import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { metadataExhibitsRepository } from './metadata-datasource';

// SQL-level test (không cần Postgres) cho số hiện vật + ảnh bìa của `GET /rooms`: chốt rằng chỉ hiện vật
// CÔNG KHAI được đếm/lấy ảnh và ảnh bìa là hiện vật đầu tiên theo thứ tự trưng bày.
describe('Thống kê phòng công khai — SQL sinh ra (metadata thật, không DB)', () => {
  it('đếm theo phòng với cùng điều kiện công khai của tìm kiếm, không ORDER BY', async () => {
    const repo = await metadataExhibitsRepository();
    const qb = repo.buildPublicRoomCountQuery();
    const sql = qb.getQuery();
    const params = qb.getParameters();

    assert.match(sql, /COUNT\("exhibit"\."id"\)::int AS "count"/);
    assert.match(sql, /GROUP BY "exhibit"\."room_id"/);
    assert.doesNotMatch(sql, /ORDER BY/);
    assert.match(sql, /"exhibit"\."published_revision_id" IS NOT NULL/);
    assert.match(sql, /"exhibit"\."archived_at" IS NULL/);
    assert.equal(params.isDeleted, false);
    assert.equal(params.visibility, 'visible');
    assert.equal(params.state, 'approved');
    assert.equal(params.roomStatus, 'active');
  });

  it('ảnh bìa: DISTINCT ON phòng, ảnh sẵn sàng, thứ tự trưng bày ổn định', async () => {
    const repo = await metadataExhibitsRepository();
    const qb = repo.buildPublicRoomCoverQuery();
    const sql = qb.getQuery();
    const params = qb.getParameters();

    assert.match(sql, /SELECT DISTINCT ON \("exhibit"\."room_id"\)/);
    assert.match(sql, /INNER JOIN "media" "image"/);
    assert.match(sql, /"image"\."storage_key" AS "storageKey"/);
    assert.match(sql, /ORDER BY "exhibit"\."room_id" ASC, "exhibit"\."display_order" ASC, "exhibit"\."id" ASC/);
    assert.equal(params.imageDeleted, false);
    assert.equal(params.imageReady, 'ready');
    assert.equal(params.imageKind, 'image');
    assert.equal(params.state, 'approved');
  });
});
