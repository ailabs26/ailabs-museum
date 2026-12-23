/** Persisted placement contract. Never infer publication bounds from the rendered shell. */
export const PLACEMENT_SIZE = { width: 14, depth: 16, height: 5 } as const;
export const MUSEUM_ROOM_SIZE = { width: 35, depth: 36, height: 12 } as const;

export const ARTIFACT_BASE_Y = 1.14;

export interface ExhibitPresentation {
  slotId?: import('@/helpers/gallerySlots').GallerySlotId;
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

/** Physical base footprint shared by rendered plinths and navigation proxies. */
export const EXHIBIT_PLINTH_SIZE = { centerpieceRadius: 1.22, roundRadius: 0.76, squareWidth: 1.15 } as const;
/** Shared billboard geometry: placement checks must include every orientation. */
export const EXHIBIT_LABEL_SIZE = { width: 1.25, height: 0.3125, depth: 0.75, centerpieceDepth: 1.24 } as const;

/** Local display data, not a public API DTO. Positions use metres, Y up. */
export interface MuseumDisplay {
  id: string;
  revisionId?: string;
  rotation?: [number, number, number];
  roomId?: string;
  title: string;
  description: string;
  transcript?: string | null;
  /** `true` khi bản thuyết minh hiển thị là ngôn ngữ gốc dự phòng (chưa có bản dịch cho `displayLocale`). */
  transcriptIsOriginal?: boolean;
  /** Ngôn ngữ thực tế của bản thuyết minh đang hiển thị (để hiển thị ghi chú chính xác). */
  transcriptLocale?: string | null;
  /** Toàn bộ bản thu theo ngôn ngữ (vi/en) để người dùng có thể chuyển track ngay trong panel 3D. */
  audioTracks?: import('@/validations/roomSchema').RoomDetail['exhibits'][number]['audio'];
  audio?: NonNullable<import('@/validations/roomSchema').RoomDetail['exhibits'][number]['audio']>['vi'];
  audioLocale?: 'vi' | 'en';
  /** Ngôn ngữ giao diện đã dùng để dựng display (so sánh với `audioLocale` để báo ngôn ngữ bản thu). */
  displayLocale?: string;
  imageId?: string;
  image?: import('@/shared/components/media/responsive-image').ResponsiveImage;
  /** GLB source-local coordinates; non-GLB annotations use display-local metres, Y up. */
  hotspots?: readonly { id: string; label: string; body: string; position?: [number, number, number] }[];
  position: [number, number, number];
  /** Only set by the scene after resolving canonical slot occupancy. */
  presentation?: ExhibitPresentation;
  shape: 'sphere' | 'torus' | 'cone' | 'cube' | 'icosahedron' | 'cylinder';
  color: string;
  model?: import('@/validations/roomSchema').PublicModel | null;
  /** Nguồn / tác giả / giấy phép của media công khai (FR-97). */
  credits?: readonly import('@/helpers/mediaCredits').MediaCredit[];
  isOutsideRoom?: boolean;
}
