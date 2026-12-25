import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DataSource, ObjectLiteral, Repository } from 'typeorm';
import { StatsService } from '../services/stats.service';

interface RecordedQuery {
  whereClauses: Array<{ clause: string; params?: Record<string, unknown> }>;
  joins: Array<{ relation: string; alias: string }>;
  groupBys: string[];
  orderBys: Array<{ sort: string; order?: string }>;
}

function spyQbRepo<T extends ObjectLiteral>(...results: unknown[][]): { repo: Repository<T>; queries: RecordedQuery[] } {
  const queries: RecordedQuery[] = [];
  const repo = {
    createQueryBuilder: () => {
      const rec: RecordedQuery = { whereClauses: [], joins: [], groupBys: [], orderBys: [] };
      queries.push(rec);
      const qb: Record<string, unknown> = {
        select: () => qb,
        addSelect: () => qb,
        where: (clause: string, params?: Record<string, unknown>) => {
          rec.whereClauses.push({ clause, params });
          return qb;
        },
        innerJoin: (relation: string, alias: string) => {
          rec.joins.push({ relation, alias });
          return qb;
        },
        groupBy: (col: string) => {
          rec.groupBys.push(col);
          return qb;
        },
        orderBy: (sort: string, order?: string) => {
          rec.orderBys.push({ sort, order });
          return qb;
        },
        getRawMany: () => Promise.resolve(results.shift() ?? []),
      };
      return qb;
    },
  } as unknown as Repository<T>;
  return { repo, queries };
}

describe('StatsService — ràng buộc lọc xóa mềm, cửa sổ 14 ngày UTC và lan truyền lỗi', () => {
  it('storage lọc bỏ media đã xóa mềm (isDeleted = false) và gom nhóm theo m.kind', async () => {
    const media = spyQbRepo([{ kind: 'audio', bytes: '0', count: '0' }, { kind: 'image', bytes: '250', count: '5' }]);
    const dummy = spyQbRepo().repo;
    const svc = new StatsService(dummy as never, dummy as never, dummy as never, dummy as never, media.repo as never, {} as DataSource);

    const res = await svc.storage();
    assert.deepEqual(res, {
      byKind: [
        { kind: 'audio', bytes: 0, count: 0 },
        { kind: 'image', bytes: 250, count: 5 },
      ],
      totalBytes: 250,
      totalCount: 5,
    });
    assert.deepEqual(media.queries[0].whereClauses, [{ clause: 'm.isDeleted = :deleted', params: { deleted: false } }]);
    assert.deepEqual(media.queries[0].groupBys, ['m.kind']);
  });

  it('charts: exhibitsByRoom bỏ hiện vật đã xóa mềm và sắp giảm dần; activityLast14Days truyền đúng mốc 00:00 UTC của 13 ngày trước', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-06-15T14:22:00Z') });
    const exhibits = spyQbRepo([{ label: 'Phòng A', count: '7' }]);
    const revisions = spyQbRepo([{ label: 'approved', count: '3' }], []);
    const reports = spyQbRepo([{ label: 'open', count: '1' }], []);
    const dummy = spyQbRepo().repo;
    const svc = new StatsService(dummy as never, exhibits.repo as never, revisions.repo as never, reports.repo as never, dummy as never, {} as DataSource);

    await svc.charts();

    assert.deepEqual(exhibits.queries[0].joins, [{ relation: 'e.room', alias: 'room' }]);
    assert.deepEqual(exhibits.queries[0].whereClauses, [{ clause: 'e.isDeleted = :deleted', params: { deleted: false } }]);
    assert.deepEqual(exhibits.queries[0].orderBys, [{ sort: 'count', order: 'DESC' }]);

    const expectedSince = new Date('2026-06-02T00:00:00.000Z');
    assert.deepEqual(revisions.queries[1].whereClauses, [{ clause: 'x.created_at >= :since', params: { since: expectedSince } }]);
    assert.deepEqual(reports.queries[1].whereClauses, [{ clause: 'x.created_at >= :since', params: { since: expectedSince } }]);
  });

  it('overview: lỗi truy vấn count của repository không bị nuốt thành 0 mà được ném nguyên ra ngoài', async () => {
    const failingRooms = {
      count: async () => { throw new Error('rooms table unreachable'); },
    } as unknown as Repository<ObjectLiteral>;
    const okRepo = { count: async () => 0 } as unknown as Repository<ObjectLiteral>;
    const okDb = { query: async () => [{ '?column?': 1 }] } as unknown as DataSource;

    const svc = new StatsService(
      failingRooms as never,
      okRepo as never,
      okRepo as never,
      okRepo as never,
      okRepo as never,
      okDb,
    );
    await assert.rejects(svc.overview(), /rooms table unreachable/);
  });
});
