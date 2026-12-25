import {
  toRoomTranslationsInput,
  toRoomTranslationValues,
  type RoomTranslationValues,
} from '@/helpers/roomTranslations';
import type {
  CreateRoomInput,
  ListRoomsParams,
  RoomRow,
  RoomStatus,
  UpdateRoomInput,
} from '@/services/rooms.service';

export const ROOMS_PAGE_SIZE = 20;

export interface RoomFormValues {
  name: string;
  slug: string;
  description: string;
  status: RoomStatus;
  translations: RoomTranslationValues;
}

export const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'Tất cả trạng thái' },
  { value: 'active', label: 'Đang hoạt động (active)' },
  { value: 'archived', label: 'Đã lưu trữ (archived)' },
];

export const STATUS_FORM_OPTIONS = [
  { value: 'active', label: 'Đang hoạt động' },
  { value: 'archived', label: 'Đã lưu trữ' },
];

export function toKebabCase(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** BR-20: phòng còn hiện vật (đã bỏ qua hiện vật xóa mềm) thì không chọn để xóa được. Thùng rác: chọn được hết. */
export function roomDeleteBlock(room: Pick<RoomRow, 'exhibitsCount'>, trash: boolean): string | null {
  return !trash && room.exhibitsCount > 0 ? `Phòng chứa ${room.exhibitsCount} hiện vật (BR-20)` : null;
}

export function createInitialRoomFormValues(): RoomFormValues {
  return {
    name: '',
    slug: '',
    description: '',
    status: 'active',
    translations: toRoomTranslationValues(),
  };
}

export function toRoomFormValues(room: RoomRow): RoomFormValues {
  return {
    name: room.name,
    slug: room.slug,
    description: room.description ?? '',
    status: room.status,
    translations: toRoomTranslationValues(room.translations),
  };
}

export function validateRoomName(value: string): string | null {
  return value.trim().length === 0 ? 'Tên phòng không được để trống' : null;
}

export function validateRoomSlug(value: string, isEditing: boolean): string | null {
  if (isEditing) return null;
  if (!value || value.trim().length === 0) return 'Slug không được để trống';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.trim())) {
    return 'Slug phải ở định dạng kebab-case (chỉ gồm chữ thường, số và gạch ngang nối)';
  }
  if (value.trim().length > 120) return 'Slug không được vượt quá 120 ký tự';
  return null;
}

export function buildCreateRoomInput(values: RoomFormValues): CreateRoomInput {
  return {
    name: values.name.trim(),
    slug: values.slug.trim(),
    description: values.description.trim() || undefined,
    translations: toRoomTranslationsInput(values.translations),
  };
}

export function buildUpdateRoomInput(values: RoomFormValues): UpdateRoomInput {
  return {
    name: values.name.trim(),
    description: values.description.trim(),
    status: values.status,
    translations: toRoomTranslationsInput(values.translations),
  };
}

export function buildRoomsListParams({
  page,
  search,
  statusFilter,
  trash,
}: {
  page: number;
  search: string;
  statusFilter: string;
  trash: boolean;
}): ListRoomsParams {
  return {
    page,
    pageSize: ROOMS_PAGE_SIZE,
    q: search.trim() || undefined,
    status: statusFilter !== 'all' ? (statusFilter as RoomStatus) : undefined,
    deleted: trash || undefined,
  };
}
