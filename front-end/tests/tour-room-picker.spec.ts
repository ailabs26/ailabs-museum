import { expect, test } from '@playwright/test';
import { installMuseumApi } from './fixtures/museumApi';

test('room cards show every public room, mark the current one and switch rooms without loading others', async ({ page }) => {
  const requests = await installMuseumApi(page);
  await page.goto('/tour');
  await expect(page.getByRole('heading', { level: 1, name: 'Chọn phòng để khám phá' })).toBeVisible();
  const cards = page.getByRole('group', { name: 'Danh sách phòng trưng bày' }).getByRole('button');
  await expect(cards).toHaveCount(3);
  const current = cards.filter({ hasText: 'Đang chọn' });
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAttribute('aria-pressed', 'true');
  expect(requests.filter((path) => path.startsWith('/api/rooms/'))).toEqual(['/api/rooms/sculpture']);

  const ceramics = cards.filter({ hasText: 'Gốm Việt' });
  await ceramics.click();
  await expect(page).toHaveURL(/room=ceramics/);
  await expect(ceramics).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { level: 2, name: 'Gốm Việt', exact: true })).toBeVisible();
  // Toolbar không còn dropdown chọn phòng trùng với dãy thẻ.
  await expect(page.getByLabel('Chọn phòng trưng bày')).toHaveCount(0);
  expect(requests).not.toContain('/api/rooms/empty');
});

test('room cards are reachable by keyboard', async ({ page }) => {
  await installMuseumApi(page);
  await page.goto('/tour');
  const ceramics = page.getByRole('group', { name: 'Danh sách phòng trưng bày' }).getByRole('button', { name: /Gốm Việt/ });
  await ceramics.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/room=ceramics/);
  await expect(ceramics).toHaveCSS('outline-style', 'solid');
});
