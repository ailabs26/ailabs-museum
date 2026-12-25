import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PERMISSIONS } from '../../../common/constants/permissions.constant';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { ExhibitRevision, RevisionState } from '../../exhibits/entities/exhibit-revision.entity';
import { notificationsStub } from '../../notifications/tests/notifications.stub';
import { User } from '../../users/entities/user.entity';
import type { UserBrief, UsersRepository } from '../../users/repositories/users.repository';
import { PublicReportCategory } from '../dto/create-report.dto';
import { ContentReport, ContentReportStatus } from '../entities/content-report.entity';
import type { ContentReportsRepository } from '../repositories/content-reports.repository';
import { ContentReportsService } from '../services/content-reports.service';

const ACTOR: AuthUser = {
  id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
  email: 'admin@aura.local',
  displayName: 'Admin',
  roles: ['admin'],
  permissions: [],
};

const OTHER: UserBrief = {
  id: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
  email: 'mod@aura.local',
  displayName: 'Kiểm duyệt viên',
};

function makeReport(overrides: Partial<ContentReport> = {}): ContentReport {
  return Object.assign(new ContentReport(), {
    id: 'c1111111-1111-4111-8111-111111111111',
    exhibitId: 'e1111111-1111-4111-8111-111111111111',
    reportedRevisionId: null,
    category: 'wrong_info',
    message: 'Sai thông tin',
    status: ContentReportStatus.OPEN,
    assignedToId: null,
    assignedTo: null,
    resolution: null,
    createdAt: new Date('2026-10-10T00:00:00Z'),
    resolvedAt: null,
    ...overrides,
  });
}

