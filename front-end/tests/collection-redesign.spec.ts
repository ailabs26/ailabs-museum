import { expect, test } from '@playwright/test';
import { openRooms, roomTrigger } from './fixtures/collectionRooms';
import AxeBuilder from '@axe-core/playwright';
import { fulfillMuseum, installMuseumApi } from './fixtures/museumApi';
import { envelope, roomA, roomB, roomC, roomSummaries } from './fixtures/museumContent';

test.beforeEach(async ({ page }) => { await installMuseumApi(page); });

test('the stage introduces the room and the picture wall stays free of descriptions', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const modelRequests: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (/\/MuseumScene[.-]/.test(pathname) || /\.glb$/i.test(pathname)) modelRequests.push(request.url());
  });
  await page.goto('/collection');
  const main = page.getByRole('main');
  const title = main.getByRole('heading', { level: 1 });
  await expect(title).toHaveText('Bộ sưu tập');

  const room = main.getByRole('region', { name: roomA.name, exact: true });
  const gallery = main.getByRole('region', { name: 'Hiện vật trong bộ sưu tập', exact: true });
  await expect(room.getByText('5 hiện vật đã xuất bản')).toBeVisible();
  await expect(room.getByRole('link', { name: 'Tham quan phòng này trong 3D' })).toHaveAttribute('href', '/tour?room=sculpture');
  await expect(gallery.getByRole('heading', { level: 3 })).toHaveText(roomA.exhibits.map(({ name }) => name));
  // Tối giản: mô tả hiện vật chỉ đọc ở trang chi tiết.
  await expect(main.getByText(roomA.exhibits[0].description, { exact: true })).toHaveCount(0);
  expect((await room.boundingBox())!.y).toBeLessThan((await gallery.boundingBox())!.y);
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(modelRequests).toEqual([]);
});

