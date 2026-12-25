import { expect, test } from '@playwright/test';
import { fulfillMuseum, installMuseumApi } from './fixtures/museumApi';
import { envelope, roomA } from './fixtures/museumContent';
import { zoomedDetail } from './fixtures/museumUi';

test('a footer link resets native scroll even before Lenis receives the scroll event', async ({ page }) => {
  await installMuseumApi(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/\blenis\b/);
  const footerLink = page.locator('footer a[href="/collection"]');
  const previous = await footerLink.evaluate((link: HTMLAnchorElement) => {
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' });
    const offset = window.scrollY;
    link.click();
    return offset;
  });
  expect(previous).toBeGreaterThan(0);
  await expect(page).toHaveURL(/\/collection$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('desktop portrait layer moves with scroll while the cover keeps its height', async ({ page }) => {
  await installMuseumApi(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const supported = await page.evaluate(() => CSS.supports('animation-timeline', 'view()')
    && CSS.supports('animation-range', 'entry'));
  test.skip(!supported, 'The browser uses the static cover fallback');

  const cover = page.locator('[data-motion-depth]');
  const photo = cover.locator('img');
  const verticalOffset = () => photo.evaluate((image) => new DOMMatrixReadOnly(getComputedStyle(image).transform).m42);

  await expect(page.getByRole('main').getByRole('link', { name: 'Tham quan 3D', exact: true })).toBeInViewport();
  await expect(photo).toHaveCSS('animation-name', 'aura-photo-depth');
  const coverHeight = (await cover.boundingBox())!.height;
  // The CSS view timeline can start at a fractional translation even at scrollY = 0.
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  const initialOffset = await verticalOffset();

  await page.evaluate(() => window.scrollTo(0, 300));
  await expect.poll(verticalOffset).toBeGreaterThan(10);
  expect((await cover.boundingBox())!.height).toBe(coverHeight);

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect.poll(verticalOffset).toBe(initialOffset);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(photo).toHaveCSS('animation-name', 'none');
  await expect(photo).toHaveCSS('transform', 'none');
});

test('exhibit photos respond to hover and keyboard focus keeps the card readable', async ({ page }) => {
  await installMuseumApi(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const item = {
    ...roomA.exhibits[0],
    image: {
      id: '30000000-0000-4000-8000-000000000001',
      url: 'https://museum.test/preview.svg',
      mimeType: 'image/svg+xml',
      sizeBytes: 128,
      rights: { source: null, author: null, license: null },
      altText: { vi: 'Ảnh thẻ hiện vật', en: 'Exhibit card poster' },
    },
  };
  await page.route('**/api/rooms/sculpture', (route) => fulfillMuseum(route, envelope({ ...roomA, exhibits: [item] })));
  await page.route('https://museum.test/preview.svg', (route) => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><circle cx="200" cy="150" r="80" fill="#af6f42"/></svg>',
  }));
  await page.goto('/collection');
  const card = page.getByRole('listitem').filter({ has: page.getByRole('img', { name: 'Ảnh thẻ hiện vật' }) });
  const image = card.getByRole('img');
  const scale = () => image.evaluate((element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).a);

  await card.hover();
  await expect.poll(scale).toBeGreaterThan(1.04);
  const link = card.getByRole('link', { name: `Xem chi tiết ${item.name}` });
  await link.focus();
  await expect(link).toBeFocused();
  await expect(card).toHaveCSS('opacity', '1');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(card).toHaveCSS('animation-name', 'none');
  await expect(image).toHaveCSS('transform', 'none');
});

test('mobile keeps the cover photo static and the CTA available', async ({ page }) => {
  await installMuseumApi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('[data-motion-depth] img')).toHaveCSS('transform', 'none');
  await expect(page.getByRole('main').getByRole('link', { name: 'Tham quan 3D', exact: true })).toBeInViewport();
});

test('lower sections reveal on scroll in page order and stay readable with reduced motion', async ({ page }) => {
  await installMuseumApi(page);
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/tour');
  const cards = page.locator('#museum-catalogue li');
  await expect(cards).toHaveCount(5);
  const last = cards.last();
  // Chưa cuộn tới: còn ẩn, chờ hiện.
  await expect(last).not.toHaveAttribute('data-revealed');
  await expect(last).toHaveCSS('opacity', '0');

  await last.scrollIntoViewIfNeeded();
  await expect(last).toHaveAttribute('data-revealed', 'true');
  await expect(last).toHaveCSS('animation-name', 'aura-reveal');
  await expect(last).toHaveCSS('opacity', '1');
  // Cùng một lượt thì thẻ sau hiện trễ hơn thẻ trước.
  const delays = await cards.evaluateAll((items) => items
    .filter((item) => item.getBoundingClientRect().top < innerHeight)
    .map((item) => parseFloat(getComputedStyle(item).getPropertyValue('--aura-reveal-delay'))));
  expect(delays).toEqual([...delays].sort((left, right) => left - right));

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(cards.last()).toHaveCSS('opacity', '1');
  await expect(cards.last()).toHaveCSS('animation-name', 'none');
  await expect(page.locator('html')).not.toHaveAttribute('data-reveal');
});

test('focusing a card that has not revealed yet shows it in place so the press is not lost', async ({ page }) => {
  await installMuseumApi(page);
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/tour');
  const card = page.locator('#museum-catalogue li').last();
  await expect(card).toHaveCSS('opacity', '0');
  // Chuột nhấn xuống cũng focus nút: thẻ phải hiện tại chỗ, không trượt lên từ thấp hơn 48px giữa lúc đang bấm.
  const button = card.getByRole('button', { name: /^Xem chi tiết / });
  await button.focus();
  await expect(card).toHaveAttribute('data-revealed', 'instant');
  await expect(card).toHaveCSS('animation-name', 'none');
  await expect(card).toHaveCSS('opacity', '1');
  await button.click();
  await expect(zoomedDetail(page)).toBeVisible();
});
