import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConflictException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { TransactionManager } from '../../../common/database/transaction.manager';
import { Room, RoomStatus } from '../../rooms/entities/room.entity';
import { RoomsRepository } from '../../rooms/repositories/rooms.repository';
import { MediaReferenceValidator } from '../../media/services/media-reference.validator';
import { testMediaUrlService } from '../../media/tests/media-test-doubles';
import { notificationsStub } from '../../notifications/tests/notifications.stub';
import { UpdateExhibitDto } from '../dto/update-exhibit.dto';
import { Exhibit, ExhibitVisibility } from '../entities/exhibit.entity';
import { ExhibitRevision, ExhibitRevisionContent, RevisionState } from '../entities/exhibit-revision.entity';
import { ExhibitsRepository } from '../repositories/exhibits.repository';
import { ExhibitsService } from '../services/exhibits.service';
import { RevisionPublishGate } from '../services/revision-publish.gate';
import { SITEMAP_MAX_URLS } from '../utils/sitemap-xml';

function makeExhibit(id: string, roomId: string, overrides: Partial<Exhibit> = {}): Exhibit {
  return Object.assign(new Exhibit(), {
    id,
    roomId,
    displayOrder: 1,
    visibility: ExhibitVisibility.HIDDEN,
    publishedRevisionId: null,
    publishedRevision: null,
    version: 1,
    isDeleted: false,
    deletedAt: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-02T00:00:00Z'),
    revisions: [],
    ...overrides,
  });
}

