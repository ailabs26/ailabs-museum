import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiException } from '@/core/api/api-error';
import { http } from '@/core/api/http-client';
import { apiKeysService } from './apiKeys.service';
import { authService } from './auth.service';
import { exhibitsService } from './exhibits.service';
import { mediaService } from './media.service';
import { moderationService } from './moderation.service';
import { museumService } from './museum.service';
import { newsletterLocaleOf, newsletterService } from './newsletter.service';
import { notificationsService } from './notifications.service';
import { postsService, publicPostsService } from './posts.service';
import { reportCategoryLabel, reportsService } from './reports.service';
import { rolesService } from './roles.service';
import { roomsService } from './rooms.service';
import { statsService } from './stats.service';
import { translationsService } from './translations.service';
import { twoFactorService } from './twoFactor.service';
import { usersService } from './users.service';

const ID = 'a1111111-1111-4111-8111-111111111111';
const ROOM_ID = 'b1111111-1111-4111-8111-111111111111';
const NOW = '2026-12-23T00:00:00.000Z';
const USER = { id: ID, email: 'a@example.test', displayName: 'A', status: 'active', roles: ['editor'], createdAt: NOW, updatedAt: NOW };
const ROLE = { id: ID, code: 'editor', name: 'Biên tập', permissions: ['room:read'] };

interface Seen { method: string; url: string; params?: unknown; body?: unknown; config: InternalAxiosRequestConfig }
let seen: Seen[] = [];
let reply: { status?: number; body: unknown; headers?: Record<string, string> };
const originalAdapter = http.raw.defaults.adapter;
const envelope = (data: unknown, meta?: unknown) => ({ success: true, data, message: null, ...(meta ? { meta } : {}) });

beforeEach(() => {
  seen = [];
  reply = { body: envelope(null) };
  http.raw.defaults.adapter = async (config) => {
    seen.push({
      method: (config.method ?? 'get').toUpperCase(), url: config.url ?? '', params: config.params, config,
      body: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
    });
    const status = reply.status ?? 200;
    const response = { status, statusText: '', data: reply.body, headers: reply.headers ?? {}, config };
    if (status >= 400) throw new AxiosError(`HTTP ${status}`, 'ERR_BAD_RESPONSE', config, null, response);
    return response;
  };
});
afterEach(() => { http.raw.defaults.adapter = originalAdapter; });

