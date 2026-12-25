import { expect, test } from '@playwright/test';
import { museumExhibitButton, zoomedDetail } from './fixtures/museumUi';
import { installFiveModels } from './fixtures/museumGlb';

test.setTimeout(60_000);

test('xem riêng hiện vật: chuyển hiện vật tại chỗ, Escape lùi từng bước và trả focus', async ({ page }) => {
  await installFiveModels(page);
  await page.goto('/tour');
  const card = museumExhibitButton(page, 'Xem chi tiết Hiện vật 1');
  await card.click();
  const zoom = zoomedDetail(page);
  const open = zoom.getByRole('button', { name: 'Xem riêng hiện vật' });
  await open.click();

  const viewer = zoom.getByRole('region', { name: 'Xem riêng hiện vật' });
  await expect(viewer.getByRole('button', { name: 'Về thông tin' })).toBeFocused();
  await expect(viewer.locator('canvas')).toBeVisible();
  await expect(viewer.getByRole('application', { name: /^Mô hình 3D: Hiện vật 1\./ })).toBeVisible();
  // Phần thông tin phía sau vẫn còn (thuyết minh không bị ngắt) nhưng không hiện và không nhận focus.
  await expect(zoom.locator('[data-exhibit-detail-title]')).toBeHidden();

  await viewer.getByRole('button', { name: 'Hiện vật tiếp theo' }).click();
  await expect(viewer.getByRole('application', { name: /^Mô hình 3D: Hiện vật 2\./ })).toBeVisible();
  await expect(viewer.getByText('2 / 5')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await expect(open).toBeFocused();
  await expect(zoom.getByRole('heading', { name: 'Hiện vật 2', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(zoom).toHaveCount(0);
  await expect(card).toBeFocused();
});

test('xem riêng hiện vật: mô hình lỗi thì báo và thử lại được', async ({ page }) => {
  await installFiveModels(page);
  let isBroken = true;
  await page.route('**/api/rooms/sculpture/exhibits/*/model?*', (route) => (isBroken ? route.abort() : route.fallback()));
  await page.goto('/tour');
  await museumExhibitButton(page, 'Xem chi tiết Hiện vật 1').click();
  await zoomedDetail(page).getByRole('button', { name: 'Xem riêng hiện vật' }).click();
  const viewer = zoomedDetail(page).getByRole('region', { name: 'Xem riêng hiện vật' });
  await expect(viewer.getByRole('alert')).toContainText('Không mở được mô hình 3D');
  isBroken = false;
  await viewer.getByRole('button', { name: 'Thử lại' }).click();
  await expect(viewer.locator('canvas')).toBeVisible();
});