function makeRevision(id: string, exhibitId: string, overrides: Partial<ExhibitRevision> = {}): ExhibitRevision {
  return Object.assign(new ExhibitRevision(), {
    id,
    exhibitId,
    revisionNo: 1,
    state: RevisionState.DRAFT,
    content: {
      name: { vi: 'Hiện vật', en: 'Exhibit' },
      description: { vi: 'Mô tả', en: 'Desc' },
      position: { x: 1, y: 0, z: 2 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      placeholderShape: 'box',
      placeholderColor: '#8b7355',
    } as unknown as ExhibitRevisionContent,
    hotspots: [],
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  });
}

function makeRoom(id: string, slug: string, name: string, overrides: Partial<Room> = {}): Room {
  return Object.assign(new Room(), {
    id,
    slug,
    name,
    status: RoomStatus.ACTIVE,
    isDeleted: false,
    updatedAt: new Date('2026-02-01T00:00:00Z'),
    ...overrides,
  });
}

describe('ExhibitsService — khôi phục thùng rác, chống deadlock, chuyển phòng công khai và sitemap', () => {
  it('restoreMany: khóa hiện vật theo thứ tự ID tăng dần, khóa FOR SHARE phòng và xếp thứ tự hiển thị tăng dần theo từng phòng', async () => {
    const deleted = new Map<string, Exhibit>([
      ['ex-c', makeExhibit('ex-c', 'room-1', { isDeleted: true })],
      ['ex-a', makeExhibit('ex-a', 'room-1', { isDeleted: true })],
      ['ex-b', makeExhibit('ex-b', 'room-2', { isDeleted: true })],
    ]);
    const rooms = new Map<string, Room>([
      ['room-1', makeRoom('room-1', 'r1', 'Phòng 1')],
      ['room-2', makeRoom('room-2', 'r2', 'Phòng 2')],
    ]);
    const lockOrder: string[] = [];
    const roomLocks: string[] = [];
    const restored: Array<{ id: string; order: number }> = [];
    let maxQueries = 0;

    const exhibitsRepo = {
      lockDeletedById: async (id: string) => {
        lockOrder.push(id);
        return deleted.get(id) ?? null;
      },
      maxDisplayOrder: async (roomId: string) => {
        maxQueries++;
        return roomId === 'room-1' ? 5 : 0;
      },
      markRestored: async (id: string, order: number) => {
        restored.push({ id, order });
      },
    } as unknown as ExhibitsRepository;

    const roomsRepo = {
      lockForShare: async (id: string) => {
        roomLocks.push(id);
        return rooms.get(id) ?? null;
      },
    } as unknown as RoomsRepository;

    const tx = { run: <T>(work: (m: EntityManager) => Promise<T>) => work({} as EntityManager) } as TransactionManager;
    const service = new ExhibitsService(
      exhibitsRepo,
      roomsRepo,
      tx,
      { assertAttachable: async () => undefined } as unknown as MediaReferenceValidator,
      { assertPublishable: async () => undefined, assertSlotFree: async () => undefined } as unknown as RevisionPublishGate,
      testMediaUrlService(),
      notificationsStub(),
    );

    const res = await service.restoreMany(['ex-c', 'ex-a', 'ex-b']);
    assert.deepEqual(res, { ids: ['ex-c', 'ex-a', 'ex-b'] });
    assert.deepEqual(lockOrder, ['ex-a', 'ex-b', 'ex-c'], 'khóa theo thứ tự ID tăng dần để tránh deadlock');
    assert.deepEqual(roomLocks, ['room-1', 'room-2', 'room-1']);
    assert.equal(maxQueries, 2, 'mỗi phòng chỉ hỏi maxDisplayOrder 1 lần rồi tự cộng dồn');
    assert.deepEqual(restored, [
      { id: 'ex-a', order: 6 },
      { id: 'ex-b', order: 1 },
      { id: 'ex-c', order: 7 },
    ]);
  });

  it('restoreMany: chặn tất cả hoặc không khi phòng đã xóa hoặc hiện vật không còn trong thùng rác', async () => {
    const deleted = new Map<string, Exhibit>([
      ['ex-ok', makeExhibit('ex-ok', 'room-ok', { isDeleted: true })],
      ['ex-bad-room', makeExhibit('ex-bad-room', 'room-del', { isDeleted: true })],
    ]);
    const rooms = new Map<string, Room>([
      ['room-ok', makeRoom('room-ok', 'ok', 'Phòng Đang Mở')],
      ['room-del', makeRoom('room-del', 'del', 'Phòng Đã Xóa', { isDeleted: true })],
    ]);
    let markRestoredCalled = false;

    const exhibitsRepo = {
      lockDeletedById: async (id: string) => deleted.get(id) ?? null,
      maxDisplayOrder: async () => 0,
      markRestored: async () => { markRestoredCalled = true; },
    } as unknown as ExhibitsRepository;
    const roomsRepo = { lockForShare: async (id: string) => rooms.get(id) ?? null } as unknown as RoomsRepository;
    const tx = { run: <T>(work: (m: EntityManager) => Promise<T>) => work({} as EntityManager) } as TransactionManager;
    const service = new ExhibitsService(exhibitsRepo, roomsRepo, tx, {} as never, {} as never, testMediaUrlService(), notificationsStub());

    await assert.rejects(
      service.restoreMany(['ex-ok', 'ex-bad-room', 'ghost']),
      (err: unknown) => {
        assert.ok(err instanceof ConflictException);
        const body = err.getResponse() as { errors: Array<{ field: string; message: string }> };
        assert.deepEqual(body.errors.map((e) => e.field), ['ex-bad-room', 'ghost']);
        assert.match(body.errors[0].message, /Phòng "Phòng Đã Xóa" đã bị xóa/);
        assert.match(body.errors[1].message, /Không tìm thấy hiện vật trong mục đã xóa/);
        return true;
      },
    );
    assert.equal(markRestoredCalled, false);
  });

  it('removeMany: khóa hiện vật theo thứ tự ID tăng dần; nếu có 1 ID không tồn tại thì chặn cả lô', async () => {
    const lockOrder: string[] = [];
    let marked = false;
    const exhibitsRepo = {
      findForUpdate: async (id: string) => {
        lockOrder.push(id);
        return id === 'ex-a' ? makeExhibit('ex-a', 'room-1') : null;
      },
      findRevisionsForDeletion: async () => [],
      hasReportReferences: async () => false,
      isReportReferenceConflict: () => false,
      markDeleted: async () => { marked = true; },
    } as unknown as ExhibitsRepository;
    const tx = { run: <T>(work: (m: EntityManager) => Promise<T>) => work({} as EntityManager) } as TransactionManager;
    const service = new ExhibitsService(exhibitsRepo, {} as never, tx, {} as never, {} as never, testMediaUrlService(), notificationsStub());

    await assert.rejects(service.removeMany(['ex-z', 'ex-a']), ConflictException);
    assert.deepEqual(lockOrder, ['ex-a', 'ex-z']);
    assert.equal(marked, false);
  });

  it('updateExhibitDraft: chuyển phòng hiện vật đang công khai kiểm tra bục trống bằng tọa độ bản published; bản nháp ẩn không kiểm bục', async () => {
    const slotChecks: Array<{ exhibitId: string; roomId: string; position: unknown }> = [];
    const pubPos = { x: 4, y: 0, z: -2 };
    const pubRev = makeRevision('rev-pub', 'ex-1', {
      state: RevisionState.APPROVED,
      content: { name: { vi: 'A' }, description: { vi: 'B' }, position: pubPos } as unknown as ExhibitRevisionContent,
    });
    let exhibit = makeExhibit('ex-1', 'room-1', {
      visibility: ExhibitVisibility.VISIBLE,
      publishedRevisionId: pubRev.id,
      publishedRevision: pubRev,
      version: 2,
    });
    let savedCount = 0;

    const exhibitsRepo = {
      findAdminDetailById: async () => exhibit,
      findActiveRevision: async () => pubRev,
      findForUpdate: async () => exhibit,
      findLatestRevisionNo: async () => 1,
      save: async (e: Exhibit) => { savedCount++; return e; },
      saveRevision: async (r: ExhibitRevision) => r,
    } as unknown as ExhibitsRepository;
    const roomsRepo = { findById: async (id: string) => makeRoom(id, 'r2', 'Phòng 2') } as unknown as RoomsRepository;
    let slotError: Error | null = new ConflictException('Bục đã có hiện vật');
    const gate = {
      assertSlotFree: async (target: { exhibitId: string; roomId: string; position: unknown }) => {
        slotChecks.push(target);
        if (slotError) throw slotError;
      },
    } as unknown as RevisionPublishGate;
    const tx = { run: <T>(work: (m: EntityManager) => Promise<T>) => work({} as EntityManager) } as TransactionManager;
    const service = new ExhibitsService(
      exhibitsRepo,
      roomsRepo,
      tx,
      { assertAttachable: async () => undefined } as unknown as MediaReferenceValidator,
      gate,
      testMediaUrlService(),
      notificationsStub(),
    );

    const dto = Object.assign(new UpdateExhibitDto(), { expectedVersion: 2, roomId: 'room-2' });
    await assert.rejects(service.updateExhibitDraft('ex-1', dto, { id: 'u1' }), ConflictException);
    assert.deepEqual(slotChecks, [{ exhibitId: 'ex-1', roomId: 'room-2', position: pubPos }]);
    assert.equal(savedCount, 0);

    // Nếu hiện vật đang ẩn thì không gọi assertSlotFree khi đổi phòng.
    slotChecks.length = 0;
    slotError = null;
    exhibit = makeExhibit('ex-1', 'room-1', {
      visibility: ExhibitVisibility.HIDDEN,
      publishedRevisionId: null,
      publishedRevision: null,
      version: 2,
    });
    await service.updateExhibitDraft('ex-1', dto, { id: 'u1' });
    assert.deepEqual(slotChecks, []);
    assert.equal(savedCount, 1);
  });

  it('sitemapXml truyền đúng giới hạn còn lại sau trang tĩnh + phòng và xuất đủ URL phòng, hiện vật đã mã hóa', async () => {
    let passedLimit = 0;
    const roomsRepo = {
      findPublicRooms: async () => [makeRoom('r1', 'phong gom', 'Phòng Gốm')],
    } as unknown as RoomsRepository;
    const exhibitsRepo = {
      findPublicSitemapEntries: async (limit: number) => {
        passedLimit = limit;
        return [{ roomSlug: 'phong gom', exhibitId: 'ex-1', publishedAt: new Date('2026-03-01T00:00:00Z') }];
      },
    } as unknown as ExhibitsRepository;
    const service = new ExhibitsService(exhibitsRepo, roomsRepo, {} as never, {} as never, {} as never, testMediaUrlService(), notificationsStub());

    const xml = await service.sitemapXml('https://aura.example');
    assert.equal(passedLimit, SITEMAP_MAX_URLS - 3 - 1);
    assert.ok(xml.includes('https://aura.example/collection?room=phong%20gom'));
    assert.ok(xml.includes('https://aura.example/collection/phong%20gom/exhibits/ex-1'));
  });

  it('searchAdminExhibits gắn deletedAt khi xem thùng rác (deleted=true)', async () => {
    const deletedAt = new Date('2026-04-01T00:00:00Z');
    const ex = makeExhibit('ex-del', 'room-1', { isDeleted: true, deletedAt });
    const rev = makeRevision('rev-1', 'ex-del');
    const exhibitsRepo = {
      searchAdminExhibits: async () => ({ items: [ex], total: 1, page: 1, pageSize: 15 }),
      findLatestRevisionsByExhibitIds: async () => new Map([['ex-del', rev]]),
    } as unknown as ExhibitsRepository;
    const service = new ExhibitsService(exhibitsRepo, {} as never, {} as never, {} as never, {} as never, testMediaUrlService(), notificationsStub());

    const res = await service.searchAdminExhibits({ page: 1, pageSize: 15, deleted: true } as never);
    assert.deepEqual((res.items[0] as { deletedAt: Date | null }).deletedAt, deletedAt);
  });
});
