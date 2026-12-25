import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { DataSource } from 'typeorm';
import { dataSource as appDataSource } from '../../../config/data-source';
import { ContentReport } from '../../content-reports/entities/content-report.entity';
import { ExhibitRevision } from '../../exhibits/entities/exhibit-revision.entity';
import { Exhibit } from '../../exhibits/entities/exhibit.entity';
import { Media } from '../../media/entities/media.entity';
import { Room } from '../../rooms/entities/room.entity';
import { StatsService } from '../services/stats.service';

/** SQL group-by của Dashboard trên PostgreSQL THẬT; so chênh lệch trước/sau nên không phụ thuộc dữ liệu có sẵn. */
const TEST_DATABASE_URL = process.env.CORE_TEST_DATABASE_URL;
const isLocalDatabase = !!TEST_DATABASE_URL && /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(TEST_DATABASE_URL);
const skip = isLocalDatabase ? false : 'Cần CORE_TEST_DATABASE_URL trỏ tới PostgreSQL cục bộ';

describe('StatsService (PostgreSQL thật)', { skip }, () => {
  const tag = `qa-stats-${randomUUID().slice(0, 8)}`;
  let db: DataSource;
  let stats: StatsService;

  before(async () => {
    db = new DataSource({ ...appDataSource.options, url: TEST_DATABASE_URL, ssl: undefined } as typeof appDataSource.options);
    await db.initialize();
    await db.runMigrations();
    stats = new StatsService(
      db.getRepository(Room), db.getRepository(Exhibit), db.getRepository(ExhibitRevision),
      db.getRepository(ContentReport), db.getRepository(Media), db,
    );
  });

  after(async () => {
    if (!db?.isInitialized) return;
    await db.query('DELETE FROM exhibits WHERE room_id IN (SELECT id FROM rooms WHERE slug LIKE $1)', [`${tag}%`]);
    await db.query('DELETE FROM rooms WHERE slug LIKE $1', [`${tag}%`]);
    await db.destroy();
  });

  it('exhibitsByRoom: đếm theo phòng, bỏ hiện vật đã xóa mềm, xếp giảm dần', async () => {
    const [big, small] = await db.getRepository(Room).save([
      { slug: `${tag}-a`, name: `${tag} lớn` }, { slug: `${tag}-b`, name: `${tag} nhỏ` },
    ]);
    await db.getRepository(Exhibit).save([
      { roomId: small.id }, { roomId: big.id }, { roomId: big.id }, { roomId: big.id },
      { roomId: big.id, isDeleted: true, deletedAt: new Date() },
    ]);
    const { exhibitsByRoom } = await stats.charts();
    assert.deepEqual(exhibitsByRoom.filter((row) => row.label.startsWith(tag)), [
      { label: `${tag} lớn`, count: 3 }, { label: `${tag} nhỏ`, count: 1 },
    ]);
    const counts = exhibitsByRoom.map((row) => row.count);
    assert.deepEqual(counts, [...counts].sort((a, b) => b - a));
  });

  it('activityLast14Days: đúng 14 ngày liên tiếp, kết thúc hôm nay (UTC), không có lỗ hổng', async () => {
    const { activityLast14Days: days } = await stats.charts();
    assert.equal(days.length, 14);
    assert.equal(days[13].date, new Date().toISOString().slice(0, 10));
    for (let i = 1; i < days.length; i += 1) {
      assert.equal(Date.parse(days[i].date) - Date.parse(days[i - 1].date), 86_400_000);
    }
    assert.ok(days.every((day) => Number.isInteger(day.revisions) && Number.isInteger(day.reports)));
  });

  it('storage: tổng khớp tổng từng loại và là số (không phải chuỗi bigint)', async () => {
    const storage = await stats.storage();
    assert.equal(typeof storage.totalBytes, 'number');
    assert.equal(storage.totalBytes, storage.byKind.reduce((sum, row) => sum + row.bytes, 0));
    assert.equal(storage.totalCount, storage.byKind.reduce((sum, row) => sum + row.count, 0));
  });

  it('overview chạy được trên schema thật, db = up', async () => {
    const overview = await stats.overview();
    assert.equal(overview.system.db, 'up');
    assert.ok(overview.rooms.total >= overview.rooms.active);
  });
});
