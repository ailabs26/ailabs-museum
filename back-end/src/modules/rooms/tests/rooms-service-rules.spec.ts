import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConflictException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { TransactionManager } from '../../../common/database/transaction.manager';
import { ListRoomsQueryDto } from '../dto/list-rooms-query.dto';
import { Room, RoomStatus } from '../entities/room.entity';
import type { RoomsRepository } from '../repositories/rooms.repository';
import { RoomsService } from '../services/rooms.service';

const MANAGER = { tag: 'tx' } as unknown as EntityManager;

function makeTx() {
  let active = false;
  return {
    isActive: () => active,
    tx: {
      run: async <T>(work: (m: EntityManager) => Promise<T>) => {
        active = true;
        try {
          return await work(MANAGER);
        } finally {
          active = false;
        }
      },
    } as unknown as TransactionManager,
  };
}

describe('RoomsService — khôi phục thùng rác, trùng slug đã xóa và bản dịch', () => {
  it('create: slug trùng phòng đã xóa mềm → 409 kèm tên phòng cũ hướng dẫn khôi phục, không gọi create/save', async () => {
    let created = false;
    let saved = false;
    const deletedRoom = Object.assign(new Room(), {
      id: 'r-del',
      slug: 'phong-cu',
      name: 'Phòng Cổ Vật',
      isDeleted: true,
      deletedAt: new Date('2026-01-01T00:00:00Z'),
    });
    const repo = {
      findAnyBySlug: async () => deletedRoom,
      create: () => { created = true; return new Room(); },
      save: async (r: Room) => { saved = true; return r; },
    } as unknown as RoomsRepository;

    const svc = new RoomsService(repo, makeTx().tx);
    await assert.rejects(
      svc.create({ slug: 'phong-cu', name: 'Phòng Mới' }),
      (err: unknown) => {
        assert.ok(err instanceof ConflictException);
        assert.match(err.message, /Phòng Cổ Vật/);
        assert.match(err.message, /Khôi phục phòng đó trong mục Đã xóa/);
        return true;
      },
    );
    assert.equal(created, false);
    assert.equal(saved, false);
  });

  it('create và update làm sạch translations (bỏ vi, cắt khoảng trắng, bỏ rỗng) và giữ nguyên translations cũ khi update không truyền', async () => {
    const stored = Object.assign(new Room(), {
      id: 'r1',
      slug: 'gom',
      name: 'Phòng Gốm',
      description: null,
      status: RoomStatus.ACTIVE,
      translations: { name: { en: 'Pottery' }, description: { fr: 'Céramique' } },
      createdAt: new Date(),
      updatedAt: new Date(),
      liveExhibitsCount: 0,
    });
    const repo = {
      findAnyBySlug: async () => null,
      create: (data: Partial<Room>) => Object.assign(new Room(), { id: 'r-new', status: RoomStatus.ACTIVE, createdAt: new Date(), updatedAt: new Date(), ...data }),
      findWithExhibitsCount: async () => stored,
      save: async (r: Room) => r,
    } as unknown as RoomsRepository;
    const svc = new RoomsService(repo, makeTx().tx);

    const created = await svc.create({
      slug: 'dong',
      name: 'Phòng Đồng',
      translations: {
        name: { vi: 'Không giữ vi', en: '  Bronze Hall  ', fr: '   ' } as never,
        description: { en: '  Desc  ' },
      },
    });
    assert.deepEqual(created.translations, { name: { en: 'Bronze Hall' }, description: { en: 'Desc' } });

    await svc.update('r1', { name: 'Phòng Gốm Mới' });
    assert.deepEqual(stored.translations, { name: { en: 'Pottery' }, description: { fr: 'Céramique' } });

    await svc.update('r1', { translations: { name: { ja: ' 陶器 ' }, description: {} } });
    assert.deepEqual(stored.translations, { name: { ja: '陶器' }, description: {} });
  });

  it('list(deleted=true) gắn deletedAt cho phòng trong thùng rác; list thường không gắn deletedAt', async () => {
    const deletedAt = new Date('2026-04-01T00:00:00Z');
    const row = Object.assign(new Room(), {
      id: 'r1',
      slug: 's1',
      name: 'Phòng 1',
      description: null,
      status: RoomStatus.ACTIVE,
      isDeleted: true,
      deletedAt,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
      liveExhibitsCount: 0,
    });
    const repo = {
      searchRooms: async () => ({ items: [row], total: 1, page: 1, pageSize: 20 }),
    } as unknown as RoomsRepository;
    const svc = new RoomsService(repo, makeTx().tx);

    const trash = await svc.list(Object.assign(new ListRoomsQueryDto(), { deleted: true }));
    assert.deepEqual((trash.items[0] as { deletedAt?: Date | null }).deletedAt, deletedAt);

    const active = await svc.list(Object.assign(new ListRoomsQueryDto(), { deleted: false }));
    assert.equal('deletedAt' in active.items[0], false);
  });

  it('restoreMany: khôi phục tất cả trong transaction; chặn 409 tất cả hoặc không nếu có ID không ở thùng rác', async () => {
    const { tx, isActive } = makeTx();
    const restoredBatches: string[][] = [];
    const deletedRows = new Map([
      ['r-del-1', Object.assign(new Room(), { id: 'r-del-1', isDeleted: true })],
      ['r-del-2', Object.assign(new Room(), { id: 'r-del-2', isDeleted: true })],
    ]);
    const repo = {
      lockDeletedByIds: async (ids: string[], manager: EntityManager) => {
        assert.ok(isActive() && manager === MANAGER);
        return ids.map((id) => deletedRows.get(id)).filter((r): r is Room => Boolean(r));
      },
      markRestored: async (ids: string[], manager: EntityManager) => {
        assert.ok(isActive() && manager === MANAGER);
        restoredBatches.push(ids);
      },
    } as unknown as RoomsRepository;
    const svc = new RoomsService(repo, tx);

    await assert.rejects(svc.restoreMany(['r-del-1', 'r-active', 'ghost']), (err: unknown) => {
      assert.ok(err instanceof ConflictException);
      const body = err.getResponse() as { errors: Array<{ field: string; message: string }> };
      assert.deepEqual(body.errors.map((e) => e.field), ['r-active', 'ghost']);
      assert.match(body.errors[0].message, /Không tìm thấy phòng trong mục đã xóa/);
      return true;
    });
    assert.deepEqual(restoredBatches, []);

    assert.deepEqual(await svc.restoreMany(['r-del-1', 'r-del-2']), { ids: ['r-del-1', 'r-del-2'] });
    assert.deepEqual(restoredBatches, [['r-del-1', 'r-del-2']]);
  });

  it('removeMany: ném lỗi khi markDeleted thất bại giữa transaction', async () => {
    const { tx } = makeTx();
    const repo = {
      lockActiveByIds: async () => [Object.assign(new Room(), { id: 'r1', name: 'A' })],
      countLiveExhibits: async () => new Map(),
      markDeleted: async () => { throw new Error('tx abort'); },
    } as unknown as RoomsRepository;
    const svc = new RoomsService(repo, tx);

    await assert.rejects(svc.removeMany(['r1']), /tx abort/);
  });
});
