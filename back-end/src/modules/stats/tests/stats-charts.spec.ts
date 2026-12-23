import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DataSource, ObjectLiteral, Repository } from 'typeorm';
import { StatsService } from '../services/stats.service';

/** Query builder giả: getRawMany trả lần lượt từng kết quả (Postgres trả COUNT/SUM dạng chuỗi). */
function repo<T extends ObjectLiteral>(...results: unknown[][]): Repository<T> {
  const qb: Record<string, unknown> = {};
  for (const method of ['select', 'addSelect', 'where', 'groupBy', 'orderBy', 'innerJoin']) qb[method] = () => qb;
  qb.getRawMany = () => Promise.resolve(results.shift() ?? []);
  return { createQueryBuilder: () => qb } as unknown as Repository<T>;
}

const service = (parts: { exhibits?: unknown[][]; revisions?: unknown[][]; reports?: unknown[][]; media?: unknown[][] }) =>
  new StatsService(
    repo(), repo(...(parts.exhibits ?? [])), repo(...(parts.revisions ?? [])),
    repo(...(parts.reports ?? [])), repo(...(parts.media ?? [])), {} as DataSource,
  );

describe('StatsService.storage', () => {
  it('đổi chuỗi SUM/COUNT sang số rồi mới cộng (không nối chuỗi)', async () => {
    const result = await service({ media: [[
      { kind: 'image', bytes: '1000', count: '2' }, { kind: 'model', bytes: '5000000000', count: '1' },
    ]] }).storage();
    assert.equal(result.totalBytes, 5_000_001_000);
    assert.equal(result.totalCount, 3);
    assert.deepEqual(result.byKind[0], { kind: 'image', bytes: 1000, count: 2 });
  });

  it('chưa có media → toàn 0', async () => {
    assert.deepEqual(await service({}).storage(), { byKind: [], totalBytes: 0, totalCount: 0 });
  });
});

describe('StatsService.charts', () => {
  it('ngày không có dữ liệu được lấp 0; ngày có dữ liệu nằm đúng chỗ; ngày ngoài khoảng bị bỏ', async (t) => {
    // 23:30 UTC là 06:30 hôm sau ở Việt Nam: chuỗi ngày vẫn theo UTC.
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-01T23:30:00Z') });
    const result = await service({
      revisions: [[{ label: 'draft', count: '4' }], [{ day: '2026-03-01', count: '3' }, { day: '2026-02-01', count: '9' }]],
      reports: [[{ label: 'open', count: '2' }], [{ day: '2026-02-16', count: '1' }]],
      exhibits: [[{ label: 'Phòng Đồng', count: '12' }]],
    }).charts();

    assert.deepEqual(result.reportsByStatus, [{ label: 'open', count: 2 }]);
    assert.deepEqual(result.revisionsByState, [{ label: 'draft', count: 4 }]);
    assert.deepEqual(result.exhibitsByRoom, [{ label: 'Phòng Đồng', count: 12 }]);
    const days = result.activityLast14Days;
    assert.deepEqual([days.length, days[0].date, days[13].date], [14, '2026-02-16', '2026-03-01']);
    assert.deepEqual(days[0], { date: '2026-02-16', revisions: 0, reports: 1 });
    assert.deepEqual(days[13], { date: '2026-03-01', revisions: 3, reports: 0 });
    assert.equal(days.reduce((sum, day) => sum + day.revisions, 0), 3);
  });
});
