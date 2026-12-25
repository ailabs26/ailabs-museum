import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PERMISSIONS } from '../../../common/constants/permissions.constant';
import type { UsersRepository } from '../../users/repositories/users.repository';
import { Notification, NotificationType } from '../entities/notification.entity';
import type { NotificationsRepository } from '../repositories/notifications.repository';
import { NotificationsService } from '../services/notifications.service';

describe('NotificationsService — quy tắc biên sở hữu, người nhận và chịu lỗi', () => {
  it('markRead và remove truyền đúng cặp (userId, id) khi thuộc sở hữu người dùng', async () => {
    const markCalls: Array<[string, string]> = [];
    const deleteCalls: Array<[string, string]> = [];
    const repo = {
      markRead: async (userId: string, id: string) => {
        markCalls.push([userId, id]);
        return true;
      },
      deleteOwn: async (userId: string, id: string) => {
        deleteCalls.push([userId, id]);
        return true;
      },
    } as unknown as NotificationsRepository;
    const svc = new NotificationsService(repo, { findActiveWithPermission: async () => [] } as unknown as UsersRepository);

    await svc.markRead('u-1', 'n-9');
    await svc.remove('u-1', 'n-9');
    assert.deepEqual(markCalls, [['u-1', 'n-9']]);
    assert.deepEqual(deleteCalls, [['u-1', 'n-9']]);
  });

  it('lỗi ở tầng users.findActiveWithPermission cũng được nuốt an toàn trong safely()', async () => {
    let insertCalled = false;
    const repo = {
      insertMany: async () => { insertCalled = true; },
    } as unknown as NotificationsRepository;
    const users = {
      findActiveWithPermission: async () => { throw new Error('users repo down'); },
    } as unknown as UsersRepository;
    const svc = new NotificationsService(repo, users);

    await assert.doesNotReject(svc.revisionSubmitted({ exhibitName: 'Bình', actorId: 'u-1' }));
    await assert.doesNotReject(svc.reportCreated({ exhibitName: 'Bình', message: 'Sai' }));
    assert.equal(insertCalled, false);
  });

  it('revisionSubmitted chỉ có chính tác giả giữ quyền duyệt → chèn mảng rỗng; revisionReviewed tự từ chối không gửi; duyệt kèm reason vẫn để body null', async () => {
    const batches: Partial<Notification>[][] = [];
    const repo = {
      insertMany: async (rows: Partial<Notification>[]) => { batches.push(rows); },
    } as unknown as NotificationsRepository;
    const users = {
      findActiveWithPermission: async (perm: string) => {
        assert.equal(perm, PERMISSIONS.REVISION_PUBLISH);
        return [{ id: 'actor-only', email: 'a@x.vn', displayName: 'A' }];
      },
    } as unknown as UsersRepository;
    const svc = new NotificationsService(repo, users);

    await svc.revisionSubmitted({ exhibitName: 'Trống', actorId: 'actor-only' });
    await svc.revisionReviewed({ approved: false, exhibitName: 'Trống', authorId: 'same', reviewerId: 'same', reason: 'Tự sửa' });
    await svc.revisionReviewed({ approved: true, exhibitName: 'Trống', authorId: 'a1', reviewerId: 'r1', reason: 'Ghi chú thừa' });
    await svc.revisionReviewed({ approved: false, exhibitName: 'Trống', authorId: 'a1', reviewerId: 'r1' });

    assert.deepEqual(batches[0], []);
    assert.deepEqual(batches[1], []);
    assert.equal(batches[2][0].type, NotificationType.REVISION_APPROVED);
    assert.equal(batches[2][0].body, null, 'bản đã duyệt không bao giờ gắn lý do từ chối vào body');
    assert.equal(batches[3][0].type, NotificationType.REVISION_REJECTED);
    assert.equal(batches[3][0].body, null);
  });

  it('cắt tiêu đề đúng biên 200 ký tự: 200 ký tự giữ nguyên không thêm "…", 201 ký tự cắt còn 199 + "…"', async () => {
    const inserted: Partial<Notification>[] = [];
    const repo = { insertMany: async (rows: Partial<Notification>[]) => { inserted.push(...rows); } } as unknown as NotificationsRepository;
    const users = {
      findActiveWithPermission: async () => [{ id: 'm1', email: 'm@x.vn', displayName: 'M' }],
    } as unknown as UsersRepository;
    const svc = new NotificationsService(repo, users);

    const prefix = 'Bản nội dung mới chờ duyệt: ';
    const exact200Name = 'X'.repeat(200 - prefix.length);
    const over200Name = 'Y'.repeat(201 - prefix.length);

    await svc.revisionSubmitted({ exhibitName: exact200Name, actorId: 'u' });
    await svc.revisionSubmitted({ exhibitName: over200Name, actorId: 'u' });

    assert.equal(inserted[0].title!.length, 200);
    assert.equal(inserted[0].title!.endsWith('…'), false);
    assert.equal(inserted[1].title!.length, 200);
    assert.equal(inserted[1].title!.endsWith('…'), true);
  });
});
