import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { DataSource } from 'typeorm';
import { dataSource as appDataSource } from '../../../config/data-source';
import { ExhibitRevision } from '../../exhibits/entities/exhibit-revision.entity';
import { Exhibit } from '../../exhibits/entities/exhibit.entity';
import { Hotspot } from '../../exhibits/entities/hotspot.entity';
import { ExhibitsRepository } from '../../exhibits/repositories/exhibits.repository';
import { NewsletterAnnouncedExhibit } from '../entities/newsletter-announced-exhibit.entity';
import { NewsletterSubscriber, SubscriberStatus } from '../entities/newsletter-subscriber.entity';
import { NewsletterRepository } from '../repositories/newsletter.repository';

/**
 * Chạy truy vấn thật trên PostgreSQL CỤC BỘ (không bao giờ trên DB dùng chung):
 *   NEWSLETTER_TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/aura_test \
 *     node -r reflect-metadata -r ts-node/register --test src/modules/newsletter/tests/newsletter.integration.spec.ts
 */
const TEST_DATABASE_URL = process.env.NEWSLETTER_TEST_DATABASE_URL;
const isLocalDatabase = !!TEST_DATABASE_URL && /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(TEST_DATABASE_URL);
const skip = isLocalDatabase ? false : 'Cần NEWSLETTER_TEST_DATABASE_URL trỏ tới PostgreSQL cục bộ';

