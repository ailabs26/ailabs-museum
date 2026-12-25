import type { ExhibitQrTarget } from '@/components/cms/ExhibitQrModal';
import { toHotspotFormValues, toHotspotPayload, validateHotspots } from '@/helpers/exhibitHotspots';
import type { HotspotFormValue } from '@/helpers/exhibitHotspots';
import { toExhibitTranslations, translatedField, type ExhibitTranslations } from '@/helpers/exhibitTranslations';
import { hasMediaRights } from '@/helpers/mediaLibrary';
import type {
  BilingualText,
  CreateExhibitInput,
  ExhibitDetail,
  ExhibitRow,
  ExhibitStatus,
  ListExhibitsParams,
  RevisionMediaItem,
  RevisionMediaSlot,
  RevisionState,
} from '@/services/exhibits.service';
import type { RoomStatus } from '@/services/rooms.service';

export const EXHIBITS_PAGE_SIZE = 15;

export type ExhibitViewMode = 'table' | 'card';

export type EditLoadState = 'ready' | 'loading' | 'error';

export type MediaSlotField =
  | 'modelId'
  | 'imageId'
  | 'audioViId'
  | 'audioEnId'
  | 'subtitleViId'
  | 'subtitleEnId';

export interface ExhibitFormValues {
  roomId: string;
  nameVi: string;
  nameEn: string;
  descriptionVi: string;
  descriptionEn: string;
  displayOrder: number;
  positionX: number;
  positionY: number;
  positionZ: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  placeholderShape: string;
  placeholderColor: string;
  modelId: string | null;
  imageId: string | null;
  audioViId: string | null;
  audioEnId: string | null;
  subtitleViId: string | null;
  subtitleEnId: string | null;
  altTextVi: string;
  altTextEn: string;
  transcriptVi: string;
  transcriptEn: string;
  translations: ExhibitTranslations;
  hotspots: HotspotFormValue[];
}

/** Thứ tự & nhãn slot trong panel xem trước (khớp 6 slot của revision). */
export const PREVIEW_SLOTS: { slot: RevisionMediaSlot; label: string }[] = [
  { slot: 'model', label: 'Model 3D' },
  { slot: 'image', label: 'Hình ảnh' },
  { slot: 'audioVi', label: 'Audio thuyết minh (Tiếng Việt)' },
  { slot: 'audioEn', label: 'Audio thuyết minh (English)' },
  { slot: 'subtitleVi', label: 'Phụ đề (Tiếng Việt)' },
  { slot: 'subtitleEn', label: 'Phụ đề (English)' },
];

export const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'Tất cả xuất bản' },
  { value: 'draft', label: 'Bản nháp (draft)' },
  { value: 'published', label: 'Đã xuất bản (published)' },
];

export const SHAPE_OPTIONS = [
  { value: 'box', label: 'Khối hộp chữ nhật (Box)' },
  { value: 'sphere', label: 'Khối cầu (Sphere)' },
  { value: 'cylinder', label: 'Khối trụ (Cylinder)' },
  { value: 'cone', label: 'Khối nón (Cone)' },
  { value: 'torus', label: 'Khối xuyến (Torus)' },
];

export const REVISION_STATE_COLOR: Record<RevisionState, string> = {
  draft: 'gray',
  in_review: 'yellow',
  approved: 'teal',
  rejected: 'red',
};

export const REVISION_STATE_LABEL: Record<RevisionState, string> = {
  draft: 'Bản nháp',
  in_review: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Bị từ chối',
};

export function deletionBlock(exhibit: ExhibitRow, revisions: ExhibitDetail['revisions'] = []): string | null {
  if (
    exhibit.publishedRevisionId ||
    exhibit.visibility === 'visible' ||
    exhibit.revisionState === 'approved' ||
    revisions.some((r) => r.state === 'approved')
  ) {
    return 'Hiện vật có lịch sử xuất bản hoặc phê duyệt nên không thể xóa. Có thể ẩn hiện vật đang công khai khỏi bảo tàng.';
  }
  return exhibit.revisionState === 'in_review' || revisions.some((r) => r.state === 'in_review')
    ? 'Hiện vật có phiên bản đang chờ kiểm duyệt, không thể xóa.'
    : null;
}

/** Mọi ô trống → `null` (xóa trên server); ngược lại gửi bản đã trim, bỏ ngôn ngữ rỗng. */
export function toBilingual(vi: string, en: string, translated: BilingualText): BilingualText | null {
  const value = { vi: vi.trim() || undefined, en: en.trim() || undefined, ...translated };
  return Object.values(value).some(Boolean) ? value : null;
}