/** [tên, gọi service, method, url, body mong đợi] — khóa hợp đồng đường dẫn/method với back-end. */
const CONTRACT: [string, () => Promise<unknown>, string, string, unknown?][] = [
  ['rooms.get', () => roomsService.get(ID), 'GET', `/admin/rooms/${ID}`],
  ['rooms.create', () => roomsService.create({ slug: 's', name: 'n' }), 'POST', '/admin/rooms', { slug: 's', name: 'n' }],
  ['rooms.update', () => roomsService.update(ID, { status: 'archived' }), 'PATCH', `/admin/rooms/${ID}`, { status: 'archived' }],
  ['rooms.remove', () => roomsService.remove(ID), 'DELETE', `/admin/rooms/${ID}`],
  ['rooms.removeMany', () => roomsService.removeMany([ID]), 'POST', '/admin/rooms/bulk-delete', { ids: [ID] }],
  ['rooms.restoreMany', () => roomsService.restoreMany([ID]), 'POST', '/admin/rooms/bulk-restore', { ids: [ID] }],
  ['exhibits.get', () => exhibitsService.get(ID), 'GET', `/admin/exhibits/${ID}`],
  ['exhibits.create', () => exhibitsService.create({ roomId: ROOM_ID }), 'POST', '/admin/exhibits', { roomId: ROOM_ID }],
  ['exhibits.update', () => exhibitsService.update(ID, { expectedVersion: 3 }), 'PATCH', `/admin/exhibits/${ID}`, { expectedVersion: 3 }],
  ['exhibits.submitReview', () => exhibitsService.submitReview(ID), 'POST', `/admin/exhibits/${ID}/submit-review`],
  ['exhibits.delete', () => exhibitsService.delete(ID), 'DELETE', `/admin/exhibits/${ID}`],
  ['exhibits.removeMany', () => exhibitsService.removeMany([ID]), 'POST', '/admin/exhibits/bulk-delete', { ids: [ID] }],
  ['exhibits.restoreMany', () => exhibitsService.restoreMany([ID]), 'POST', '/admin/exhibits/bulk-restore', { ids: [ID] }],
  ['exhibits.reorder', () => exhibitsService.reorder(ROOM_ID, [ID]), 'PUT', `/admin/exhibits/rooms/${ROOM_ID}/reorder`, { exhibitIds: [ID] }],
  ['media.get', () => mediaService.get(ID), 'GET', `/admin/media/${ID}`],
  ['media.update', () => mediaService.update(ID, { altText: null }), 'PATCH', `/admin/media/${ID}`, { altText: null }],
  ['media.delete', () => mediaService.delete(ID), 'DELETE', `/admin/media/${ID}`],
  ['media.removeMany', () => mediaService.removeMany([ID]), 'POST', '/admin/media/bulk-delete', { ids: [ID] }],
  ['media.restoreMany', () => mediaService.restoreMany([ID]), 'POST', '/admin/media/bulk-restore', { ids: [ID] }],
  ['moderation.getRevision', () => moderationService.getRevision(ID), 'GET', `/moderation/revisions/${ID}`],
  ['moderation.diff', () => moderationService.diff(ID), 'GET', `/moderation/revisions/${ID}/diff`],
  ['moderation.history', () => moderationService.history(ID), 'GET', `/exhibits/${ID}/revisions`],
  ['moderation.publish', () => moderationService.publish(ID, 2), 'POST', `/revisions/${ID}/publish`, { version: 2 }],
  ['moderation.reject', () => moderationService.reject(ID, 2, 'Sai'), 'POST', `/revisions/${ID}/reject`, { version: 2, reason: 'Sai' }],
  ['reports.get', () => reportsService.get(ID), 'GET', `/reports/${ID}`],
  ['reports.assign (tự nhận)', () => reportsService.assign(ID), 'POST', `/reports/${ID}/assign`, {}],
  ['reports.assign (giao)', () => reportsService.assign(ID, 'u2'), 'POST', `/reports/${ID}/assign`, { assigneeId: 'u2' }],
  ['reports.assignees', () => reportsService.assignees(), 'GET', '/reports/assignees'],
  ['reports.resolve', () => reportsService.resolve(ID, 'Đã sửa'), 'POST', `/reports/${ID}/resolve`, { resolution: 'Đã sửa' }],
  ['reports.dismiss', () => reportsService.dismiss(ID, 'Không đúng'), 'POST', `/reports/${ID}/dismiss`, { resolution: 'Không đúng' }],
  ['roles.create', () => rolesService.create({ code: 'c', name: 'n' }), 'POST', '/roles', { code: 'c', name: 'n' }],
  ['roles.update', () => rolesService.update(ID, 'n'), 'PATCH', `/roles/${ID}`, { name: 'n' }],
  ['roles.remove', () => rolesService.remove(ID), 'DELETE', `/roles/${ID}`],
  ['roles.removeMany', () => rolesService.removeMany([ID]), 'POST', '/roles/bulk-delete', { ids: [ID] }],
  ['roles.restoreMany', () => rolesService.restoreMany([ID]), 'POST', '/roles/bulk-restore', { ids: [ID] }],
  ['roles.getPermissions', () => rolesService.getPermissions(ID), 'GET', `/roles/${ID}/permissions`],
  ['roles.setPermissions', () => rolesService.setPermissions(ID, ['a:b']), 'PUT', `/roles/${ID}/permissions`, { permissions: ['a:b'] }],
  ['users.remove', () => usersService.remove(ID), 'DELETE', `/users/${ID}`],
  ['users.removeMany', () => usersService.removeMany([ID]), 'POST', '/users/bulk-delete', { ids: [ID] }],
  ['users.restoreMany', () => usersService.restoreMany([ID]), 'POST', '/users/bulk-restore', { ids: [ID] }],
  ['apiKeys.list', () => apiKeysService.list(), 'GET', '/partner-api-keys'],
  ['apiKeys.revoke', () => apiKeysService.revoke(ID), 'POST', `/partner-api-keys/${ID}/revoke`],
  ['apiKeys.remove', () => apiKeysService.remove(ID), 'DELETE', `/partner-api-keys/${ID}`],
  ['translations.stats', () => translationsService.stats(), 'GET', '/translations/stats'],
  ['translations.updateValues', () => translationsService.updateValues(ID, { en: 'x' }), 'PATCH', `/translations/${ID}`, { values: { en: 'x' } }],
  ['translations.remove', () => translationsService.remove(ID), 'DELETE', `/translations/${ID}`],
  ['newsletter.confirm', () => newsletterService.confirm('t'), 'POST', '/public/newsletter/confirm', { token: 't' }],
  ['newsletter.unsubscribe', () => newsletterService.unsubscribe('t'), 'POST', '/public/newsletter/unsubscribe', { token: 't' }],
  ['newsletter.stats', () => newsletterService.stats(), 'GET', '/newsletter/stats'],
  ['newsletter.sendDigest', () => newsletterService.sendDigest(), 'POST', '/newsletter/digest/send'],
  ['notifications.unreadCount', () => notificationsService.unreadCount(), 'GET', '/notifications/unread-count'],
  ['notifications.markRead', () => notificationsService.markRead(ID), 'PATCH', `/notifications/${ID}/read`],
  ['notifications.markAllRead', () => notificationsService.markAllRead(), 'POST', '/notifications/read-all'],
  ['notifications.remove', () => notificationsService.remove(ID), 'DELETE', `/notifications/${ID}`],
  ['twoFactor.status', () => twoFactorService.status(), 'GET', '/auth/2fa'],
  ['twoFactor.setup', () => twoFactorService.setup(), 'POST', '/auth/2fa/setup'],
  ['twoFactor.enable', () => twoFactorService.enable('123456'), 'POST', '/auth/2fa/enable', { code: '123456' }],
  ['twoFactor.regenerate', () => twoFactorService.regenerateRecoveryCodes('123456'), 'POST', '/auth/2fa/recovery-codes', { code: '123456' }],
  ['twoFactor.resetForUser', () => twoFactorService.resetForUser(ID), 'POST', `/users/${ID}/2fa/reset`],
  ['posts.counts', () => postsService.counts(), 'GET', '/posts/counts'],
  ['posts.get', () => postsService.get(ID), 'GET', `/posts/${ID}`],
  ['posts.create', () => postsService.create({ title: 't' }), 'POST', '/posts', { title: 't' }],
  ['posts.update', () => postsService.update(ID, { excerpt: null }), 'PATCH', `/posts/${ID}`, { excerpt: null }],
  ['posts.submit', () => postsService.submit(ID), 'POST', `/posts/${ID}/submit`],
  ['posts.publish', () => postsService.publish(ID), 'POST', `/posts/${ID}/publish`],
  ['posts.reject', () => postsService.reject(ID, 'Thiếu ảnh'), 'POST', `/posts/${ID}/reject`, { note: 'Thiếu ảnh' }],
  ['posts.unpublish', () => postsService.unpublish(ID), 'POST', `/posts/${ID}/unpublish`],
  ['posts.remove', () => postsService.remove(ID), 'DELETE', `/posts/${ID}`],
  ['posts.approveComment', () => postsService.approveComment(ID), 'POST', `/post-comments/${ID}/approve`],
  ['posts.rejectComment', () => postsService.rejectComment(ID), 'POST', `/post-comments/${ID}/reject`],
  ['posts.removeComment', () => postsService.removeComment(ID), 'DELETE', `/post-comments/${ID}`],
  ['publicPosts.like', () => publicPostsService.like('gom', 'v'), 'POST', '/public/posts/gom/like', { visitorId: 'v' }],
  ['publicPosts.view', () => publicPostsService.view('gom'), 'POST', '/public/posts/gom/view'],
  ['stats.overview', () => statsService.overview(), 'GET', '/admin/stats/overview'],
  ['stats.charts', () => statsService.charts(), 'GET', '/admin/stats/charts'],
  ['stats.storage', () => statsService.storage(), 'GET', '/admin/stats/storage'],
];