describe('NewsletterRepository (PostgreSQL)', { skip }, () => {
  let db: DataSource;
  let repo: NewsletterRepository;
  const tag = randomUUID().slice(0, 8);
  const ids = { user: randomUUID(), room: randomUUID(), archivedRoom: randomUUID(), exhibits: [] as string[], revisions: [] as string[] };

  /** Tạo hiện vật kèm bản xuất bản `approved`; `visible=false` → ẩn (không công khai). */
  async function exhibit(roomId: string, name: unknown, order: number, visible = true): Promise<string> {
    const exhibitId = randomUUID();
    const revisionId = randomUUID();
    await db.query(`INSERT INTO exhibits (id, room_id, visibility, display_order) VALUES ($1, $2, $3, $4)`, [
      exhibitId, roomId, visible ? 'visible' : 'hidden', order,
    ]);
    await db.query(
      `INSERT INTO exhibit_revisions (id, exhibit_id, revision_no, state, content, created_by) VALUES ($1, $2, 1, 'approved', $3, $4)`,
      [revisionId, exhibitId, JSON.stringify({ name }), ids.user],
    );
    await db.query(`UPDATE exhibits SET published_revision_id = $1 WHERE id = $2`, [revisionId, exhibitId]);
    ids.exhibits.push(exhibitId);
    ids.revisions.push(revisionId);
    return exhibitId;
  }

  before(async () => {
    db = new DataSource({ ...appDataSource.options, url: TEST_DATABASE_URL, ssl: undefined } as typeof appDataSource.options);
    await db.initialize();
    await db.runMigrations();
    repo = new NewsletterRepository(
      db.getRepository(NewsletterSubscriber),
      db.getRepository(NewsletterAnnouncedExhibit),
      new ExhibitsRepository(db.getRepository(Exhibit), db.getRepository(ExhibitRevision), db.getRepository(Hotspot)),
    );
    await db.query(`INSERT INTO users (id, email, password_hash, display_name) VALUES ($1, $2, 'x', 'Test')`, [ids.user, `nl-${tag}@test.local`]);
    await db.query(`INSERT INTO rooms (id, slug, name, translations) VALUES ($1, $2, 'Phòng thử', $3)`, [
      ids.room, `nl-${tag}`, JSON.stringify({ name: { en: 'Test room' } }),
    ]);
    await db.query(`INSERT INTO rooms (id, slug, name, status) VALUES ($1, $2, 'Phòng lưu trữ', 'archived')`, [ids.archivedRoom, `nl-old-${tag}`]);
  });

  after(async () => {
    if (!db?.isInitialized) return;
    await db.query(`DELETE FROM newsletter_subscribers WHERE email LIKE $1`, [`%-${tag}@test.local`]);
    await db.query(`UPDATE exhibits SET published_revision_id = NULL WHERE id = ANY($1)`, [ids.exhibits]);
    await db.query(`DELETE FROM exhibit_revisions WHERE id = ANY($1)`, [ids.revisions]);
    await db.query(`DELETE FROM exhibits WHERE id = ANY($1)`, [ids.exhibits]);
    await db.query(`DELETE FROM rooms WHERE id = ANY($1)`, [[ids.room, ids.archivedRoom]]);
    await db.query(`DELETE FROM users WHERE id = $1`, [ids.user]);
    await db.destroy();
  });

  it('chỉ trả hiện vật công khai chưa thông báo, đủ tên phòng/hiện vật; claim chỉ thắng một lần', async () => {
    const drum = await exhibit(ids.room, { vi: 'Trống đồng', en: 'Bronze drum' }, 1);
    const vase = await exhibit(ids.room, 'Bình gốm', 2);
    const hidden = await exhibit(ids.room, 'Ẩn', 3, false);
    const archived = await exhibit(ids.archivedRoom, 'Phòng cũ', 1);

    const mine = (await repo.findNewPublicExhibits(1000)).filter((row) => ids.exhibits.includes(row.exhibitId));
    assert.deepEqual(mine.map((row) => row.exhibitId), [drum, vase]);
    assert.deepEqual(mine[0], {
      exhibitId: drum, roomSlug: `nl-${tag}`, roomName: 'Phòng thử', roomNameEn: 'Test room',
      exhibitName: { vi: 'Trống đồng', en: 'Bronze drum' },
    });
    assert.ok(!mine.some((row) => row.exhibitId === hidden || row.exhibitId === archived));
    const pendingBefore = await repo.countNewPublicExhibits();

    const [first, second] = await Promise.all([repo.claimExhibits([drum, vase]), repo.claimExhibits([drum, vase])]);
    assert.deepEqual([...first, ...second].sort(), [drum, vase].sort(), 'mỗi hiện vật chỉ được giành một lần');
    assert.deepEqual(await repo.claimExhibits([drum]), []);
    assert.equal(await repo.countNewPublicExhibits(), pendingBefore - 2);
    assert.ok(!(await repo.findNewPublicExhibits(1000)).some((row) => row.exhibitId === drum));
  });

  it('email trùng khi chèn song song → bên sau nhận false thay vì lỗi; lọc active theo lô', async () => {
    const make = () => repo.create({
      email: `dup-${tag}@test.local`, status: SubscriberStatus.PENDING, unsubscribeToken: randomUUID(),
      locale: 'vi', consentedAt: new Date(),
    });
    const results = await Promise.all([repo.insertIfAbsent(make()), repo.insertIfAbsent(make())]);
    assert.deepEqual(results.sort(), [false, true]);

    const saved = (await repo.findByEmail(`dup-${tag}@test.local`))!;
    await repo.update(saved.id, { status: SubscriberStatus.ACTIVE });
    const batch = await repo.activeBatch(null, 1000);
    assert.ok(batch.some((row) => row.id === saved.id));
    assert.equal((await repo.findByUnsubscribeToken(saved.unsubscribeToken))?.id, saved.id);
    await repo.deleteById(saved.id);
    assert.equal(await repo.findByEmail(`dup-${tag}@test.local`), null);
  });

  it('xóa hiện vật thì dòng đã thông báo đi theo (FK CASCADE)', async () => {
    const temp = await exhibit(ids.room, 'Tạm', 9);
    await repo.claimExhibits([temp]);
    await db.query(`UPDATE exhibits SET published_revision_id = NULL WHERE id = $1`, [temp]);
    await db.query(`DELETE FROM exhibit_revisions WHERE exhibit_id = $1`, [temp]);
    await db.query(`DELETE FROM exhibits WHERE id = $1`, [temp]);
    const rows = await db.query(`SELECT 1 FROM newsletter_announced_exhibits WHERE exhibit_id = $1`, [temp]);
    assert.equal(rows.length, 0);
  });
});
