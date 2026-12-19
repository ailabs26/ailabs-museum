import { afterEach, expect, it, vi } from 'vitest';
import { env } from '@/core/config/env';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { drawWallImage, wallStory } from './galleryStories';
import { getGalleryTheme } from './galleryTheme';

const theme = getGalleryTheme('phong-cong-nghe-tien-tien');
const imageId = '5163beb1-c0c6-42f8-830d-9ee990c6445e';
const credit = { key: 'ui.credits.image', label: 'Image', author: 'NASA, ESA, CSA', source: null,
  license: 'NASA Images and Media Usage Guidelines' };

afterEach(() => vi.unstubAllGlobals());

it('only uses reviewed, attributed public variants from the configured media route', () => {
  const href = 'http://localhost/';
  vi.stubGlobal('window', { location: { href } });
  const url = new URL(env.mediaBaseUrl + '/uploads/images/test.jpg', href).href;
  const image = { url, alt: 'Webb', variantWidths: [320, 640] };
  const exhibit: MuseumDisplay = { id: '1', shape: 'cube', color: '#000', position: [0, 0, 0], description: '',
    title: 'Webb', imageId, image, credits: [credit] };
  expect(wallStory(theme, 0, [exhibit], false)?.url).toBe(url + '?w=640');
  expect(wallStory(theme, 0, [exhibit], true)?.url).toBe(url + '?w=320');
  expect(wallStory(getGalleryTheme('unknown'), 0, [exhibit], true)).toBeUndefined();
  for (const override of [{ imageId: 'unreviewed' }, { credits: [] }, { credits: [{ ...credit, license: null }] },
    { image: { ...image, variantWidths: [] } }, { image: { ...image, url: 'https://example.org/media/uploads/images/test.jpg' } }]) {
    expect(wallStory(theme, 0, [{ ...exhibit, ...override }], false)).toBeUndefined();
  }
});

it.each([[800, 200], [200, 800]])('fits the complete %i × %i print without distortion', (naturalWidth, naturalHeight) => {
  const drawImage = vi.fn();
  const context = { drawImage, fillRect: vi.fn(), strokeRect: vi.fn(), fillText: vi.fn(), measureText: () => ({ width: 120 }) };
  drawWallImage(context as unknown as CanvasRenderingContext2D, theme, { naturalWidth, naturalHeight } as HTMLImageElement,
    { title: 'Print', author: 'Artist' });
  const [, x, y, w, h] = drawImage.mock.calls[0];
  expect(w / h).toBeCloseTo(naturalWidth / naturalHeight);
  expect(x + w / 2).toBeCloseTo(256);
  expect(y + h / 2).toBeCloseTo(245);
  expect(w).toBeLessThanOrEqual(458);
  expect(h).toBeLessThanOrEqual(408);
});
