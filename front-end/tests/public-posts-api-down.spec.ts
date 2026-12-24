import { expect, test, type Page } from '@playwright/test';
import { fulfillMuseum } from './fixtures/museumApi';

// Issue #384: API tắt thì trang bài viết phải báo lỗi kèm nút Thử lại; chỉ 404 mới là "không tìm thấy".
const card = {
  slug: 'trong-dong', title: 'Trống đồng Đông Sơn', excerpt: 'Câu chuyện về trống đồng.', cover: null, author: 'Ban biên tập',
  publishedAt: '2026-12-01T00:00:00.000Z', readingMinutes: 3, likeCount: 0, commentCount: 0,
};
const post = { ...card, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nội dung bài.' }] }] }, viewCount: 0, liked: false };

/** Mọi API như đang tắt (không kết nối được) cho tới khi `up()` được gọi. */
async function apiDown(page: Page) {
  let online = false;
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const url = new URL(route.request().url());
    if (!online) return route.abort('connectionrefused');
    if (url.pathname.endsWith('/public/posts')) return fulfillMuseum(route, { success: true, data: [card], message: null, meta: { page: 1, pageSize: 13, total: 1 } });
    if (url.pathname.endsWith('/public/posts/trong-dong')) return fulfillMuseum(route, { success: true, data: post, message: null });
    if (url.pathname.includes('/public/posts/khong-co')) return fulfillMuseum(route, { success: false, data: null, message: 'Không tìm thấy bài viết' }, 404);
    if (url.pathname.endsWith('/comments')) return fulfillMuseum(route, { success: true, data: [], message: null, meta: { page: 1, pageSize: 20, total: 0 } });
    return fulfillMuseum(route, { success: true, data: null, message: null });
  });
  return { up: () => { online = true; } };
}

test('danh sách bài viết: API tắt thì có nút Thử lại, bật lại API bấm là tải được', async ({ page }) => {
  const api = await apiDown(page);
  await page.goto('/posts');
  const retry = page.getByRole('button', { name: 'Thử lại', exact: true });
  await expect(retry).toBeVisible({ timeout: 20_000 });
  api.up();
  await retry.click();
  await expect(page.getByRole('heading', { name: 'Trống đồng Đông Sơn' })).toBeVisible();
  await expect(retry).toHaveCount(0);
});

test('chi tiết bài viết: API tắt thì báo không tải được (không phải "không tìm thấy") và thử lại được', async ({ page }) => {
  const api = await apiDown(page);
  await page.goto('/posts/trong-dong');
  await expect(page.getByRole('heading', { name: 'Không tải được nội dung' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Không tìm thấy bài viết')).toHaveCount(0);
  api.up();
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Trống đồng Đông Sơn' })).toBeVisible();
});

test('chi tiết bài viết: máy chủ trả 404 thì vẫn báo không tìm thấy, không có nút Thử lại', async ({ page }) => {
  const api = await apiDown(page);
  api.up();
  await page.goto('/posts/khong-co');
  await expect(page.getByRole('heading', { name: 'Không tìm thấy bài viết' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thử lại', exact: true })).toHaveCount(0);
});
