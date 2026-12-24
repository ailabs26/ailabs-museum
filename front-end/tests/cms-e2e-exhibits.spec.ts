import { expect, test } from '@playwright/test';
import { installCmsExhibitsApi } from './fixtures/cmsExhibitsApi';

test.describe('E2E: Quản lý Hiện vật & Phiên bản (Exhibits & Revisions)', () => {
  test('Hiển thị danh sách hiện vật và trạng thái', async ({ page }) => {
    await installCmsExhibitsApi(page);
    await page.goto('/admin/exhibits');

    await expect(page.getByRole('heading', { name: 'Hiện vật' })).toBeVisible();
    await expect(page.getByRole('table').getByText('Súng Trường K54')).toBeVisible();
  });

  test('báo lỗi từng trục scale thay vì tự đổi số 0 khi rời ô', async ({ page }) => {
    const { writes } = await installCmsExhibitsApi(page);
    await page.goto('/admin/exhibits');
    await page.getByRole('button', { name: 'Thêm hiện vật' }).click();
    const drawer = page.getByRole('dialog', { name: 'Thêm hiện vật mới' });
    await drawer.getByLabel('Tên hiện vật (Tiếng Việt)').fill('Bình gốm');
    await drawer.getByRole('tab', { name: /Vị trí 3D/ }).click();
    for (const axis of ['X', 'Y', 'Z']) {
      const field = drawer.getByLabel(`Scale ${axis}`, { exact: true });
      await field.fill('0');
      await field.blur();
      await expect(field).toHaveValue('0');
      await expect(drawer.getByText(`Scale ${axis} phải lớn hơn 0`)).toBeVisible();
    }
    const submit = drawer.getByRole('button', { name: 'Tạo bản nháp' });
    await submit.click();
    await expect(drawer).toBeVisible();
    expect(writes.filter(write => write.method === 'POST')).toHaveLength(0);
    await drawer.getByLabel('Scale X', { exact: true }).fill('0.01');
    await drawer.getByLabel('Scale Y', { exact: true }).fill('1');
    await drawer.getByLabel('Scale Z', { exact: true }).fill('2');
    await submit.click();
    await expect(drawer).toHaveCount(0);
    expect(writes.find(write => write.method === 'POST')?.data).toMatchObject({ scale: { x: 0.01, y: 1, z: 2 } });
  });

  test('Tạo bản nháp hiện vật mới với thông tin song ngữ', async ({ page }) => {
    const { writes } = await installCmsExhibitsApi(page);
    await page.goto('/admin/exhibits');

    await page.getByRole('button', { name: 'Thêm hiện vật' }).click();

    const drawer = page.getByRole('dialog', { name: 'Thêm hiện vật mới' });
    await expect(drawer).toBeVisible();

    // Phòng đầu tiên được chọn sẵn khi mở form
    await expect(drawer.getByPlaceholder('Chọn phòng chứa hiện vật')).toHaveValue(/^Phòng Lịch Sử Kháng Chiến/);

    // Điền tên tiếng Việt và tiếng Anh
    await drawer.getByRole('textbox', { name: 'Tên hiện vật (Tiếng Việt)' }).fill('Mũ Tai Bèo Bộ Đội');
    await drawer.getByLabel('Tên hiện vật (Tiếng Anh)').fill('Vietnamese Flap Cap');

    // Điền mô tả
    await drawer.getByLabel('Mô tả hiện vật (Tiếng Việt)').fill('Trang bị đặc trưng của quân giải phóng.');
    await drawer.getByLabel('Mô tả hiện vật (Tiếng Anh)').fill('Iconic gear of liberation forces.');

    // Bấm Tạo bản nháp
    await drawer.getByRole('button', { name: 'Tạo bản nháp' }).click();

    // Kiểm tra Drawer đóng và hiện vật mới hiển thị
    await expect(drawer).toHaveCount(0);
    await expect(page.getByRole('table').getByText('Mũ Tai Bèo Bộ Đội')).toBeVisible();

    const postCall = writes.find((w) => w.method === 'POST' && w.path === '/admin/exhibits');
    expect(postCall?.data).toMatchObject({
      roomId: 'room-001',
      name: { vi: 'Mũ Tai Bèo Bộ Đội', en: 'Vietnamese Flap Cap' },
      description: { vi: 'Trang bị đặc trưng của quân giải phóng.', en: 'Iconic gear of liberation forces.' },
    });
  });

  test('Tạo hiện vật sau khi xem trang in QR không bị lỗi cập nhật cache', async ({ page }) => {
    const { writes } = await installCmsExhibitsApi(page);
    await page.route('**/api/admin/rooms/room-001', (route) => route.fulfill({
      json: { success: true, data: { id: 'room-001', name: 'Phòng Lịch Sử Kháng Chiến', status: 'active' }, message: null },
    }));
    await page.goto('/admin/rooms/room-001/qr');
    await page.getByText('Chỉ hiện vật đã xuất bản').click();
    await expect(page.getByRole('list', { name: 'Mã QR các hiện vật' }).getByRole('img')).toBeVisible();
    await page.getByRole('link', { name: 'Hiện vật', exact: true }).click();
    await page.getByRole('button', { name: 'Thêm hiện vật' }).click();
    const drawer = page.getByRole('dialog', { name: 'Thêm hiện vật mới' });
    await drawer.getByRole('textbox', { name: 'Tên hiện vật (Tiếng Việt)' }).fill('Hiện vật sau trang QR');
    await drawer.getByRole('button', { name: 'Tạo bản nháp' }).click();
    await expect(drawer).toHaveCount(0);
    await expect(page.getByRole('table').getByText('Hiện vật sau trang QR').first()).toBeVisible();
    expect(writes.filter((w) => w.method === 'POST' && w.path === '/admin/exhibits')).toHaveLength(1);
  });

  test('Gửi yêu cầu kiểm duyệt phiên bản nháp', async ({ page }) => {
    const { writes } = await installCmsExhibitsApi(page);
    await page.goto('/admin/exhibits');

    const row = page.getByRole('row').filter({ hasText: 'Súng Trường K54' });
    await row.getByRole('button', { name: 'Gửi kiểm duyệt hiện vật Súng Trường K54' }).click();

    const confirmModal = page.getByRole('dialog');
    await expect(confirmModal).toBeVisible();
    await expect(confirmModal.getByText('đi kiểm duyệt?')).toBeVisible();

    await confirmModal.getByRole('button', { name: 'Gửi kiểm duyệt' }).click();
    await expect(confirmModal).toHaveCount(0);

    const submitCall = writes.find((w) => w.path.includes('/submit-review'));
    expect(submitCall).toBeTruthy();
  });
});

