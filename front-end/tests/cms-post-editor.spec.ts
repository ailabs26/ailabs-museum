import { expect, test, type Page } from '@playwright/test';
import { installCmsSession } from './fixtures/cmsSession';
import { fulfillMuseum } from './fixtures/museumApi';
import { envelope } from './fixtures/museumContent';
import type { AdminPost } from '../src/services/posts.service';

const POST_ID = '11111111-2222-4333-8444-555555555555';

async function installPostApi(page: Page, { canEdit = true, failSave = false } = {}) {
  const permissions = ['post:read', 'post:publish', ...(canEdit ? ['post:update'] : [])];
  await installCmsSession(page, permissions);
  const post: AdminPost = {
    id: POST_ID, slug: 'bai-viet', title: 'Bài viết hiện tại', state: 'draft', live: false,
    hasUnpublishedChanges: false, author: null, reviewer: null, reviewNote: null, coverUrl: null,
    viewCount: 0, likeCount: 0, commentCount: 0, createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z', submittedAt: null, publishedAt: null, excerpt: null,
    content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nội dung bài viết' }] }] },
    coverMediaId: null, readingMinutes: 1,
  };
  const writes: string[] = [];
  await page.route(`**/api/posts/${POST_ID}`, async (route) => {
    if (route.request().method() === 'PATCH') {
      writes.push('save');
      if (!canEdit || failSave) return fulfillMuseum(route, { success: false, data: null, message: 'Không lưu được bài' }, canEdit ? 409 : 403);
      Object.assign(post, route.request().postDataJSON());
    }
    return fulfillMuseum(route, envelope(post));
  });
  await page.route(`**/api/posts/${POST_ID}/publish`, (route) => {
    writes.push('publish');
    post.state = 'published';
    post.live = true;
    return fulfillMuseum(route, envelope(post));
  });
  return writes;
}

test('Không xuất bản nội dung cũ khi lưu bản nháp thất bại', async ({ page }) => {
  const writes = await installPostApi(page, { failSave: true });
  await page.goto(`/admin/posts/${POST_ID}`);
  await page.getByLabel('Tiêu đề', { exact: true }).fill('Tiêu đề mới');
  const publish = page.getByRole('button', { name: 'Xuất bản', exact: true });
  await publish.click();
  await expect(page.getByText('Chưa lưu được', { exact: true })).toBeVisible();
  await expect(publish).toBeEnabled();
  expect(writes).toContain('save');
  expect(writes).not.toContain('publish');
  await expect(page.getByLabel('Tiêu đề', { exact: true })).toHaveValue('Tiêu đề mới');
});

test('Người chỉ có quyền duyệt xuất bản mà không gọi API sửa bài', async ({ page }) => {
  const writes = await installPostApi(page, { canEdit: false });
  await page.goto(`/admin/posts/${POST_ID}`);
  await page.getByRole('button', { name: 'Xuất bản', exact: true }).click();
  await expect(page.getByText('Bài đã được xuất bản', { exact: true })).toBeVisible();
  expect(writes).toEqual(['publish']);
});

test('Bài đã sửa được lưu trước khi xuất bản', async ({ page }) => {
  const writes = await installPostApi(page);
  await page.goto(`/admin/posts/${POST_ID}`);
  await page.getByLabel('Tiêu đề', { exact: true }).fill('Tiêu đề mới');
  await page.getByRole('button', { name: 'Xuất bản', exact: true }).click();
  await expect(page.getByText('Bài đã được xuất bản', { exact: true })).toBeVisible();
  expect(writes.at(-1)).toBe('publish');
  expect(writes.slice(0, -1)).toContain('save');
});


test('Đường dẫn không hợp lệ không được báo lưu thành công hoặc đem xuất bản', async ({ page }) => {
  const writes = await installPostApi(page);
  await page.goto(`/admin/posts/${POST_ID}`);
  await page.getByLabel('Đường dẫn', { exact: true }).fill('không hợp lệ');
  await expect(page.getByText('Chỉ chữ thường không dấu, số và dấu gạch ngang')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lưu nháp', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Xuất bản', exact: true })).toBeDisabled();
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Chưa lưu được', { exact: true })).toBeVisible();
  expect(writes).toEqual([]);
});

for (const [permission, action] of [['post:submit', 'Gửi duyệt'], ['post:publish', 'Xuất bản']]) test(`Bài mới để trống tiêu đề: bấm Lưu nháp hoặc ${action} thì được báo và đưa về ô tiêu đề`, async ({ page }) => {
  await installCmsSession(page, ['post:read', 'post:create', 'post:update', permission]);
  const requests: string[] = [];
  await page.route('**/api/posts', (route) => { requests.push(route.request().method()); return route.abort(); });
  await page.goto('/admin/posts/new');
  const title = page.getByLabel('Tiêu đề', { exact: true });
  for (const name of ['Lưu nháp', action]) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByText('Bài viết cần có tiêu đề', { exact: true })).toBeVisible();
    await expect(title).toHaveAttribute('aria-invalid', 'true');
    await expect(title).toBeFocused();
    await title.fill('A');
    await expect(page.getByText('Bài viết cần có tiêu đề', { exact: true })).toBeHidden();
    await title.fill('');
  }
  expect(requests).toEqual([]);
});

test('Xóa tiêu đề của bài đã lưu: tự lưu báo lý do chưa lưu, nhập lại tiêu đề thì lưu được', async ({ page }) => {
  const writes = await installPostApi(page);
  await page.goto(`/admin/posts/${POST_ID}`);
  const title = page.getByLabel('Tiêu đề', { exact: true });
  await title.fill('');
  await expect(page.getByText('Chưa lưu được: bài viết cần có tiêu đề', { exact: true })).toBeVisible();
  await expect(page.getByText('Bài viết cần có tiêu đề', { exact: true })).toBeVisible();
  expect(writes).toEqual([]);
  await title.fill('Tiêu đề mới');
  await expect(page.getByText(/^Đã lưu lúc/)).toBeVisible();
  expect(writes).toEqual(['save']);
});
