import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { installMuseumApi } from './fixtures/museumApi';
import { roomA } from './fixtures/museumContent';

test('room cards show every public room, mark the current one and switch rooms without loading others', async ({ page }) => {
  const requests = await installMuseumApi(page);
  await page.goto('/tour');
  await expect(page.getByRole('heading', { level: 1, name: 'Chọn phòng để khám phá' })).toBeVisible();
  const cards = page.getByRole('group', { name: 'Danh sách phòng trưng bày' }).getByRole('button');
  await expect(cards).toHaveCount(3);
  const current = page.locator('[aria-pressed="true"]').and(cards);
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAccessibleName('Không gian của hình khối');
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

test('the doors run edge to edge and only the open one offers the 3D entrance', async ({ page }) => {
  await installMuseumApi(page);
  for (const width of [320, 768, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/tour');
    const doors = page.getByRole('group', { name: 'Danh sách phòng trưng bày' });
    await doors.getByRole('button', { name: 'Gốm Việt' }).click();
    const opener = page.getByRole('button', { name: 'Mở phòng 3D', exact: true });
    await expect(opener).toHaveCount(1);
    expect(await doors.evaluate((node) => { const { left, right } = node.getBoundingClientRect(); return [left, right]; })).toEqual([0, width]);
    // Nút vào phòng nằm gọn trong ô cửa đang mở.
    await expect.poll(async () => {
      const door = (await doors.getByRole('button', { name: 'Gốm Việt' }).boundingBox())!;
      const button = (await opener.boundingBox())!;
      return button.x >= door.x && button.x + button.width <= door.x + door.width
        && button.y >= door.y && button.y + button.height <= door.y + door.height;
    }).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('exhibit details zoom open over a blocked page and fold back to the pressed card', async ({ page }) => {
  await installMuseumApi(page);
  await page.goto('/tour');
  const trigger = page.getByRole('button', { name: 'Xem chi tiết Hiện vật 2', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Chi tiết hiện vật' });
  const open = async () => {
    await trigger.click();
    await expect(dialog.getByRole('heading', { name: 'Hiện vật 2', exact: true })).toBeFocused();
    await expect(page).toHaveURL(/exhibit=/);
    await dialog.evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished)));
  };
  const expectClosed = async () => {
    await expect(dialog).toHaveCount(0);
    await expect(page).not.toHaveURL(/exhibit=/);
    await expect(trigger).toBeFocused();
  };

  await open();
  expect(await dialog.evaluate((node) => node.matches(':modal'))).toBe(true);
  await expect.poll(() => page.evaluate(() => document.querySelector('dialog')!.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running').length)).toBe(0);
  expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expectClosed();
  await open();
  await page.mouse.click(4, 4);
  await expectClosed();
  await open();
  await dialog.getByRole('button', { name: 'Đóng chi tiết hiện vật' }).click();
  await expectClosed();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await trigger.click();
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((node) => node.getAnimations().length)).toBe(0);
  await page.keyboard.press('Escape');
  await expectClosed();
});

test('a details link opens the zoomed details with the 3D entrance inside', async ({ page }) => {
  await installMuseumApi(page);
  await page.goto('/tour?room=sculpture&exhibit=10000000-0000-4000-8000-000000000001');
  const dialog = page.getByRole('dialog', { name: 'Chi tiết hiện vật' });
  await expect(dialog.getByRole('complementary', { name: 'Chi tiết hiện vật' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Chi tiết hiện vật' })).toHaveCount(1);
  await expect(dialog.getByRole('button', { name: 'Mở phòng 3D', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL('/tour?room=sculpture');
});

test('the 2D page opens from the zoomed details and Back returns to a clean gallery', async ({ page }) => {
  await installMuseumApi(page);
  const item = roomA.exhibits[0];
  await page.goto(`/tour?room=${roomA.slug}`);
  await page.getByRole('button', { name: `Xem chi tiết ${item.name}`, exact: true }).click();
  await page.getByRole('link', { name: 'Đọc chi tiết 2D' }).click();
  await expect(page).toHaveURL(`/collection/${roomA.slug}/exhibits/${item.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(item.name);
  await page.goBack();
  await expect(page).toHaveURL(`/tour?room=${roomA.slug}`);
  await expect(page.getByRole('button', { name: `Xem chi tiết ${item.name}`, exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('complementary', { name: 'Chi tiết hiện vật' })).toHaveCount(0);
});
