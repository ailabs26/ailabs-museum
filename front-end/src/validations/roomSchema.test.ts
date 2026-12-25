import { describe, expect, it } from 'vitest';
import { publicModelSchema, roomDetailSchema, roomListSchema } from './roomSchema';

const ROOM = 'b1111111-1111-4111-8111-111111111111';
const EXHIBIT = 'a1111111-1111-4111-8111-111111111111';
const HASH = 'a'.repeat(64);
const model = { id: EXHIBIT, storageKey: 'models/trong.glb', sizeBytes: 10, checksumSha256: HASH, url: `/rooms/phong/exhibits/${EXHIBIT}/model?version=${HASH}` };
const exhibit = {
  id: EXHIBIT, revisionId: EXHIBIT, roomId: ROOM, displayOrder: 0, name: 'Trống đồng', description: '', transcript: null,
  placeholderShape: 'box', placeholderColor: '#aabbcc', model: null, image: null, audio: null, hotspots: [],
};
const room = { id: ROOM, slug: 'phong', name: 'Phòng', description: null };
const detail = (overrides: object = {}) => ({ ...room, exhibits: [{ ...exhibit, ...overrides }] });
const accepts = (overrides: object) => roomDetailSchema.safeParse(detail(overrides)).success;

describe('roomDetailSchema', () => {
  it('nhận payload tối thiểu và payload đủ model khớp phòng/hiện vật/phiên bản', () => {
    expect(accepts({})).toBe(true);
    expect(accepts({ model })).toBe(true);
  });

  it.each([
    ['hiện vật thuộc phòng khác', { roomId: EXHIBIT }],
    ['tọa độ thiếu trục', { positionX: 1, positionY: 2 }],
    ['tọa độ vô cực', { positionX: Infinity, positionY: 0, positionZ: 0 }],
    ['scale bằng 0', { scale: { x: 1, y: 0, z: 1 } }],
    ['màu sai định dạng', { placeholderColor: 'red' }],
    ['hình khối lạ', { placeholderShape: 'pyramid' }],
    ['tên rỗng', { name: '' }],
    ['URL model của phòng khác', { model: { ...model, url: model.url.replace('/phong/', '/khac/') } }],
    ['URL model khác phiên bản', { model: { ...model, url: model.url.replace(HASH, 'b'.repeat(64)) } }],
  ])('từ chối: %s', (_name, overrides) => {
    expect(accepts(overrides)).toBe(false);
  });

  it('từ chối URL ảnh javascript:/tương đối', () => {
    const image = (url: string) => ({ image: { id: EXHIBIT, url, mimeType: 'image/png', sizeBytes: 1, rights: { source: null, author: null, license: null }, altText: { vi: null, en: null } } });
    expect(accepts(image('https://cdn.test/a.png'))).toBe(true);
    for (const url of ['javascript:alert(1)', '/a.png', 'data:image/png;base64,AA']) expect(accepts(image(url))).toBe(false);
  });

  it('từ chối id hiện vật trùng', () => {
    expect(roomDetailSchema.safeParse({ ...room, exhibits: [exhibit, exhibit] }).success).toBe(false);
  });
});

describe('roomListSchema / publicModelSchema', () => {
  it('danh sách phòng không được trùng id hoặc slug', () => {
    expect(roomListSchema.safeParse([room, { ...room, id: EXHIBIT, slug: 'khac' }]).success).toBe(true);
    expect(roomListSchema.safeParse([room, { ...room, id: EXHIBIT }]).success).toBe(false);
    expect(roomListSchema.safeParse([room, { ...room, slug: 'khac' }]).success).toBe(false);
  });

  it.each(['../secret.glb', 'a/../b.glb', '/a.glb', 'a//b.glb', 'a.gltf', 'a b.glb'])('storageKey không an toàn: %s', (storageKey) => {
    expect(publicModelSchema.safeParse({ ...model, storageKey }).success).toBe(false);
  });

  it('giới hạn dung lượng model 128 MB', () => {
    expect(publicModelSchema.safeParse({ ...model, sizeBytes: 128 * 1024 * 1024 }).success).toBe(true);
    expect(publicModelSchema.safeParse({ ...model, sizeBytes: 128 * 1024 * 1024 + 1 }).success).toBe(false);
  });
});
