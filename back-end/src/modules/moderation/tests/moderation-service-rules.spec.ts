import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConflictException, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { TransactionManager } from '../../../common/database/transaction.manager';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { ExhibitRevision, RevisionState } from '../../exhibits/entities/exhibit-revision.entity';
import { Exhibit, ExhibitVisibility } from '../../exhibits/entities/exhibit.entity';
import type { RevisionPublishGate } from '../../exhibits/services/revision-publish.gate';
import { notificationsStub } from '../../notifications/tests/notifications.stub';
import { User } from '../../users/entities/user.entity';
import type { ModerationRepository } from '../repositories/moderation.repository';
import { ModerationService } from '../services/moderation.service';

const ACTOR: AuthUser = {
  id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
  email: 'mod@aura.local',
  displayName: 'Mod',
  roles: ['moderator'],
  permissions: [],
};

const passGate = {
  assertPublishable: () => Promise.resolve(),
  assertSlotFree: () => Promise.resolve(),
} as unknown as RevisionPublishGate;

function makeExhibit(overrides: Partial<Exhibit> = {}): Exhibit {
  return Object.assign(new Exhibit(), {
    id: 'e1111111-1111-4111-8111-111111111111',
    roomId: 'r1111111-1111-4111-8111-111111111111',
    version: 3,
    visibility: ExhibitVisibility.VISIBLE,
    publishedRevisionId: null,
    isDeleted: false,
    ...overrides,
  });
}

function makeRevision(overrides: Partial<ExhibitRevision> = {}): ExhibitRevision {
  return Object.assign(new ExhibitRevision(), {
    id: 'd1111111-1111-4111-8111-111111111111',
    exhibitId: 'e1111111-1111-4111-8111-111111111111',
    revisionNo: 2,
    state: RevisionState.IN_REVIEW,
    content: { name: 'A', description: 'desc', position: { x: 1, y: 2, z: 3 }, placeholderShape: 'box', placeholderColor: '#fff' },
    createdById: 'author-1',
    createdBy: Object.assign(new User(), { id: 'author-1', email: 'a@x.vn', displayName: 'Tác giả' }),
    reviewedBy: null,
    reason: null,
    createdAt: new Date('2026-10-10T00:00:00Z'),
    reviewedAt: null,
    exhibit: makeExhibit(),
    ...overrides,
  });
}

function txWith(updateImpl: (entity: unknown, where: Record<string, unknown>, patch: Record<string, unknown>) => Promise<{ affected: number }>): TransactionManager {
  const manager = { update: updateImpl } as unknown as EntityManager;
  return { run: (work: (m: EntityManager) => unknown) => work(manager) } as unknown as TransactionManager;
}