test('a long room list stays on one scrollable row and keyboard selection keeps the URL', async ({ page }) => {
  const moreRooms = Array.from({ length: 10 }, (_, index) => ({
    ...roomSummaries[0],
    id: `00000000-0000-4000-8000-${String(10 + index).padStart(12, '0')}`,
    slug: `gallery-${index}`,
    name: `Phòng trưng bày chuyên đề ${index}`,
  }));
  await page.route('**/api/rooms', (route) => fulfillMuseum(route, envelope([roomSummaries[0], ...moreRooms, roomSummaries[2]])));
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/collection?source=home&room=sculpture');
  const rooms = await openRooms(page);
  await expect(rooms.getByRole('button')).toHaveCount(12);
  const last = rooms.getByRole('button', { name: roomC.name, exact: true });
  // Mọi phòng xếp lưới, không phòng nào bị khuất bên phải.
  expect(await rooms.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await rooms.getByRole('button').nth(10).focus();
  await page.keyboard.press('Tab');
  await expect(last).toBeFocused();
  await expect(last).toBeInViewport();
  await page.keyboard.press('Space');
  await expect(page).toHaveURL(/source=home&room=empty$/);
  await expect(roomTrigger(page)).toHaveAccessibleName(`Chọn phòng trưng bày: ${roomC.name}`);
  const room = page.getByRole('region', { name: roomC.name, exact: true });
  await expect(room.getByText('0 hiện vật đã xuất bản')).toBeVisible();
  await expect(room.getByRole('button').first()).toBeDisabled();
  await expect(room.getByRole('link')).toHaveAttribute('href', '/tour?room=empty');
});

test('clearing search restores the gallery and returns focus to the input', async ({ page }) => {
  await page.goto('/collection');
  const search = page.getByRole('textbox', { name: 'Tìm kiếm hiện vật' });
  const clear = page.getByRole('button', { name: 'Xóa tìm kiếm' });
  await expect(clear).toHaveCount(0);
  await search.fill('Bình gốm');
  await expect(page.getByRole('list', { name: 'Kết quả ở các phòng khác' }).getByRole('link')).toHaveCount(1);
  await expect(page.getByText('0/5 hiện vật khớp tìm kiếm')).toBeVisible();
  await expect(clear).toBeVisible();
  await clear.focus();
  await page.keyboard.press('Enter');
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
  await expect(clear).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Hiện vật trong bộ sưu tập' }).getByRole('listitem')).toHaveCount(5);
});

test('cross-room results lead even when the current room has no exhibits', async ({ page }) => {
  await page.goto('/collection?room=empty');
  await page.getByRole('textbox', { name: 'Tìm kiếm hiện vật' }).fill('Bình gốm');
  await expect(page.getByRole('list', { name: 'Kết quả ở các phòng khác' }).getByRole('link')).toHaveCount(1);
  const remote = await page.getByRole('heading', { name: 'Ở các phòng khác' }).boundingBox();
  const room = await page.getByRole('heading', { name: roomC.name, level: 2 }).boundingBox();
  expect(remote!.y).toBeLessThan(room!.y);
});

test('an empty room shows its state without unused controls and keeps the selected room chip in view', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/collection?room=empty');
  const gallery = page.getByRole('region', { name: 'Hiện vật trong bộ sưu tập' });
  const empty = gallery.getByRole('status').filter({ hasText: 'Phòng này chưa có hiện vật được xuất bản.' });
  await expect(empty).toBeVisible();
  await expect(gallery.getByRole('checkbox')).toHaveCount(0);
  await expect(gallery.getByRole('region', { name: 'Lựa chọn so sánh' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Bắt đầu tham quan 2D' })).toHaveAccessibleDescription('Phòng này chưa có hiện vật được xuất bản.');
  await expect(roomTrigger(page)).toHaveAccessibleName(`Chọn phòng trưng bày: ${roomC.name}`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('an empty room keeps selections from other rooms until cleared', async ({ page }) => {
  await page.goto('/collection?room=sculpture');
  for (const exhibit of roomA.exhibits.slice(0, 2)) {
    await page.getByRole('button', { name: `So sánh ${exhibit.name}`, exact: true }).click();
  }
  await (await openRooms(page)).getByRole('button', { name: roomC.name, exact: true }).click();
  const empty = page.getByRole('status').filter({ hasText: 'Phòng này chưa có hiện vật được xuất bản.' });
  await expect(empty).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mở so sánh (2)', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Xóa lựa chọn so sánh' }).click();
  await expect(page.getByRole('region', { name: 'Lựa chọn so sánh' })).toHaveCount(0);
  await expect(empty).toBeFocused();
});

test('moving cross-room results preserves the 300ms debounce', async ({ page }) => {
  await page.goto('/collection');
  await expect(page.getByRole('heading', { name: roomA.name, level: 2 })).toBeVisible();
  const now = new Date();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(new Date(now.getTime() + 1000));
  const search = page.getByRole('textbox', { name: 'Tìm kiếm hiện vật' });
  await search.fill('Bình gốm');
  const heading = page.getByRole('heading', { name: 'Ở các phòng khác' });
  await page.clock.runFor(299);
  await expect(heading).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(heading).toBeVisible();
  await page.clock.resume();
  await expect(page.getByRole('list', { name: 'Kết quả ở các phòng khác' }).getByRole('link')).toHaveCount(1);
});

test('opening an exhibit from Home and Collection keeps the selected room on return', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Xem bộ sưu tập', exact: true }).click();
  await (await openRooms(page)).getByRole('button', { name: roomB.name, exact: true }).click();
  await expect(page).toHaveURL(/\/collection\?room=ceramics$/);
  await page.getByRole('textbox', { name: 'Tìm kiếm hiện vật' }).fill(roomB.exhibits[0].name);
  await page.getByRole('list', { name: 'Hiện vật trong bộ sưu tập' }).getByRole('link', { name: /Xem chi tiết/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: roomB.exhibits[0].name })).toBeVisible();
  await page.getByRole('link', { name: 'Quay lại bộ sưu tập của phòng này' }).click();
  await expect(page).toHaveURL(/\/collection\?room=ceramics$/);
  await expect((await openRooms(page)).getByRole('button', { name: roomB.name, exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('the gallery uses its own width across all supported viewports and themes', async ({ page }) => {
  await page.goto('/collection');
  const gallery = page.getByRole('list', { name: 'Hiện vật trong bộ sưu tập' });
  await expect(gallery.getByRole('listitem')).toHaveCount(5);
  for (const scheme of ['light', 'dark']) {
    await page.locator('html').evaluate((html, theme) => html.setAttribute('data-mantine-color-scheme', theme), scheme);
    for (const width of [320, 390, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const grid = await gallery.evaluate((node) => ({
        width: node.getBoundingClientRect().width,
        count: getComputedStyle(node).gridTemplateColumns.split(' ').length,
        documentWidth: document.documentElement.scrollWidth,
      }));
      expect(grid.documentWidth, `${scheme} ${width}px`).toBeLessThanOrEqual(width);
      expect(grid.count, `gallery width ${grid.width}px`).toBe(grid.width >= 800 ? 3 : grid.width >= 524 ? 2 : 1);
      const room = await page.getByRole('heading', { name: roomA.name, level: 2 }).boundingBox();
      const items = await gallery.boundingBox();
      if (width < 1024) expect(room!.y).toBeLessThan(items!.y);
    }
  }
});

test('the room error and retry remain readable in light and dark', async ({ page }) => {
  await page.route('**/api/rooms/sculpture', (route) => fulfillMuseum(route,
    { success: false, data: null, message: 'Lỗi máy chủ' }, 500));
  await page.goto('/collection');
  const error = page.getByRole('alert').filter({ hasText: 'Không tải được hiện vật' });
  await expect(error.getByRole('button', { name: 'Thử lại' })).toBeVisible();
  for (const scheme of ['light', 'dark']) {
    await page.locator('html').evaluate((html, theme) => html.setAttribute('data-mantine-color-scheme', theme), scheme);
    const result = await new AxeBuilder({ page }).include('[role="alert"]').withRules(['color-contrast']).analyze();
    expect(result.violations.map(({ nodes }) => nodes.map(({ failureSummary }) => failureSummary)), scheme).toEqual([]);
  }
});

test('the comparison tray and modal controls fit at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/collection');
  await page.getByRole('button', { name: `So sánh ${roomA.exhibits[0].name}`, exact: true }).click();
  await (await openRooms(page)).getByRole('button', { name: roomB.name, exact: true }).click();
  await page.getByRole('button', { name: `So sánh ${roomB.exhibits[0].name}`, exact: true }).click();

  const opener = page.getByRole('button', { name: 'Mở so sánh (2)', exact: true });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'So sánh hiện vật' });
  await expect(dialog).toBeVisible();
  const close = dialog.getByRole('button', { name: 'Đóng so sánh' });
  const bounds = await close.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('the stage lights the chosen exhibit and folds away while searching', async ({ page }) => {
  const exhibits = roomA.exhibits.map((item, index) => index > 2 ? item : { ...item, image: {
    id: `30000000-0000-4000-8000-00000000000${index}`, url: `https://museum.test/${index}.svg`, mimeType: 'image/svg+xml', sizeBytes: 128,
    rights: { source: null, author: null, license: null }, altText: { vi: `Ảnh ${index}`, en: null },
  } });
  await page.route('**/api/rooms/sculpture', (route) => fulfillMuseum(route, envelope({ ...roomA, exhibits })));
  await page.route('https://museum.test/*.svg', (route) => route.fulfill({ contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300"><circle cx="200" cy="150" r="80" fill="#af6f42"/></svg>' }));
  await page.goto('/collection');
  const stage = page.getByRole('region', { name: roomA.name, exact: true });
  const link = (index: number) => stage.getByRole('link', { name: exhibits[index].name, exact: true });
  const thumbs = stage.getByRole('group').getByRole('button');
  // Chỉ hiện vật có ảnh mới lên sân khấu.
  await expect(thumbs).toHaveCount(3);
  await expect(link(0)).toHaveAttribute('href', `/collection/sculpture/exhibits/${exhibits[0].id}`);

  await thumbs.nth(2).focus();
  await page.keyboard.press('Enter');
  await expect(thumbs.nth(2)).toHaveAttribute('aria-pressed', 'true');
  await expect(link(2)).toHaveAttribute('href', `/collection/sculpture/exhibits/${exhibits[2].id}`);
  // Hiệu ứng xong thì lớp ảnh cũ được dọn: còn đúng nền mờ + ảnh chính.
  await expect(stage.locator('[aria-hidden="true"] img')).toHaveCount(2);

  await page.getByRole('textbox', { name: 'Tìm kiếm hiện vật' }).fill(exhibits[1].name);
  await expect(thumbs).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Hiện vật trong bộ sưu tập' }).getByRole('listitem')).toHaveCount(1);
});

test('on phones the room and search share one row, and search takes it over while in use', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/collection');
  const toolbar = page.locator('[data-toolbar]');
  const search = page.getByRole('textbox', { name: 'Tìm kiếm hiện vật' });
  const trigger = roomTrigger(page);
  await expect(trigger).toBeVisible();
  expect((await toolbar.boundingBox())!.height).toBeLessThanOrEqual(56);
  const [room, icon] = [(await trigger.boundingBox())!, (await search.boundingBox())!];
  expect(room.x + room.width).toBeLessThanOrEqual(icon.x);
  expect(icon.width).toBeGreaterThanOrEqual(44);
  // Bộ lọc yêu thích thẳng lề trái với lưới hiện vật.
  const filter = (await page.getByRole('checkbox', { name: 'Chỉ hiện vật yêu thích trong phòng này' }).boundingBox())!;
  const wall = (await page.getByRole('list', { name: 'Hiện vật trong bộ sưu tập' }).boundingBox())!;
  expect(Math.abs(filter.x - wall.x)).toBeLessThanOrEqual(2);
  if (process.env.PUBLIC_FOUNDATION_CAPTURE) await page.screenshot({ path: 'test-results/toolbar-idle.png' });

  await search.click();
  await expect.poll(async () => (await search.boundingBox())!.width).toBeGreaterThan(300);
  await search.fill('Bình gốm');
  if (process.env.PUBLIC_FOUNDATION_CAPTURE) await page.screenshot({ path: 'test-results/toolbar-search.png' });
  await page.getByRole('button', { name: 'Xóa tìm kiếm' }).click();
  await search.blur();
  await expect.poll(async () => (await search.boundingBox())!.width).toBeLessThan(60);
  await (await openRooms(page)).getByRole('button', { name: roomB.name, exact: true }).click();
  await expect(trigger).toHaveAccessibleName(`Chọn phòng trưng bày: ${roomB.name}`);
});
