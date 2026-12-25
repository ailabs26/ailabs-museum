import { mediaVariantUrl, pickImageUrl } from './imageVariant';

const image = { url: 'https://x.test/a.jpg?version=1', width: 2000, variantWidths: [1280, 320, 640] };

it('picks the smallest variant that still covers the frame', () => {
  expect(pickImageUrl(image, 150, 2)).toBe('https://x.test/a.jpg?version=1&w=320');
  expect(pickImageUrl(image, 300, 2)).toBe('https://x.test/a.jpg?version=1&w=640');
  // Mật độ trên 2 không kéo thêm dung lượng.
  expect(pickImageUrl(image, 300, 3)).toBe('https://x.test/a.jpg?version=1&w=640');
});

it('falls back to the original when variants are missing or too small', () => {
  expect(pickImageUrl({ url: 'https://x.test/a.jpg' }, 300, 2)).toBe('https://x.test/a.jpg');
  expect(pickImageUrl(image, 900, 2)).toBe(image.url);
  expect(mediaVariantUrl('/a.jpg#x', 320)).toBe('/a.jpg?w=320#x');
});
