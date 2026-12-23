import { expect, test, type Page } from '@playwright/test';
import { fulfillMuseum, installMuseumApi } from './fixtures/museumApi';
import { envelope, exhibit, roomA, roomB, roomC, roomSummaries, ROOM_B_ID } from './fixtures/museumContent';
import { LANGUAGE_LABEL } from './fixtures/uiText';

function contrastRatio(first: string, second: string) {
  const luminance = (color: string) => {
    const channels = color.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i)?.slice(1).map((channel) => parseInt(channel, 16)) ?? [];
    if (channels.length !== 3) throw new Error(`Unsupported computed color: ${color}`);
    const [r, g, b] = channels.map((channel) => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return r * 0.2126 + g * 0.7152 + b * 0.0722;
  };
  const a = luminance(first), b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

async function installHeroSlides(page: Page, prefix: string, count = 3) {
  await installMuseumApi(page);
  await page.route('https://media.example/**', (route) => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
  }));
  const items = Array.from({ length: count }, (_, index) => roomA.exhibits[index] ?? exhibit(index + 1)).map((item, index) => ({
    ...item,
    name: `${prefix} exhibit ${index + 1}`,
    description: `Description ${index + 1}`,
    image: {
      id: `30000000-0000-4000-8000-00000000000${index + 1}`, url: `https://media.example/${prefix}-${index + 1}.svg`,
      mimeType: 'image/svg+xml', sizeBytes: 128, rights: { source: null, author: null, license: null },
      altText: { vi: `Alt ${index + 1}`, en: `Alt ${index + 1}` },
    },
  }));
  await page.route('**/api/rooms/sculpture', (route) => fulfillMuseum(route, envelope({ ...roomA, exhibits: items })));
  return items;
}

test('hero focus indicators have at least 3:1 contrast against the dark hero surface in both themes', async ({ page }) => {
  await installHeroSlides(page, 'Focus contrast');
  await page.goto('/');
  const hero = page.locator('section[aria-labelledby="home-title"]');
  const focusColors = () => hero.locator('[class*="heroCover"]').evaluate((element) => ({
    outline: getComputedStyle(element).getPropertyValue('--public-focus').trim(),
    surface: '#28201a',
  }));
  let colors = await focusColors();
  expect(contrastRatio(colors.outline, colors.surface)).toBeGreaterThanOrEqual(3);

  await page.locator('html').evaluate((element) => element.setAttribute('data-mantine-color-scheme', 'dark'));
  colors = await focusColors();
  expect(contrastRatio(colors.outline, colors.surface)).toBeGreaterThanOrEqual(3);
});

test('hero mixes posters from up to four other rooms, each fetched once', async ({ page }) => {
  await installMuseumApi(page);
  const rooms = [
    ...roomSummaries,
    { id: '00000000-0000-4000-8000-000000000004', slug: 'fourth', name: 'Phòng bốn', description: null },
    { id: '00000000-0000-4000-8000-000000000005', slug: 'fifth', name: 'Phòng năm', description: null },
  ];
  const poster = (item: ReturnType<typeof exhibit>) => ({
    ...item,
    image: {
      id: '30000000-0000-4000-8000-000000000001',
      url: `https://media.example/${item.id}.webp`,
      mimeType: 'image/webp', sizeBytes: 128,
      rights: { source: null, author: null, license: null },
      altText: { vi: item.name, en: item.name },
    },
  });
  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/rooms/')) requests.push(path);
  });
  await page.route('**/api/rooms', (route) => fulfillMuseum(route, envelope(rooms)));
  await page.route('**/api/rooms/sculpture', (route) => fulfillMuseum(route, envelope({
    ...roomA, exhibits: [poster(roomA.exhibits[0])],
  })));
  await page.route('**/api/rooms/ceramics', (route) => fulfillMuseum(route, envelope({
    ...roomB, exhibits: [poster(exhibit(6, ROOM_B_ID)), poster(exhibit(7, ROOM_B_ID))],
  })));
  await page.route('**/api/rooms/empty', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 150));
    await fulfillMuseum(route, envelope(roomC));
  });

  await page.goto('/');
  await expect.poll(() => requests.filter((path) => path !== '/api/rooms/sculpture').length).toBeGreaterThan(0);
  await expect.poll(() => requests).toContain('/api/rooms/ceramics');
  await expect.poll(() => requests).toContain('/api/rooms/empty');
  // Dải trưng bày lấy ảnh từ nhiều phòng (nhiều thể loại): tối đa 4 phòng ngoài phòng đang chọn, mỗi phòng một lần.
  await expect.poll(() => requests.filter((path) => /^\/api\/rooms\/(?!sculpture$)/.test(path)).sort())
    .toEqual(['/api/rooms/ceramics', '/api/rooms/empty', '/api/rooms/fifth', '/api/rooms/fourth']);
  expect(requests.filter((path) => path === '/api/rooms/sculpture')).toHaveLength(1);
});

