import { describe, expect, it } from 'vitest';
import type { RoomRow } from '@/services/rooms.service';
import {
  buildCreateRoomInput,
  buildRoomsListParams,
  buildUpdateRoomInput,
  createInitialRoomFormValues,
  roomDeleteBlock,
  ROOMS_PAGE_SIZE,
  toKebabCase,
  toRoomFormValues,
  validateRoomName,
  validateRoomSlug,
} from './roomHelpers';

function makeRoom(overrides: Partial<RoomRow> = {}): RoomRow {
  return {
    id: 'room-1',
    slug: 'van-hoa-dong-son',
    name: 'Phòng Văn Hóa Đông Sơn',
    description: 'Không gian trưng bày đồ đồng',
    status: 'active',
    exhibitsCount: 3,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
    ...overrides,
  };
}

describe('roomHelpers', () => {
  it('converts Vietnamese names with diacritics and đ/Đ into kebab-case slugs', () => {
    expect(toKebabCase('Phòng Khám Phá Văn Hóa Đông Sơn')).toBe('phong-kham-pha-van-hoa-dong-son');
    expect(toKebabCase('  Đại Việt — Thế kỷ XI–XIV!  ')).toBe('dai-viet-the-ky-xi-xiv');
    expect(toKebabCase('---Room 01 / 02---')).toBe('room-01-02');
    expect(toKebabCase('   ')).toBe('');
  });

  it('enforces BR-20 deletion block only outside trash mode', () => {
    expect(roomDeleteBlock({ exhibitsCount: 0 }, false)).toBeNull();
    expect(roomDeleteBlock({ exhibitsCount: 4 }, false)).toBe('Phòng chứa 4 hiện vật (BR-20)');
    expect(roomDeleteBlock({ exhibitsCount: 4 }, true)).toBeNull();
  });

  it('validates room name and kebab-case slug on create while skipping slug validation on edit', () => {
    expect(validateRoomName('   ')).toBe('Tên phòng không được để trống');
    expect(validateRoomName('Phòng 1')).toBeNull();

    expect(validateRoomSlug('', false)).toBe('Slug không được để trống');
    expect(validateRoomSlug('Phong_1', false)).toContain('kebab-case');
    expect(validateRoomSlug('a'.repeat(121), false)).toBe('Slug không được vượt quá 120 ký tự');
    expect(validateRoomSlug('phong-dong-son-01', false)).toBeNull();
    expect(validateRoomSlug('INVALID SLUG', true)).toBeNull();
  });

  it('hydrates room form values and builds trimmed create/update payloads', () => {
    const values = toRoomFormValues(
      makeRoom({
        description: null,
        translations: { name: { en: 'Dong Son Room' }, description: { en: 'Bronze gallery' } },
      }),
    );
    expect(values.description).toBe('');
    expect(values.translations.en).toEqual({ name: 'Dong Son Room', description: 'Bronze gallery' });

    const createValues = createInitialRoomFormValues();
    createValues.name = '  Phòng Gốm  ';
    createValues.slug = '  phong-gom  ';
    createValues.description = '   ';
    createValues.translations.en.name = '  Ceramics Room  ';

    expect(buildCreateRoomInput(createValues)).toEqual({
      name: 'Phòng Gốm',
      slug: 'phong-gom',
      description: undefined,
      translations: { name: { en: 'Ceramics Room' }, description: {} },
    });

    expect(
      buildUpdateRoomInput({
        ...createValues,
        description: '  Mô tả mới  ',
        status: 'archived',
      }),
    ).toEqual({
      name: 'Phòng Gốm',
      description: 'Mô tả mới',
      status: 'archived',
      translations: { name: { en: 'Ceramics Room' }, description: {} },
    });
  });

  it('builds rooms list query params matching pagination, filters, and trash mode', () => {
    expect(buildRoomsListParams({ page: 1, search: '  đông  ', statusFilter: 'all', trash: false })).toEqual({
      page: 1,
      pageSize: ROOMS_PAGE_SIZE,
      q: 'đông',
      status: undefined,
      deleted: undefined,
    });
    expect(buildRoomsListParams({ page: 3, search: '', statusFilter: 'archived', trash: true })).toEqual({
      page: 3,
      pageSize: ROOMS_PAGE_SIZE,
      q: undefined,
      status: 'archived',
      deleted: true,
    });
  });
});