describe('Hợp đồng đường dẫn service ↔ back-end', () => {
  it.each(CONTRACT)('%s', async (_name, call, method, url, body) => {
    await call();
    expect(seen).toHaveLength(1);
    expect([seen[0].method, seen[0].url]).toEqual([method, url]);
    expect(seen[0].body).toEqual(body);
  });
});

describe('Danh sách phân trang', () => {
  it.each([
    ['rooms', () => roomsService.list({ page: 2, q: 'a' }), '/admin/rooms', { page: 2, q: 'a' }],
    ['exhibits', () => exhibitsService.list({ status: 'draft' }), '/admin/exhibits', { status: 'draft' }],
    ['media', () => mediaService.list({ kind: 'image' }), '/admin/media', { kind: 'image' }],
    ['moderation', () => moderationService.queue({ page: 2 }), '/moderation/queue', { page: 2 }],
    ['reports', () => reportsService.list({ status: 'open' }), '/reports', { status: 'open' }],
    ['notifications', () => notificationsService.list(2, 10), '/notifications', { page: 2, pageSize: 10 }],
    ['posts', () => postsService.list({ live: true }), '/posts', { live: true }],
    ['bình luận CMS', () => postsService.comments({ status: 'pending' }), '/post-comments', { status: 'pending' }],
    ['bài công khai', () => publicPostsService.list(), '/public/posts', { page: 1, pageSize: 13 }],
  ] as const)('%s: gửi đúng tham số, gộp data + meta', async (_name, call, url, params) => {
    reply = { body: envelope([{ id: ID }], { page: 2, pageSize: 10, total: 11 }) };
    expect(await call()).toEqual({ items: [{ id: ID }], page: 2, pageSize: 10, total: 11 });
    expect(seen[0]).toMatchObject({ method: 'GET', url, params });
  });

  it('thiếu meta/data → vẫn trả trang rỗng thay vì crash', async () => {
    reply = { body: { success: true, data: null, message: null } };
    expect(await roomsService.list({})).toEqual({ items: [], page: 1, pageSize: 0, total: 0 });
  });
});

