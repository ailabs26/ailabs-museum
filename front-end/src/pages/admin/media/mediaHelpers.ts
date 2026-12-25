import {
  MEDIA_KIND_LABEL,
  MEDIA_STATE_LABEL,
  type ListMediaParams,
  type MediaItem,
  type MediaKind,
  type MediaProcessingState,
  type UpdateMediaInput,
} from '@/services/media.service';
import { mediaVariantUrl } from '@/shared/components/media/responsive-image';

export const MEDIA_PAGE_SIZE = 15;

export const KIND_OPTIONS = (Object.keys(MEDIA_KIND_LABEL) as MediaKind[]).map((value) => ({
  value,
  label: MEDIA_KIND_LABEL[value],
}));

export const STATE_OPTIONS = (Object.keys(MEDIA_STATE_LABEL) as MediaProcessingState[]).map((value) => ({
  value,
  label: MEDIA_STATE_LABEL[value],
}));

export const STATE_COLOR: Record<MediaProcessingState, string> = {
  pending: 'gray',
  ready: 'teal',
  failed: 'red',
  quarantined: 'orange',
};

export interface MetadataFormValues {
  altText: string;
  source: string;
  author: string;
  license: string;
}

/** Chuỗi rỗng sau trim → `null` (xóa giá trị), để back-end không lưu khoảng trắng. */
export const orNull = (value: string): string | null => value.trim() || null;

export function createInitialMediaMetadataValues(): MetadataFormValues {
  return { altText: '', source: '', author: '', license: '' };
}

export function toMediaMetadataValues(media: Pick<MediaItem, 'altText' | 'source' | 'author' | 'license'>): MetadataFormValues {
  return {
    altText: media.altText ?? '',
    source: media.source ?? '',
    author: media.author ?? '',
    license: media.license ?? '',
  };
}

export const MEDIA_METADATA_VALIDATORS = {
  altText: (v: string) => (v.length > 240 ? 'Tối đa 240 ký tự' : null),
  source: (v: string) => (v.length > 500 ? 'Tối đa 500 ký tự' : null),
  author: (v: string) => (v.length > 200 ? 'Tối đa 200 ký tự' : null),
  license: (v: string) => (v.length > 1000 ? 'Tối đa 1000 ký tự' : null),
};

export function buildMediaUpdateInput(values: MetadataFormValues): UpdateMediaInput {
  return {
    altText: orNull(values.altText),
    source: orNull(values.source),
    author: orNull(values.author),
    license: orNull(values.license),
  };
}

export function buildMediaListParams({
  page,
  search,
  kindFilter,
  stateFilter,
  trash,
}: {
  page: number;
  search: string;
  kindFilter: MediaKind | null;
  stateFilter: MediaProcessingState | null;
  trash: boolean;
}): ListMediaParams {
  return {
    page,
    pageSize: MEDIA_PAGE_SIZE,
    q: search.trim() || undefined,
    kind: kindFilter ?? undefined,
    state: stateFilter ?? undefined,
    deleted: trash || undefined,
  };
}

/** Chọn URL bản thu nhỏ bé nhất cho ảnh đang hoạt động; media đã xóa hoặc không phải ảnh trả `null`. */
export function resolveMediaThumbnailUrl(
  media: Pick<MediaItem, 'kind' | 'url' | 'variantWidths'>,
  trash = false,
): string | null {
  if (trash || media.kind !== 'image' || !media.url) return null;
  return media.variantWidths?.length ? mediaVariantUrl(media.url, media.variantWidths[0]) : media.url;
}