export function createInitialExhibitFormValues(): ExhibitFormValues {
  return {
    roomId: '',
    nameVi: '',
    nameEn: '',
    descriptionVi: '',
    descriptionEn: '',
    displayOrder: 1,
    positionX: 0,
    positionY: 0,
    positionZ: 0,
    rotationX: 0,
    rotationY: 0,
    rotationZ: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    placeholderShape: 'box',
    placeholderColor: '#8b7355',
    modelId: null,
    imageId: null,
    audioViId: null,
    audioEnId: null,
    subtitleViId: null,
    subtitleEnId: null,
    altTextVi: '',
    altTextEn: '',
    transcriptVi: '',
    transcriptEn: '',
    translations: toExhibitTranslations(),
    hotspots: [],
  };
}

export function getDisplayText(val: unknown, lang: 'vi' | 'en' = 'vi'): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null) {
    const obj = val as Record<string, string>;
    return obj[lang] || obj.vi || obj.en || '';
  }
  return String(val);
}

/** Lấy đúng một ngôn ngữ (không lấy ngôn ngữ kia thay thế) — chuỗi thuần coi là tiếng Việt. */
export function getLocalizedText(val: unknown, lang: 'vi' | 'en'): string {
  if (typeof val === 'string') return lang === 'vi' ? val : '';
  if (val && typeof val === 'object') {
    const text = (val as Record<string, unknown>)[lang];
    return typeof text === 'string' ? text : '';
  }
  return '';
}

export function toExhibitFormValues(detail: ExhibitDetail): ExhibitFormValues {
  const content = detail.content;
  const pos = content.position || { x: 0, y: 0, z: 0 };
  const rot = content.rotation || { x: 0, y: 0, z: 0 };
  const scale = content.scale || { x: 1, y: 1, z: 1 };

  return {
    roomId: detail.roomId,
    nameVi: getLocalizedText(content.name, 'vi'),
    nameEn: getLocalizedText(content.name, 'en'),
    descriptionVi: getLocalizedText(content.description, 'vi'),
    descriptionEn: getLocalizedText(content.description, 'en'),
    displayOrder: detail.displayOrder ?? 1,
    positionX: pos.x,
    positionY: pos.y,
    positionZ: pos.z,
    rotationX: rot.x,
    rotationY: rot.y,
    rotationZ: rot.z,
    scaleX: scale.x,
    scaleY: scale.y,
    scaleZ: scale.z,
    placeholderShape: content.placeholderShape || 'box',
    placeholderColor: content.placeholderColor || '#8b7355',
    modelId: content.modelId ?? null,
    imageId: content.imageId ?? null,
    audioViId: content.audioViId ?? content.audioId ?? null,
    audioEnId: content.audioEnId ?? null,
    subtitleViId: content.subtitleViId ?? null,
    subtitleEnId: content.subtitleEnId ?? null,
    altTextVi: getLocalizedText(content.altText, 'vi'),
    altTextEn: getLocalizedText(content.altText, 'en'),
    transcriptVi: getLocalizedText(content.transcript, 'vi'),
    transcriptEn: getLocalizedText(content.transcript, 'en'),
    translations: toExhibitTranslations(content),
    hotspots: toHotspotFormValues(detail.hotspots),
  };
}

export function validateExhibitFormValues(values: ExhibitFormValues): Record<string, string> {
  const errors: Record<string, string> = validateHotspots(values.hotspots);
  if (values.roomId.trim().length === 0) errors.roomId = 'Vui lòng chọn phòng trưng bày';
  if (values.nameVi.trim().length === 0) errors.nameVi = 'Tên tiếng Việt không được để trống';
  if (values.scaleX <= 0) errors.scaleX = 'Scale X phải lớn hơn 0';
  if (values.scaleY <= 0) errors.scaleY = 'Scale Y phải lớn hơn 0';
  if (values.scaleZ <= 0) errors.scaleZ = 'Scale Z phải lớn hơn 0';
  return errors;
}