describe('ContentReportsService — quy tắc phân công, đóng báo cáo và kiểm tra dữ liệu', () => {
  it('create: bỏ qua kiểm tra revision khi không truyền reportedRevisionId; từ chối revision sai hiện vật thì không lưu và không gửi thông báo', async () => {
    let revChecks = 0;
    let saves = 0;
    const notifier = notificationsStub();
    const repo = {
      exhibitExists: async () => true,
      revisionBelongsToExhibit: async () => {
        revChecks += 1;
        return false;
      },
      create: (data: Partial<ContentReport>) => makeReport(data),
      save: async (r: ContentReport) => {
        saves += 1;
        return r;
      },
      exhibitName: async () => 'Trống đồng',
    } as unknown as ContentReportsRepository;
    const svc = new ContentReportsService(repo, notifier, { findActiveWithPermission: async () => [] } as unknown as UsersRepository);

    const created = await svc.create({ exhibitId: 'e1', category: PublicReportCategory.OTHER, message: 'Góp ý' });
    assert.equal(revChecks, 0);
    assert.equal(saves, 1);
    assert.equal(created.reportedRevision, null);

    await assert.rejects(
      svc.create({ exhibitId: 'e1', reportedRevisionId: 'rev-khac', category: PublicReportCategory.WRONG_INFO, message: 'Sai' }),
      BadRequestException,
    );
    assert.equal(revChecks, 1);
    assert.equal(saves, 1, 'không được lưu báo cáo khi revision không thuộc hiện vật');
    assert.equal(notifier.calls.length, 1, 'không được gửi thông báo khi tạo báo cáo thất bại');
  });

  it('assignees hỏi đúng quyền REPORT_RESOLVE; tự tiếp nhận (bỏ trống hoặc trùng actor.id) không truy vấn danh sách assignees', async () => {
    const queriedPerms: string[] = [];
    const users = {
      findActiveWithPermission: async (perm: string) => {
        queriedPerms.push(perm);
        return [OTHER];
      },
    } as unknown as UsersRepository;
    const repo = {
      findDetail: async () => makeReport(),
      save: async (r: ContentReport) => r,
      exhibitName: async () => 'Trống đồng',
    } as unknown as ContentReportsRepository;
    const svc = new ContentReportsService(repo, notificationsStub(), users);

    assert.deepEqual(await svc.assignees(), [OTHER]);
    assert.deepEqual(queriedPerms, [PERMISSIONS.REPORT_RESOLVE]);

    queriedPerms.length = 0;
    await svc.assign('c1', ACTOR);
    await svc.assign('c1', ACTOR, ACTOR.id);
    assert.deepEqual(queriedPerms, [], 'tự tiếp nhận không cần kiểm tra lại quyền qua bảng users');
  });

  it('assign: 404 khi không tìm thấy; 409 khi báo cáo đã DISMISSED; lỗi 400 có mã invalid_assignee đúng cấu trúc', async () => {
    const users = { findActiveWithPermission: async () => [] } as unknown as UsersRepository;
    const missingSvc = new ContentReportsService(
      { findDetail: async () => null } as unknown as ContentReportsRepository,
      notificationsStub(),
      users,
    );
    await assert.rejects(missingSvc.assign('missing', ACTOR), NotFoundException);

    const dismissedSvc = new ContentReportsService(
      { findDetail: async () => makeReport({ status: ContentReportStatus.DISMISSED }) } as unknown as ContentReportsRepository,
      notificationsStub(),
      users,
    );
    await assert.rejects(dismissedSvc.assign('c1', ACTOR), ConflictException);

    const openSvc = new ContentReportsService(
      { findDetail: async () => makeReport({ status: ContentReportStatus.OPEN }) } as unknown as ContentReportsRepository,
      notificationsStub(),
      users,
    );
    await assert.rejects(openSvc.assign('c1', ACTOR, OTHER.id), (err: unknown) => {
      assert.ok(err instanceof BadRequestException);
      const body = err.getResponse() as { errors: Array<{ code: string; field: string }> };
      assert.equal(body.errors[0].code, 'invalid_assignee');
      assert.equal(body.errors[0].field, 'assigneeId');
      return true;
    });
  });

  it('resolve/dismiss: tự gán actor nếu báo cáo chưa có người nhận, nhưng giữ nguyên người nhận cũ nếu đã có; chặn đóng báo cáo đã RESOLVED hoặc thiếu (404)', async () => {
    const unassigned = makeReport({ status: ContentReportStatus.OPEN, assignedToId: null });
    const svc1 = new ContentReportsService(
      { findDetail: async () => unassigned, save: async (r: ContentReport) => r } as unknown as ContentReportsRepository,
      notificationsStub(),
      { findActiveWithPermission: async () => [] } as unknown as UsersRepository,
    );
    await svc1.resolve('c1', { resolution: 'Đã xử lý' }, ACTOR);
    assert.equal(unassigned.assignedToId, ACTOR.id);

    const assigned = makeReport({ status: ContentReportStatus.IN_PROGRESS, assignedToId: OTHER.id });
    const svc2 = new ContentReportsService(
      { findDetail: async () => assigned, save: async (r: ContentReport) => r } as unknown as ContentReportsRepository,
      notificationsStub(),
      { findActiveWithPermission: async () => [] } as unknown as UsersRepository,
    );
    const dismissed = await svc2.dismiss('c1', { resolution: 'Không đủ cơ sở' }, ACTOR);
    assert.equal(dismissed.status, ContentReportStatus.DISMISSED);
    assert.equal(assigned.assignedToId, OTHER.id, 'đóng báo cáo đã có người nhận không được ghi đè assignedToId');

    const alreadyResolved = new ContentReportsService(
      { findDetail: async () => makeReport({ status: ContentReportStatus.RESOLVED }) } as unknown as ContentReportsRepository,
      notificationsStub(),
      { findActiveWithPermission: async () => [] } as unknown as UsersRepository,
    );
    await assert.rejects(alreadyResolved.resolve('c1', { resolution: 'x' }, ACTOR), ConflictException);
    await assert.rejects(alreadyResolved.dismiss('c1', { resolution: 'x' }, ACTOR), ConflictException);

    const missing = new ContentReportsService(
      { findDetail: async () => null } as unknown as ContentReportsRepository,
      notificationsStub(),
      { findActiveWithPermission: async () => [] } as unknown as UsersRepository,
    );
    await assert.rejects(missing.resolve('x', { resolution: 'x' }, ACTOR), NotFoundException);
  });

  it('list và get ánh xạ đầy đủ reportedRevision, assignedTo và timestamp ISO', async () => {
    const report = makeReport({
      assignedTo: Object.assign(new User(), OTHER),
      reportedRevision: Object.assign(new ExhibitRevision(), {
        id: 'rev-1',
        revisionNo: 5,
        state: RevisionState.APPROVED,
        content: { name: 'Bình', description: 'Mô tả' },
      }),
      resolvedAt: new Date('2026-10-12T08:00:00Z'),
    });
    const repo = {
      list: async () => ({ items: [report], total: 1, page: 1, pageSize: 20 }),
      findDetail: async () => report,
    } as unknown as ContentReportsRepository;
    const svc = new ContentReportsService(repo, notificationsStub(), { findActiveWithPermission: async () => [] } as unknown as UsersRepository);

    const page = await svc.list({ page: 1, pageSize: 20 } as never);
    assert.equal(page.total, 1);
    assert.deepEqual(page.items[0].assignedTo, OTHER);
    assert.equal(page.items[0].reportedRevision?.revisionNo, 5);
    assert.equal(page.items[0].resolvedAt, '2026-10-12T08:00:00.000Z');
  });
});