test('hero still mixes in other rooms when the first room already has three posters', async ({ page }) => {
  await installMuseumApi(page);
  await page.route('https://media.example/**', (route) => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
  }));
  const poster = (item: ReturnType<typeof exhibit>) => ({
    ...item,
    image: {
      id: '30000000-0000-4000-8000-000000000001',
      url: `https://media.example/${item.id}.webp`,
      mimeType: 'image/webp', sizeBytes: 128,
      rights: { source: null, author: null, license: null },
      altText: { vi: item.name, en: item.name },
    },
  });
  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/rooms/')) requests.push(path);
  });
  await page.route('**/api/rooms/sculpture', (route) => fulfillMuseum(route, envelope({
    ...roomA, exhibits: roomA.exhibits.slice(0, 3).map(poster),
  })));

  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Hiện vật nổi bật' }).getByRole('listitem')).toHaveCount(3);
  await page.waitForLoadState('networkidle');
  await expect.poll(() => [...requests].sort()).toEqual(['/api/rooms/ceramics', '/api/rooms/empty', '/api/rooms/sculpture']);
});

test('changing locale reuses the public room query cache', async ({ page }) => {
  await installMuseumApi(page);
  await page.route('https://media.example/**', (route) => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
  }));
  const poster = (item: ReturnType<typeof exhibit>) => ({
    ...item,
    image: {
      id: '30000000-0000-4000-8000-000000000001',
      url: `https://media.example/${item.id}.webp`,
      mimeType: 'image/webp', sizeBytes: 128,
      rights: { source: null, author: null, license: null },
      altText: { vi: item.name, en: item.name },
    },
  });
  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/rooms/')) requests.push(path);
  });
  await page.route('**/api/rooms/sculpture', (route) => fulfillMuseum(route, envelope({
    ...roomA, exhibits: [poster(roomA.exhibits[0])],
  })));
  await page.route('**/api/rooms/ceramics', (route) => fulfillMuseum(route, envelope({
    ...roomB, exhibits: [poster(exhibit(6, ROOM_B_ID)), poster(exhibit(7, ROOM_B_ID))],
  })));

  await page.goto('/');
  await expect.poll(() => requests.filter((path) => path === '/api/rooms/ceramics').length).toBe(1);
  await expect.poll(() => requests.filter((path) => path === '/api/rooms/empty').length).toBe(1);
  const localeSelect = page.getByRole('combobox', { name: LANGUAGE_LABEL });
  await localeSelect.selectOption('en');
  await expect(localeSelect).toHaveValue('en');
  await page.waitForLoadState('networkidle');
  expect(requests.filter((path) => path !== '/api/rooms/sculpture')).toHaveLength(2);
});

