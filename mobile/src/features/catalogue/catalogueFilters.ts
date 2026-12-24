import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { getExhibitCapabilities } from './exhibitCapabilities';

export type CatalogueFilter = 'all' | 'audio' | 'model' | 'hotspots' | 'saved';
export type CatalogueLayout = 'grid' | 'list';

export const CATALOGUE_FILTERS: readonly CatalogueFilter[] = ['all', 'audio', 'model', 'hotspots', 'saved'];

/** Chữ thường, bỏ dấu tiếng Việt (kể cả đ) để "binh gom" khớp "Bình gốm". */
export function normalizeSearchText(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
}

export function matchesCatalogueFilter(
  exhibit: PublicRoomExhibitPayload, filter: CatalogueFilter, isSaved?: (exhibitId: string) => boolean,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'saved') return isSaved?.(exhibit.id) ?? false;
  const capabilities = getExhibitCapabilities(exhibit);
  if (filter === 'audio') return capabilities.audio;
  if (filter === 'model') return capabilities.model;
  return capabilities.hotspots > 0;
}

/**
 * Lọc hiện vật trong phòng theo năng lực + từ khóa (tên, mô tả đã bản địa hóa), giữ nguyên thứ tự trưng bày.
 * Từ khóa rỗng/chỉ khoảng trắng không lọc gì.
 */
export function filterCatalogue<T extends PublicRoomExhibitPayload>(
  exhibits: readonly T[],
  filter: CatalogueFilter,
  query: string,
  isSaved?: (exhibitId: string) => boolean,
): T[] {
  const needle = normalizeSearchText(query);
  return exhibits.filter((exhibit) => matchesCatalogueFilter(exhibit, filter, isSaved) && (!needle
    || normalizeSearchText(`${exhibit.name} ${exhibit.description}`).includes(needle)));
}