describe('usersService / rolesService — kiểm tra phản hồi', () => {
  it('đọc danh sách và một tài khoản hợp lệ', async () => {
    reply = { body: envelope([USER], { page: 1, pageSize: 20, total: 1 }) };
    expect(await usersService.list({ q: 'a' })).toMatchObject({ total: 1, items: [{ id: ID }] });
    reply = { body: envelope(USER) };
    expect(await usersService.get(ID)).toMatchObject({ email: 'a@example.test' });
    expect(await usersService.create({ email: 'a', password: 'p', displayName: 'A' })).toMatchObject({ id: ID });
    expect(await usersService.update(ID, { status: 'disabled' })).toMatchObject({ id: ID });
    expect(await usersService.assignRoles(ID, ['r'])).toMatchObject({ id: ID });
    expect(await usersService.setRoles(ID, [])).toMatchObject({ id: ID });
    expect(await usersService.removeRole(ID, 'r')).toMatchObject({ id: ID });
    expect(seen.slice(-3).map((call) => `${call.method} ${call.url}`)).toEqual([
      `POST /users/${ID}/roles`, `PUT /users/${ID}/roles`, `DELETE /users/${ID}/roles/r`,
    ]);
  });

  it('trường thừa như passwordHash bị loại khỏi dữ liệu đưa vào UI', async () => {
    reply = { body: envelope({ ...USER, passwordHash: '$2a$secret' }) };
    expect(await usersService.get(ID)).not.toHaveProperty('passwordHash');
  });

  it.each([
    ['trạng thái lạ', { ...USER, status: 'banned' }], ['email sai', { ...USER, email: 'x' }], ['thiếu roles', { ...USER, roles: undefined }],
  ])('tài khoản %s → ApiException 502', async (_name, data) => {
    reply = { body: envelope(data) };
    await expect(usersService.get(ID)).rejects.toMatchObject({ name: 'ApiException', status: 502 });
  });

  it('vai trò: thùng rác chỉ gửi deleted khi cần; ma trận trả danh sách vai trò', async () => {
    reply = { body: envelope([ROLE]) };
    await rolesService.list();
    await rolesService.list(true);
    expect(seen.map((call) => call.params)).toEqual([undefined, { deleted: true }]);
    reply = { body: envelope({ roleIds: [ID], roles: [ROLE] }) };
    expect(await rolesService.setPermissionMatrix([{ roleId: ID, permissions: [] }])).toEqual([ROLE]);
    reply = { body: envelope([{ id: ID, code: 'room:read', description: null }]) };
    expect(await rolesService.listAllPermissions()).toHaveLength(1);
  });

  it('phản hồi hỏng ở mọi hàm có schema → 502, không lọt dữ liệu lạ vào UI', async () => {
    reply = { body: '<html>proxy error</html>' };
    for (const call of [
      () => usersService.list({}), () => rolesService.list(), () => rolesService.listAllPermissions(),
      () => rolesService.setPermissionMatrix([]), () => museumService.listRooms(), () => museumService.searchExhibits('a', 1),
    ]) await expect(call()).rejects.toMatchObject({ status: 502 });
  });
});