test('hero stops after four other rooms even when responses fail or have no posters', async ({ page }) => {
  await installMuseumApi(page);
  const addedRooms = [
    { id: '00000000-0000-4000-8000-000000000004', slug: 'fourth', name: 'Phòng bốn', description: null },
    { id: '00000000-0000-4000-8000-000000000005', slug: 'fifth', name: 'Phòng năm', description: null },
    { id: '00000000-0000-4000-8000-000000000006', slug: 'sixth', name: 'Phòng sáu', description: null },
  ];
  const requests: string[] = [];
  let inFlight = 0;
  let maxConcurrent = 0;
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/rooms/')) requests.push(path);
  });
  await page.route('**/api/rooms', (route) => fulfillMuseum(route, envelope([...roomSummaries, ...addedRooms])));
  await page.route('**/api/rooms/sculpture', (route) => fulfillMuseum(route, envelope({
    ...roomA, exhibits: [{
      ...exhibit(1), image: {
        id: '30000000-0000-4000-8000-000000000001', url: 'https://media.example/primary.webp',
        mimeType: 'image/webp', sizeBytes: 128, rights: { source: null, author: null, license: null }, altText: { vi: 'Ảnh', en: 'Image' },
      },
    }],
  })));
  const delayed = async (route: Parameters<typeof fulfillMuseum>[0], data: unknown) => {
    inFlight += 1;
    maxConcurrent = Math.max(maxConcurrent, inFlight);
    await new Promise((resolve) => setTimeout(resolve, 50));
    await fulfillMuseum(route, envelope(data));
    inFlight -= 1;
  };
  await page.route('**/api/rooms/ceramics', (route) => delayed(route, { ...roomB, exhibits: [] }));
  await page.route('**/api/rooms/empty', async (route) => {
    inFlight += 1;
    maxConcurrent = Math.max(maxConcurrent, inFlight);
    await new Promise((resolve) => setTimeout(resolve, 50));
    await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Unavailable' }) });
    inFlight -= 1;
  });
  await page.route('**/api/rooms/fourth', (route) => delayed(route, {
    ...roomB, id: addedRooms[0].id, slug: 'fourth',
    exhibits: [{
      ...exhibit(8, addedRooms[0].id), image: {
        id: '30000000-0000-4000-8000-000000000008', url: 'https://media.example/fourth.webp',
        mimeType: 'image/webp', sizeBytes: 128, rights: { source: null, author: null, license: null }, altText: { vi: 'Ảnh', en: 'Image' },
      },
    }],
  }));
  await page.route('**/api/rooms/fifth', (route) => delayed(route, { ...roomC, id: addedRooms[1].id, slug: 'fifth' }));

  await page.goto('/');
  await expect.poll(() => requests.filter((path) => path !== '/api/rooms/sculpture').length).toBe(4);
  expect(requests).toContain('/api/rooms/fourth');
  expect(requests).toContain('/api/rooms/fifth');
  expect(requests).not.toContain('/api/rooms/sixth');
  expect(maxConcurrent).toBeLessThanOrEqual(4);
});

test('home mounts no canvas and requests no 3D models or audio', async ({ page }) => {
  const mediaRequests: string[] = [];
  const modelRequests: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'media') mediaRequests.push(request.url());
    if (/\.(glb|gltf)(?:[?#]|$)/i.test(request.url())) modelRequests.push(request.url());
  });
  await installHeroSlides(page, 'Network', 2);
  await page.goto('/');

  const hero = page.locator('section[aria-labelledby="home-title"]');
  await expect(hero.getByRole('img', { name: 'Alt 1' })).toBeVisible();
  await expect(page.locator('canvas, audio, video')).toHaveCount(0);
  expect(modelRequests).toEqual([]);
  expect(mediaRequests).toEqual([]);
});

const stageSelector = '[data-gallery-stage]';
const primarySelector = '[data-gallery-photo="primary"]';

