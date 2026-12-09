import { describe, expect, it } from 'vitest';
import { imageSrcSet, mediaVariantUrl, responsiveFields } from './responsive-image';

const url = 'https://api.example/media/uploads/images/a.jpg';

describe('mediaVariantUrl', () => {
  it('thêm ?w= và giữ query chữ ký sẵn có', () => {
    expect(mediaVariantUrl(url, 320)).toBe(`${url}?w=320`);
    expect(mediaVariantUrl(`${url}?exp=1&sig=ab`, 640)).toBe(`${url}?exp=1&sig=ab&w=640`);
  });
  it('URL tương đối vẫn dựng được', () => {
    expect(mediaVariantUrl('/media/a.jpg', 320)).toBe('/media/a.jpg?w=320');
    expect(mediaVariantUrl('/media/a.jpg?exp=1', 320)).toBe('/media/a.jpg?exp=1&w=320');
  });
});

describe('imageSrcSet', () => {
  it('các bản thu nhỏ + ảnh gốc ở độ rộng thật', () => {
    expect(imageSrcSet(url, { width: 1600, variantWidths: [320, 640, 1280] }))
      .toBe(`${url}?w=320 320w, ${url}?w=640 640w, ${url}?w=1280 1280w, ${url} 1600w`);
  });
  it('không có bản thu nhỏ hoặc chưa biết kích thước → undefined (chỉ dùng src)', () => {
    expect(imageSrcSet(url, {})).toBeUndefined();
    expect(imageSrcSet(url, { width: 1600, variantWidths: [] })).toBeUndefined();
    expect(imageSrcSet(url, { width: null, variantWidths: [320] })).toBeUndefined();
    expect(imageSrcSet(url, { width: 300, variantWidths: [320] })).toBeUndefined();
  });
});

describe('responsiveFields', () => {
  it('chỉ trả trường khi có bản thu nhỏ, để object ảnh cũ giữ nguyên shape', () => {
    expect(responsiveFields({ width: 900, variantWidths: [320, 640] })).toEqual({ width: 900, variantWidths: [320, 640] });
    expect(responsiveFields({ width: 900, variantWidths: [] })).toEqual({});
    expect(responsiveFields(null)).toEqual({});
  });
});