describe('museumService', () => {
  const room = { id: ROOM_ID, slug: 'phong-dong', name: 'Phòng Đồng', description: null };
  const model = {
    id: ID, storageKey: 'models/a.glb', sizeBytes: 8, checksumSha256: 'a'.repeat(64),
    url: `/rooms/phong-dong/exhibits/${ID}/model?version=${'a'.repeat(64)}`,
  };

  it('getRoom: phản hồi của phòng khác bị từ chối', async () => {
    reply = { body: envelope({ ...room, exhibits: [] }) };
    expect(await museumService.getRoom(room)).toMatchObject({ slug: 'phong-dong' });
    await expect(museumService.getRoom({ ...room, id: ID })).rejects.toMatchObject({ status: 502 });
  });

  it('getModelBinary: đủ byte thì trả, tải thiếu → lỗi; tiến độ không vượt 100%', async () => {
    const progress: number[] = [];
    reply = { body: new ArrayBuffer(8) };
    await expect(museumService.getModelBinary(model, new AbortController().signal, (ratio) => progress.push(ratio))).resolves.toHaveProperty('byteLength', 8);
    seen[0].config.onDownloadProgress?.({ loaded: 4 } as never);
    seen[0].config.onDownloadProgress?.({ loaded: 99 } as never);
    expect(progress).toEqual([0.5, 1]);
    reply = { body: new ArrayBuffer(7) };
    await expect(museumService.getModelBinary(model, new AbortController().signal, () => undefined)).rejects.toMatchObject({ status: 502 });
  });

  it('tìm kiếm gửi từ khóa qua params và gộp meta', async () => {
    reply = { body: envelope([{ id: ID, roomId: ROOM_ID, name: 'Trống', description: '' }], { page: 1, pageSize: 12, total: 1 }) };
    expect(await museumService.searchExhibits('trống & đồng', 1)).toMatchObject({ total: 1, items: [{ name: 'Trống' }] });
    expect(seen[0].params).toEqual({ q: 'trống & đồng', page: 1, pageSize: 12 });
  });

  it('exhibitLocation mã hóa id trong đường dẫn', async () => {
    reply = { body: envelope({ exhibitId: ID, roomSlug: 'r' }) };
    await museumService.exhibitLocation('../users');
    expect(seen[0].url).toBe('/public/exhibits/..%2Fusers/location');
  });
});