async function scrollGallery(page: Page, progress: number) {
  await page.locator(stageSelector).evaluate((stage, fraction) => {
    const spacer = stage.parentElement!;
    const header = document.querySelector('header')!;
    const pinStart = spacer.getBoundingClientRect().top + scrollY - header.offsetHeight;
    const pinDistance = parseFloat(getComputedStyle(spacer).paddingBottom);
    window.scrollTo(0, Math.round(pinStart + pinDistance * fraction));
  }, progress);
}

test('desktop scrubs the same tile from the grid to a larger frame and back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const exhibits = await installHeroSlides(page, 'Scroll', 5);
  await page.goto('/');
  const stage = page.locator(stageSelector);
  const photo = stage.locator(primarySelector);
  const caption = stage.locator('[data-gallery-caption]');
  const collection = page.getByRole('main').getByRole('link', { name: 'Xem bộ sưu tập', exact: true });
  const tour = page.getByRole('main').getByRole('link', { name: 'Tham quan 3D', exact: true });
  await expect(collection).toBeInViewport();
  await expect(tour).toBeInViewport();
  await expect(stage.locator('[data-gallery-photo]')).toHaveCount(3);
  await expect(photo.getByRole('img')).toHaveAttribute('fetchpriority', 'high');
  await expect(stage).toHaveAttribute('data-gallery-motion', 'true');
  const detail = caption.getByRole('link', { name: 'Xem chi tiết Scroll exhibit 1' });
  await collection.focus();
  await page.keyboard.press('Tab');
  await expect(detail).toBeFocused();
  await expect(caption).toHaveCSS('opacity', '1');
  await collection.focus();

  await scrollGallery(page, 0);
  const initial = (await photo.boundingBox())!;
  const shelf = stage.locator('[data-gallery-photo="supporting"]');
  expect((await shelf.first().boundingBox())!.x).toBeLessThan(initial.x);
  expect((await shelf.last().boundingBox())!.x).toBeGreaterThan(initial.x + initial.width);
  await expect(caption).toHaveCSS('opacity', '0');

  await scrollGallery(page, 0.5);
  await expect.poll(async () => (await photo.boundingBox())!.width).toBeGreaterThan(initial.width + 200);
  const middle = (await photo.boundingBox())!;
  expect(middle.x).toBeLessThan(initial.x - 120);
  expect(middle.height).toBeGreaterThan(initial.height + 80);
  expect(Math.abs(middle.y - initial.y)).toBeLessThan(4);
  expect(Number(await shelf.first().evaluate((item) => getComputedStyle(item).opacity))).toBeLessThan(0.55);

  await scrollGallery(page, 1);
  await expect.poll(async () => (await photo.boundingBox())!.width).toBeGreaterThan(1350);
  const enlarged = (await photo.boundingBox())!;
  expect(enlarged.x).toBeLessThan(50);
  expect(enlarged.height).toBeGreaterThan(770);
  await expect(caption).toHaveCSS('opacity', '1');
  await expect(detail).toHaveAttribute('href', `/collection/${roomA.slug}/exhibits/${exhibits[0].id}`);

  await scrollGallery(page, 0);
  await expect.poll(async () => Math.abs((await photo.boundingBox())!.width - initial.width)).toBeLessThan(2);
  expect(Math.abs((await photo.boundingBox())!.x - initial.x)).toBeLessThan(2);
  await expect(shelf.first()).toHaveCSS('opacity', '1');
  await expect(caption).toHaveCSS('opacity', '0');

  await scrollGallery(page, 1.45);
  await expect(page.getByRole('heading', { name: 'Hiện vật nổi bật', exact: true })).toBeInViewport();
  await scrollGallery(page, 1);
  await detail.click();
  await expect(page).toHaveURL(`/collection/${roomA.slug}/exhibits/${exhibits[0].id}`);
  await expect(page.locator('.pin-spacer')).toHaveCount(0);
});