/** Payload lưu bản nháp từ giá trị form — dùng chung cho nút Lưu và autosave (VT-079). */
export function buildExhibitPayload(values: ExhibitFormValues): CreateExhibitInput {
  return {
    roomId: values.roomId,
    name: {
      vi: values.nameVi.trim(),
      en: values.nameEn.trim() || undefined,
      ...translatedField(values.translations, 'name'),
    },
    description: {
      vi: values.descriptionVi.trim(),
      en: values.descriptionEn.trim() || undefined,
      ...translatedField(values.translations, 'description'),
    },
    displayOrder: values.displayOrder,
    position: {
      x: values.positionX,
      y: values.positionY,
      z: values.positionZ,
    },
    rotation: {
      x: values.rotationX,
      y: values.rotationY,
      z: values.rotationZ,
    },
    scale: {
      x: values.scaleX,
      y: values.scaleY,
      z: values.scaleZ,
    },
    placeholderShape: values.placeholderShape,
    placeholderColor: values.placeholderColor,
    // Slot: id = gắn/thay, null = tháo (file không bị xóa).
    modelId: values.modelId,
    imageId: values.imageId,
    audioViId: values.audioViId,
    audioEnId: values.audioEnId,
    subtitleViId: values.subtitleViId,
    subtitleEnId: values.subtitleEnId,
    altText: toBilingual(values.altTextVi, values.altTextEn, translatedField(values.translations, 'altText')),
    transcript: toBilingual(values.transcriptVi, values.transcriptEn, translatedField(values.translations, 'transcript')),
    hotspots: toHotspotPayload(values.hotspots),
  };
}

/** Danh sách phòng chỉ gồm phòng chưa xóa: hiện vật trong thùng rác có thể thuộc phòng đã xóa. */
export function formatRoomLabel(roomId: string, roomMap: ReadonlyMap<string, string>, trash: boolean): string {
  return roomMap.get(roomId) ?? (trash ? 'Phòng đã xóa' : roomId.slice(0, 8));
}

export function buildExhibitQrTarget(
  exhibit: ExhibitRow,
  rooms?: ReadonlyArray<{ id: string; status: RoomStatus }>,
): ExhibitQrTarget {
  const roomStatus = rooms?.find((room) => room.id === exhibit.roomId)?.status;
  return {
    id: exhibit.id,
    name: getDisplayText(exhibit.content.name, 'vi'),
    isPublic: exhibit.status === 'published' && exhibit.visibility === 'visible' && roomStatus === 'active',
    roomStatus,
  };
}

export function buildExhibitsListParams({
  page,
  search,
  statusFilter,
  roomFilter,
  trash,
}: {
  page: number;
  search: string;
  statusFilter: string;
  roomFilter: string;
  trash: boolean;
}): ListExhibitsParams {
  return {
    page,
    pageSize: EXHIBITS_PAGE_SIZE,
    q: search.trim() || undefined,
    status: statusFilter !== 'all' ? (statusFilter as ExhibitStatus) : undefined,
    roomId: roomFilter !== 'all' ? roomFilter : undefined,
    deleted: trash || undefined,
  };
}

export function buildExhibitsExportParams({
  format,
  search,
  statusFilter,
  roomFilter,
}: {
  format: 'csv' | 'json';
  search: string;
  statusFilter: string;
  roomFilter: string;
}): { format: 'csv' | 'json'; q?: string; status?: ExhibitStatus; roomId?: string } {
  return {
    format,
    q: search.trim() || undefined,
    status: statusFilter !== 'all' ? (statusFilter as ExhibitStatus) : undefined,
    roomId: roomFilter !== 'all' ? roomFilter : undefined,
  };
}

export function sortExhibitHotspots(hotspots: ExhibitDetail['hotspots']): ExhibitDetail['hotspots'] {
  return [...hotspots].sort((a, b) => a.displayOrder - b.displayOrder);
}

export function getExhibitPublishBadge(
  exhibit: Pick<ExhibitRow, 'status' | 'visibility' | 'publishedRevisionId'>,
  compact = false,
): { color: string; variant: 'filled' | 'light'; label: string } {
  if (exhibit.status === 'published') {
    return { color: 'teal', variant: 'filled', label: 'Đã xuất bản' };
  }
  if (exhibit.visibility === 'hidden' && exhibit.publishedRevisionId) {
    return { color: 'gray', variant: 'light', label: compact ? 'Đã XB · Ẩn' : 'Đã xuất bản · Đang ẩn' };
  }
  return { color: 'gray', variant: 'light', label: 'Bản nháp' };
}

export interface PreviewSlotMeta {
  media: RevisionMediaItem;
  subtitle: RevisionMediaItem | null;
  altText: string | null;
  unavailable: boolean;
  hasRights: boolean;
}

export function getPreviewSlotMeta(detail: ExhibitDetail, slot: RevisionMediaSlot): PreviewSlotMeta | null {
  const media = detail.media?.[slot] ?? null;
  if (!media) return null;
  const subtitle =
    slot === 'audioVi' ? (detail.media?.subtitleVi ?? null) : slot === 'audioEn' ? (detail.media?.subtitleEn ?? null) : null;
  const altText = slot === 'image' ? getLocalizedText(detail.content.altText, 'vi') || media.altText : null;
  return {
    media,
    subtitle,
    altText,
    unavailable: media.isDeleted || media.processingState !== 'ready',
    hasRights: hasMediaRights(media),
  };
}
