import type { AppLocale } from '@/core/i18n/locales';
import type { MediaRights, PublicModel } from './glbSchema';

/** Persisted placement contract. Never infer publication bounds from the rendered shell. */
export const PLACEMENT_SIZE = { width: 14, depth: 16, height: 5 } as const;
export const MUSEUM_ROOM_SIZE = { width: 35, depth: 36, height: 12 } as const;

/** Kích thước chân bục vật lý dùng chung cho render 3D và bộ va chạm điều hướng. */
export const EXHIBIT_PLINTH_SIZE = {
  centerpieceRadius: 1.22,
  roundRadius: 0.76,
  squareWidth: 1.15,
} as const;

/** Kích thước nhãn hiện vật dùng khi kiểm tra hiện vật có vượt ra ngoài vỏ phòng hay không. */
export const EXHIBIT_LABEL_SIZE = {
  width: 1.25,
  height: 0.3125,
  depth: 0.75,
  centerpieceDepth: 1.24,
} as const;

/** Cao độ mặt bục trưng bày (m) — mô hình GLB, hotspot và camera focus dùng chung mốc này. */
export const ARTIFACT_BASE_Y = 1.14;

export type ExhibitPlaceholderShape =
  | 'sphere'
  | 'torus'
  | 'cone'
  | 'cube'
  | 'icosahedron'
  | 'cylinder';

export interface MuseumHotspotData {
  id: string;
  label: string;
  body: string;
  /** Tọa độ cục bộ của GLB nguồn hoặc tọa độ cục bộ display (m, Y hướng lên). */
  position?: [number, number, number];
}

export interface ExhibitPresentation {
  slotId?: import('./gallerySlots').GallerySlotId;
  mode?: 'pedestal' | 'floor' | 'suspended' | 'wall';
  /** Radians about world Y after source normalization. */
  yaw?: number;
  /** Dimensions of the verified presentation in its local frame, metres. */
  size?: [number, number, number];
  /** Local depth of the lowest measured contact, in presentation metres. */
  sillZ?: number;
  isFocal?: boolean;
  baseY: number;
  scale: number;
  footprintRadius: number;
}

export interface MuseumDisplay {
  id: string;
  revisionId?: string;
  roomId?: string;
  /** Thứ tự tham quan do CMS cấu hình (bảo toàn từ `PublicRoomExhibitPayload.displayOrder`). */
  displayOrder?: number;
  title: string;
  description: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  shape: ExhibitPlaceholderShape;
  color: string;
  model?: PublicModel | null;
  image?: PublicExhibitImage;
  hotspots?: readonly MuseumHotspotData[];
  credits?: readonly MediaRights[];
  isOutsideRoom?: boolean;
  presentation?: ExhibitPresentation;
}

/** Ảnh 2D công khai của hiện vật (MOB-E5-01/E5-03) — URL tuyệt đối + alt text song ngữ. */
export interface PublicExhibitImage {
  id: string;
  url: string;
  mimeType: string;
  altText?: Partial<Record<'vi' | 'en', string | null>>;
  localizedAltText?: string | null;
  width?: number | null;
  height?: number | null;
  /** Bề rộng các bản thu nhỏ, lấy bằng `?w=` (xem `pickImageUrl`). */
  variantWidths?: readonly number[];
  rights?: Partial<MediaRights> | null;
}

/** Một track audio guide theo ngôn ngữ (MOB-E5-02): audio + phụ đề + transcript. */
export interface PublicExhibitAudioTrack {
  audio: {
    url: string;
    mimeType: string;
    rights?: Partial<MediaRights> | null;
    /** Mã media (API luôn trả): nội dung một mã không đổi → làm khóa cache bản thu (MD-08). */
    id?: string;
    sizeBytes?: number;
  };
  subtitle: { url: string; mimeType: string; rights?: Partial<MediaRights> | null } | null;
  transcript: string | null;
}

export interface RoomCopy {
  name: string | null;
  description: string | null;
}

export interface ExhibitCopy extends RoomCopy {
  transcript?: string | null;
}

export interface PublicRoomExhibitPayload {
  id: string;
  revisionId?: string;
  roomId: string;
  displayOrder: number;
  name: string;
  description: string;
  /** Lời thuyết minh dạng text theo ngôn ngữ hiển thị (MOB-E5-01). */
  transcript?: string | null;
  /** Ảnh 2D của hiện vật, `null`/vắng khi chưa gắn ảnh (MOB-E5-01). */
  image?: PublicExhibitImage | null;
  /** Audio guide theo ngôn ngữ (MOB-E5-02); `null` khi không có audio. */
  audio?: { vi: PublicExhibitAudioTrack | null; en: PublicExhibitAudioTrack | null } | null;
  positionX?: number;
  positionY?: number;
  positionZ?: number;
  rotation?: { x: number; y: number; z: number };
  scale?: { x: number; y: number; z: number };
  placeholderShape: 'box' | 'sphere' | 'cylinder' | 'cone' | 'torus';
  placeholderColor: string;
  model?: PublicModel | null;
  i18n?: Partial<Record<AppLocale, ExhibitCopy>>;
  hotspots?: readonly {
    id: string;
    label: string;
    body: string;
    positionX: number;
    positionY: number;
    positionZ: number;
    displayOrder: number;
  }[];
}

export interface PublicRoomPayload {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  i18n?: Partial<Record<AppLocale, RoomCopy>>;
  exhibits: readonly PublicRoomExhibitPayload[];
}