test('breakpoint and route changes revert the scoped pin and start clean on return', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await installHeroSlides(page, 'Return');
  await page.goto('/');
  const stage = page.locator(stageSelector);
  await expect(stage).toHaveAttribute('data-gallery-motion', 'true');
  await scrollGallery(page, 0.6);
  await page.locator('header').getByRole('link', { name: 'Bộ sưu tập', exact: true }).click();
  await expect(page).toHaveURL('/collection');
  await expect(page.locator('.pin-spacer')).toHaveCount(0);

  await page.locator('header').getByRole('link', { name: 'Trang chủ', exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect(stage).toHaveAttribute('data-gallery-motion', 'true');
  await expect(page.locator('.pin-spacer')).toHaveCount(1);
  await scrollGallery(page, 0.6);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(stage).not.toHaveAttribute('data-gallery-motion');
  await expect(page.locator('.pin-spacer')).toHaveCount(0);
  await expect(stage.locator(primarySelector)).toHaveCSS('transform', 'none');
  await expect(stage.locator('[data-gallery-caption]')).toHaveCSS('opacity', '1');

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('.pin-spacer')).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.pin-spacer')).toHaveCount(0);
  await expect(stage.locator(primarySelector)).toHaveCSS('transform', 'none');
});

for (const { width, reducedMotion } of [
  { width: 390, reducedMotion: 'no-preference' },
  { width: 1440, reducedMotion: 'reduce' },
] as const) {
  test(`static gallery at ${width}px retains all images and keyboard access (${reducedMotion})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion });
    await installHeroSlides(page, 'Static');
    await page.goto('/');
    const stage = page.locator(stageSelector);
    const primary = stage.locator(primarySelector);
    await expect(stage.getByRole('img')).toHaveCount(3);
    await expect(primary.getByRole('img')).toBeVisible();
    await expect(stage).not.toHaveAttribute('data-gallery-motion');
    await expect(page.locator('.pin-spacer')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    const collection = page.getByRole('main').getByRole('link', { name: 'Xem bộ sưu tập', exact: true });
    const detail = stage.getByRole('link', { name: 'Xem chi tiết Static exhibit 1' });
    await collection.focus();
    await page.keyboard.press('Tab');
    await expect(detail).toBeFocused();
    await expect(detail).toHaveCSS('outline-style', 'solid');
  });
}

test('supplemental images replace the one-image layout without leaving another pin', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const [primary] = await installHeroSlides(page, 'Updated', 1);
  let publishSupporting!: () => void;
  const supportingReady = new Promise<void>((resolve) => { publishSupporting = resolve; });
  await page.route('**/api/rooms/ceramics', async (route) => {
    await supportingReady;
    const exhibits = [...roomB.exhibits, exhibit(7, ROOM_B_ID)].map((item) => ({
      ...item,
      image: { ...primary.image, url: `https://media.example/${item.id}.svg` },
    }));
    await fulfillMuseum(route, envelope({ ...roomB, exhibits }));
  });

  await page.goto('/');
  const stage = page.locator(stageSelector);
  try {
    await expect(stage).toHaveAttribute('data-gallery-motion', 'true');
    await expect(stage.locator('[data-gallery-photo]')).toHaveCount(1);
    await scrollGallery(page, 0.45);
  } finally {
    publishSupporting();
  }
  await expect(stage.locator('[data-gallery-photo]')).toHaveCount(3);
  await expect(page.locator('.pin-spacer')).toHaveCount(1);
  await scrollGallery(page, 0);
  await expect.poll(async () => (await stage.locator(primarySelector).boundingBox())!.width).toBeLessThan(750);
  await scrollGallery(page, 1);
  await expect.poll(async () => (await stage.locator(primarySelector).boundingBox())!.width).toBeGreaterThan(1350);
});

