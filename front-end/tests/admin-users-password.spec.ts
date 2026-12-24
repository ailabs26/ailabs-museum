import { expect, test } from '@playwright/test';
import { installOverlayApi } from './fixtures/overlayApi';
import { fulfillMuseum } from './fixtures/museumApi';

// Issue #385: mật khẩu quá phổ biến phải được báo rõ lý do, cả khi gõ lẫn khi máy chủ từ chối.
test('mật khẩu phổ biến: thanh đo không chấm Mạnh và bấm Lưu thì báo lý do, không gửi request', async ({ page }) => {
  const { writes } = await installOverlayApi(page);
  await page.goto('/admin/users');
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Tạo tài khoản', exact: true });
  await dialog.getByRole('textbox', { name: 'Email', exact: true }).fill('qa.moi@example.test');
  await dialog.getByRole('textbox', { name: 'Tên hiển thị', exact: true }).fill('Tài khoản thử');
  await dialog.locator('input[type="password"]').fill('Password2024!');
  await expect(dialog.getByText('Độ mạnh: Yếu')).toBeVisible();
  await expect(dialog.getByText('Không phải mật khẩu phổ biến')).toBeVisible();
  await dialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(dialog.getByText('Mật khẩu quá phổ biến, dễ bị đoán')).toBeVisible();
  expect(writes.filter(item => item.path === '/users')).toHaveLength(0);
});

test('máy chủ từ chối mật khẩu: khung báo lỗi hiện câu cụ thể thay vì "Dữ liệu không hợp lệ"', async ({ page }) => {
  await installOverlayApi(page);
  await page.route('**/api/users', async route => {
    if (route.request().method() !== 'POST') return route.fallback();
    await fulfillMuseum(route, {
      success: false, data: null, message: 'Dữ liệu không hợp lệ',
      errors: [{ code: 'validation', message: 'Mật khẩu quá phổ biến, dễ bị đoán' }],
    }, 400);
  });
  await page.goto('/admin/users');
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Tạo tài khoản', exact: true });
  await dialog.getByRole('textbox', { name: 'Email', exact: true }).fill('qa.moi@example.test');
  await dialog.getByRole('textbox', { name: 'Tên hiển thị', exact: true }).fill('Tài khoản thử');
  await dialog.locator('input[type="password"]').fill('fixture-only-password-7');
  await dialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Mật khẩu quá phổ biến, dễ bị đoán');
  await expect(dialog.getByRole('alert')).not.toContainText('Dữ liệu không hợp lệ');
});