describe('ModerationService — quy tắc hàng chờ, diff, xung đột race và rollback', () => {
  it('queue, history và getRevision ánh xạ đầy đủ metadata; getRevision/diff trả 404 khi không tìm thấy', async () => {
    const rev = makeRevision({
      reviewedBy: Object.assign(new User(), { id: 'mod-1', email: 'm@x.vn', displayName: 'Duyệt viên' }),
      reviewedAt: new Date('2026-10-11T05:00:00Z'),
    });
    const repo = {
      queue: async () => ({ items: [rev], total: 1, page: 2, pageSize: 10 }),
      findHistory: async () => [rev],
      findDetail: async (id: string) => (id === rev.id ? rev : null),
      findForDiff: async () => null,
    } as unknown as ModerationRepository;
    const svc = new ModerationService(repo, txWith(async () => ({ affected: 1 })), passGate, notificationsStub());

    const queued = await svc.queue({ page: 2, pageSize: 10 } as never);
    assert.equal(queued.total, 1);
    assert.equal(queued.page, 2);
    assert.equal(queued.items[0].createdBy?.displayName, 'Tác giả');
    assert.equal(queued.items[0].reviewedBy?.email, 'm@x.vn');
    assert.equal(queued.items[0].reviewedAt, '2026-10-11T05:00:00.000Z');

    const hist = await svc.history(rev.exhibitId);
    assert.equal(hist.length, 1);
    assert.equal((await svc.getRevision(rev.id)).id, rev.id);

    await assert.rejects(svc.getRevision('missing'), NotFoundException);
    await assert.rejects(svc.diff('missing'), NotFoundException);
  });

  it('diff: so sánh position, placeholderShape, placeholderColor và ghi nhận publishedRevisionNo', async () => {
    const published = makeRevision({
      id: 'rev-1',
      revisionNo: 1,
      state: RevisionState.APPROVED,
      content: { name: 'A', description: 'd', position: { x: 0, y: 0, z: 0 }, placeholderShape: 'box', placeholderColor: '#111' },
    });
    const exhibit = makeExhibit({ publishedRevisionId: 'rev-1' });
    exhibit.publishedRevision = published;
    const target = makeRevision({
      revisionNo: 4,
      exhibit,
      content: { name: 'A', description: 'd', position: { x: 1, y: 2, z: 3 }, placeholderShape: 'box', placeholderColor: '#222' },
    });
    const repo = { findForDiff: async () => target } as unknown as ModerationRepository;
    const svc = new ModerationService(repo, txWith(async () => ({ affected: 1 })), passGate, notificationsStub());

    const res = await svc.diff(target.id);
    assert.equal(res.publishedRevisionNo, 1);
    assert.equal(res.targetRevisionNo, 4);
    const byField = Object.fromEntries(res.fields.map((f) => [f.field, f]));
    assert.deepEqual([byField.position.oldValue, byField.position.newValue, byField.position.changed], ['0, 0, 0', '1, 2, 3', true]);
    assert.deepEqual([byField.placeholderShape.oldValue, byField.placeholderShape.newValue, byField.placeholderShape.changed], ['box', 'box', false]);
    assert.deepEqual([byField.placeholderColor.oldValue, byField.placeholderColor.newValue, byField.placeholderColor.changed], ['#111', '#222', true]);
  });

  it('reject: 404 khi thiếu revision; 409 khi sai trạng thái, thiếu exhibit, hoặc mất trạng thái in_review giữa chừng (race) và không gửi thông báo', async () => {
    const notifier = notificationsStub();
    const repoMissing = { findDetail: async () => null } as unknown as ModerationRepository;
    await assert.rejects(
      new ModerationService(repoMissing, txWith(async () => ({ affected: 1 })), passGate, notifier).reject('x', { version: 3, reason: 'r' }, ACTOR),
      NotFoundException,
    );

    const draftRev = makeRevision({ state: RevisionState.DRAFT });
    await assert.rejects(
      new ModerationService({ findDetail: async () => draftRev } as unknown as ModerationRepository, txWith(async () => ({ affected: 1 })), passGate, notifier)
        .reject(draftRev.id, { version: 3, reason: 'r' }, ACTOR),
      /không ở trạng thái chờ duyệt/,
    );

    const noExhibitRev = makeRevision({ exhibit: undefined as unknown as Exhibit });
    await assert.rejects(
      new ModerationService({ findDetail: async () => noExhibitRev } as unknown as ModerationRepository, txWith(async () => ({ affected: 1 })), passGate, notifier)
        .reject(noExhibitRev.id, { version: 3, reason: 'r' }, ACTOR),
      ConflictException,
    );

    // Pre-check version khớp, nhưng cập nhật nguyên tử theo state=IN_REVIEW trả affected=0 (người khác vừa duyệt/từ chối trước).
    const racingRev = makeRevision({ state: RevisionState.IN_REVIEW, exhibit: makeExhibit({ version: 3 }) });
    const raceSvc = new ModerationService(
      { findDetail: async () => racingRev } as unknown as ModerationRepository,
      txWith(async (_entity, where) => {
        assert.equal(where.state, RevisionState.IN_REVIEW);
        return { affected: 0 };
      }),
      passGate,
      notifier,
    );
    await assert.rejects(raceSvc.reject(racingRev.id, { version: 3, reason: 'r' }, ACTOR), ConflictException);
    assert.deepEqual(notifier.calls, []);
  });

  it('publish: lỗi giữa transaction (cập nhật ExhibitRevision thất bại) → ném lỗi và không gửi thông báo đã duyệt', async () => {
    const rev = makeRevision();
    const notifier = notificationsStub();
    const tx = txWith(async (entity) => {
      if (entity === ExhibitRevision) throw new Error('revision update failed');
      return { affected: 1 };
    });
    const svc = new ModerationService({ findDetail: async () => rev } as unknown as ModerationRepository, tx, passGate, notifier);

    await assert.rejects(svc.publish(rev.id, { version: 3 }, ACTOR), /revision update failed/);
    assert.deepEqual(notifier.calls, []);
  });

  it('unhide khi hiện vật chưa từng xuất bản (publishedRevisionId = null): bỏ qua kiểm bục; WHERE luôn khóa isDeleted = false', async () => {
    const exhibit = makeExhibit({ visibility: ExhibitVisibility.HIDDEN, publishedRevisionId: null });
    let findDetailCalled = false;
    let slotCheckCalled = false;
    const capturedWheres: Record<string, unknown>[] = [];
    const repo = {
      findExhibit: async () => exhibit,
      findDetail: async () => {
        findDetailCalled = true;
        return null;
      },
    } as unknown as ModerationRepository;
    const gate = {
      assertSlotFree: async () => { slotCheckCalled = true; },
    } as unknown as RevisionPublishGate;
    const tx = txWith(async (_entity, where) => {
      capturedWheres.push(where);
      return { affected: 1 };
    });

    const svc = new ModerationService(repo, tx, gate, notificationsStub());
    await svc.unhide(exhibit.id, { version: 3 });

    assert.equal(findDetailCalled, false);
    assert.equal(slotCheckCalled, false);
    assert.deepEqual(capturedWheres, [{ id: exhibit.id, version: 3, isDeleted: false }]);
  });
});
