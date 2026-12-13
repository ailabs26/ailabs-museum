import { expect, it } from 'vitest';
import { getGalleryTheme } from './galleryTheme';

it.each([
  ['phong-lich-su-quan-su-viet-nam', 'relief'],
  ['phong-lich-su-phong-khong-khong-quan', 'wing'],
  ['phong-cong-nghe-tien-tien', 'orbit'],
  ['phong-lich-su-viet-nam', 'imperial'],
  ['phong-nghe-thuat-viet-nam', 'lotus'],
])('uses the published identity %s', (slug, motif) => {
  expect(getGalleryTheme(slug).motif).toBe(motif);
});

it.each(['bo-suu-tap-glb', 'Phòng Nghệ thuật Việt Nam', 'constructor', undefined])('defaults %s to neutral AURA', slug => {
  expect(getGalleryTheme(slug).motif).toBe('aura');
});
