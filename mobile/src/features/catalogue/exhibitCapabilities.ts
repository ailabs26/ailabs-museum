import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';

export interface ExhibitCapabilities {
  /** Có mô hình GLB công khai → xem 3D / AR. */
  model: boolean;
  /** Có ít nhất một bản thuyết minh (vi/en) có URL. */
  audio: boolean;
  /** Số điểm khám phá (hotspot) đã xuất bản. */
  hotspots: number;
}

/** Năng lực hiển thị của một hiện vật, dùng chung cho badge card, bộ lọc catalogue và trang chi tiết. */
export function getExhibitCapabilities(exhibit: PublicRoomExhibitPayload): ExhibitCapabilities {
  return {
    model: Boolean(exhibit.model?.url),
    audio: Boolean(exhibit.audio?.vi?.audio.url.trim() || exhibit.audio?.en?.audio.url.trim()),
    hotspots: exhibit.hotspots?.length ?? 0,
  };
}