test('gallery slides right on a timer, supports manual controls and can be paused', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await installHeroSlides(page, 'Slide', 4);
  await page.goto('/');
  const stage = page.locator(stageSelector);
  const title = stage.locator('[data-gallery-caption] h2');
  const left = stage.locator('[data-gallery-photo]').nth(1).getByRole('img');
  await expect(title).toHaveText('Slide exhibit 1');
  await expect(left).toHaveAttribute('alt', 'Alt 2');
  // Focus trong gallery tạm dừng autoplay; dừng đồng hồ rồi blur để timer bắt đầu lại đúng mốc đã dừng.
  const controls = page.getByRole('group', { name: 'Điều khiển trình chiếu hiện vật' });
  await controls.getByRole('button', { name: 'Ảnh tiếp theo' }).focus();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1_000));
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

  // Ảnh ở ô trái trượt vào ô giữa sau mỗi lượt.
  await page.clock.runFor(3_900);
  await expect(title).toHaveText('Slide exhibit 1');
  await page.clock.runFor(200);
  await expect(title).toHaveText('Slide exhibit 2');
  await expect(stage.locator(primarySelector).getByRole('img')).toHaveAttribute('alt', 'Alt 2');

  await controls.getByRole('button', { name: 'Ảnh trước' }).click();
  await expect(title).toHaveText('Slide exhibit 1');
  await controls.getByRole('button', { name: 'Ảnh tiếp theo' }).click();
  await controls.getByRole('button', { name: 'Ảnh tiếp theo' }).click();
  await expect(title).toHaveText('Slide exhibit 3');

  await controls.getByRole('button', { name: 'Tạm dừng trình chiếu' }).click();
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.clock.runFor(20_000);
  await expect(title).toHaveText('Slide exhibit 3');
  await controls.getByRole('button', { name: 'Tiếp tục trình chiếu' }).click();
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.clock.runFor(4_100);
  await expect(title).toHaveText('Slide exhibit 4');
});

test('reduced motion keeps the gallery still and hides the pause control', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install();
  await installHeroSlides(page, 'Still', 4);
  await page.goto('/');
  const title = page.locator(`${stageSelector} [data-gallery-caption] h2`);
  await expect(title).toHaveText('Still exhibit 1');
  await page.clock.runFor(20_000);
  await expect(title).toHaveText('Still exhibit 1');
  await expect(page.getByRole('button', { name: 'Tạm dừng trình chiếu' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ảnh tiếp theo' }).click();
  await expect(title).toHaveText('Still exhibit 2');
});

test('on phones the room filter is one swipeable row and still filters', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await installHeroSlides(page, 'Filter');
  const longName = 'Phòng Công nghệ tiên tiến – Chinh phục không gian vũ trụ';
  await page.route('**/api/rooms', (route) => fulfillMuseum(route, envelope([
    roomSummaries[0], { ...roomSummaries[1], name: longName }, roomSummaries[2]])));
  await page.route('**/api/rooms/ceramics', (route) => fulfillMuseum(route, envelope({ ...roomB, name: longName, exhibits: [{
    ...roomB.exhibits[0], image: { id: '30000000-0000-4000-8000-000000000099', url: 'https://media.example/ceramic.svg',
      mimeType: 'image/svg+xml', sizeBytes: 128, rights: { source: null, author: null, license: null }, altText: { vi: 'Gốm', en: 'Ceramic' } },
  }] })));
  await page.goto('/');
  const filter = page.getByRole('group', { name: 'Khám phá theo phòng' });
  await expect(filter.getByRole('button')).toHaveCount(3);
  await filter.scrollIntoViewIfNeeded();
  expect((await filter.boundingBox())!.height).toBeLessThanOrEqual(48);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  if (process.env.PUBLIC_FOUNDATION_CAPTURE) await page.screenshot({ path: 'test-results/home-filter.png' });
  const room = filter.getByRole('button', { name: longName });
  await room.click();
  await expect(room).toHaveAttribute('aria-pressed', 'true');
  await expect(room).toBeInViewport({ ratio: 0.95 });
  await expect(page.locator('[data-gallery-photo]')).toHaveCount(1);
});