describe('Các hành vi riêng của service', () => {
  it('ẩn/hiện hiện vật: lý do được cắt khoảng trắng, lý do trắng không gửi', async () => {
    await moderationService.hide(ID, 1, '  vi phạm ');
    await moderationService.hide(ID, 1, '   ');
    await moderationService.unhide(ID, 1, ' ổn ');
    await moderationService.unhide(ID, 1);
    expect(seen.map((call) => call.body)).toEqual([{ version: 1, reason: 'vi phạm' }, { version: 1 }, { version: 1, reason: 'ổn' }, { version: 1 }]);
  });

  it('tạo API key tách khóa thô khỏi bản ghi (không lưu nhầm vào danh sách)', async () => {
    reply = { body: envelope({ id: ID, partnerName: 'P', plaintext: 'ak_live_raw' }) };
    const created = await apiKeysService.create({ partnerName: 'P', label: 'L', scopes: [], expiresInDays: null, rateLimitPerMinute: 60 });
    expect(created).toEqual({ plaintext: 'ak_live_raw', record: { id: ID, partnerName: 'P' } });
  });

  it('upload media: form có file + kind, tiến độ bỏ qua khi không biết tổng', async () => {
    const progress: number[] = [];
    await mediaService.upload(new File(['abc'], 'a.png'), { kind: 'image', onProgress: (ratio) => progress.push(ratio) });
    const form = seen[0].body as FormData;
    expect([(form.get('file') as File).name, form.get('kind'), seen[0].config.timeout]).toEqual(['a.png', 'image', 120_000]);
    seen[0].config.onUploadProgress?.({ loaded: 1 } as never);
    seen[0].config.onUploadProgress?.({ loaded: 1, total: 4 } as never);
    expect(progress).toEqual([0.25]);
  });

  it('nhập/xuất hiện vật: dryRun ở query, tên file từ header hoặc mặc định', async () => {
    await exhibitsService.importFile(new File(['x'], 'a.csv'), true);
    expect(seen[0]).toMatchObject({ method: 'POST', url: '/admin/exhibits/import', params: { dryRun: true } });
    reply = { body: new Blob(['x']), headers: { 'content-disposition': 'attachment; filename="hien-vat.csv"' } };
    expect((await exhibitsService.exportFile({ format: 'csv' })).filename).toBe('hien-vat.csv');
    reply = { body: new Blob(['x']) };
    expect((await exhibitsService.exportFile({ format: 'json' })).filename).toBe('exhibits.json');
  });

  it('slug bài viết được mã hóa; visitorId chỉ gửi khi có', async () => {
    await publicPostsService.get('a/b');
    await publicPostsService.get('a', 'v1');
    expect(seen.map((call) => [call.url, call.params])).toEqual([['/public/posts/a%2Fb', undefined], ['/public/posts/a', { visitorId: 'v1' }]]);
  });

  it('ngôn ngữ bản tin: chỉ vi/en; nhãn loại báo cáo lạ giữ nguyên mã', () => {
    expect(['vi', 'en', 'fr', 'ja'].map(newsletterLocaleOf)).toEqual(['vi', 'en', 'en', 'en']);
    expect(reportCategoryLabel('typo')).toBe('Lỗi chính tả');
    expect(reportCategoryLabel('la')).toBe('la');
  });

  it('lỗi HTTP có envelope → ApiException giữ thông điệp và lỗi theo trường', async () => {
    reply = { status: 422, body: { success: false, data: null, message: 'Không hợp lệ', errors: [{ field: 'slug', message: 'Trùng' }] } };
    const error = await roomsService.create({ slug: 's', name: 'n' }).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiException);
    expect((error as ApiException).fieldErrors).toEqual({ slug: 'Trùng' });
  });
});

describe('authService', () => {
  const authUser = { id: ID, email: 'a@example.test', displayName: 'A', roles: [], permissions: [] };

  it('đăng nhập: có phiên ngay hoặc cần 2FA; phản hồi thiếu token → 502', async () => {
    reply = { body: envelope({ accessToken: 't', user: authUser }) };
    expect(await authService.login({ email: 'a', password: 'p' })).toMatchObject({ accessToken: 't' });
    reply = { body: envelope({ mfaRequired: true, mfaToken: 'm' }) };
    expect(await authService.login({ email: 'a', password: 'p' })).toEqual({ mfaRequired: true, mfaToken: 'm' });
    reply = { body: envelope({ user: authUser }) };
    await expect(authService.login({ email: 'a', password: 'p' })).rejects.toMatchObject({ status: 502 });
  });

  it('đăng xuất đợi refresh đang chạy xong rồi mới gọi /auth/logout', async () => {
    const order: string[] = [];
    const wait = vi.spyOn(http, 'waitForRefresh').mockImplementation(async () => { order.push(`wait:${seen.length}`); });
    await authService.logout();
    expect(order).toEqual(['wait:0']);
    expect(seen[0].url).toBe('/auth/logout');
    wait.mockRestore();
  });

  it('hồ sơ, phiên, thu hồi, đổi mật khẩu gọi đúng endpoint', async () => {
    reply = { body: envelope(authUser) };
    await authService.me();
    await authService.updateProfile({ displayName: 'B' });
    reply = { body: envelope([]) };
    expect(await authService.sessions()).toEqual([]);
    reply = { body: envelope(null) };
    await authService.revokeSession('f1');
    reply = { body: envelope({ id: ID }) };
    await authService.revokeOtherSessions();
    await authService.changePassword({ currentPassword: 'a', newPassword: 'b' });
    await authService.logoutAll();
    expect(seen.map((call) => `${call.method} ${call.url}`)).toEqual([
      'GET /auth/me', 'PATCH /auth/me', 'GET /auth/sessions', 'DELETE /auth/sessions/f1',
      'POST /auth/sessions/revoke-others', 'POST /auth/change-password', 'POST /auth/logout-all',
    ]);
  });
});
