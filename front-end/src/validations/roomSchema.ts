import { z } from 'zod';

/** `vi`, `en` luôn có; bản dịch khác `.optional()` để payload cũ vẫn hợp lệ. zod bỏ khóa lạ nên phải khai báo đủ. */
const byLocale = <T extends z.ZodTypeAny>(value: T) => z.object({
  vi: value, en: value, fr: value.optional(), zh: value.optional(), ko: value.optional(), ja: value.optional(),
});

const roomSummarySchema = z.object({
  id: z.string().uuid(),
  slug: z.string().min(1).max(120),
  name: z.string().min(1).max(200),
  description: z.string().nullable(),
  i18n: byLocale(z.object({ name: z.string().nullable(), description: z.string().nullable() })).optional(),
});

/** Absolute http(s) URL issued by the API's managed media route; never a relative or script URL. */
const mediaUrlSchema = z.string().url().refine((value) => /^https?:\/\//i.test(value), 'Media URL must be absolute http(s)');

/** Nguồn / tác giả / giấy phép của media (FR-97) — công khai ở trang 2D và tour 3D. */
const mediaRightsSchema = z.object({ source: z.string().nullable(), author: z.string().nullable(), license: z.string().nullable() });
export type MediaRights = z.infer<typeof mediaRightsSchema>;

const mediaSchema = z.object({
  id: z.string().uuid(),
  url: mediaUrlSchema,
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive(),
  rights: mediaRightsSchema,
});

const bilingualSchema = byLocale(z.string().nullable());

const audioTrackSchema = z.object({
  audio: mediaSchema,
  subtitle: mediaSchema.nullable(),
  transcript: z.string().nullable(),
});

const localizedTextSchema = z.object({
  name: z.string().nullable(),
  description: z.string().nullable(),
  transcript: z.string().nullable(),
});

const vector3Schema = z.object({ x: z.number().finite(), y: z.number().finite(), z: z.number().finite() });

export const publicModelSchema = z.object({
  id: z.string().uuid(),
  storageKey: z.string().min(1).max(512).regex(/^[a-zA-Z0-9_/-]+\.glb$/)
    .refine(key => key.split('/').every(part => part.length > 0 && part !== '..' && part !== '.')),
  sizeBytes: z.number().int().positive().max(128 * 1024 * 1024),
  checksumSha256: z.string().regex(/^[a-f0-9]{64}$/),
  url: z.string().regex(/^\/rooms\/[a-zA-Z0-9_-]+\/exhibits\/[a-f0-9-]+\/model\?version=[a-f0-9]{64}$/),
  // Tùy chọn để payload cũ (trước khi model mang rights) vẫn hợp lệ.
  rights: mediaRightsSchema.optional(),
});
export type PublicModel = z.infer<typeof publicModelSchema>;

const exhibitSchema = z.object({
  id: z.string().uuid(),
  revisionId: z.string().uuid(),
  roomId: z.string().uuid(),
  displayOrder: z.number().int().nonnegative(),
  name: z.string().min(1).max(200),
  description: z.string(),
  positionX: z.number().finite().optional(),
  positionY: z.number().finite().optional(),
  positionZ: z.number().finite().optional(),
  transcript: z.string().nullable(),
  // Bilingual copy and full transform (Task 9); optional so older payloads stay valid.
  i18n: byLocale(localizedTextSchema).optional(),
  rotation: vector3Schema.optional(),
  scale: vector3Schema.refine(({ x, y, z }) => x > 0 && y > 0 && z > 0, 'Scale must be positive').optional(),
  placeholderShape: z.enum(['box', 'sphere', 'cylinder', 'cone', 'torus']),
  placeholderColor: z.string().regex(/^#(?:[\da-f]{3}|[\da-f]{6})$/i),
  // Media of the current published revision only; per-locale audio never falls back to another language.
  // The GLB uses the tour contract: a stable API route bound to this room/exhibit/version.
  model: publicModelSchema.nullable(),
  image: mediaSchema.extend({
    altText: bilingualSchema,
    // Ảnh thu nhỏ WebP (`<url>?w=<độ rộng>`); API cũ chưa có thì bỏ trống → chỉ dùng ảnh gốc.
    width: z.number().int().positive().nullable().optional(),
    height: z.number().int().positive().nullable().optional(),
    variantWidths: z.array(z.number().int().positive()).optional(),
  }).nullable(),
  audio: z.object({ vi: audioTrackSchema.nullable(), en: audioTrackSchema.nullable() }).nullable(),
  hotspots: z.array(z.object({
    id: z.string().uuid(), label: z.string(), body: z.string(),
    i18n: byLocale(z.object({ label: z.string().nullable(), body: z.string().nullable() })).optional(),
    positionX: z.number().finite(), positionY: z.number().finite(), positionZ: z.number().finite(),
    displayOrder: z.number().int().nonnegative(),
  })),
}).refine((exhibit) => {
  const coordinates = [exhibit.positionX, exhibit.positionY, exhibit.positionZ];
  return coordinates.every((value) => value === undefined) || coordinates.every((value) => value !== undefined);
}, 'Exhibit coordinates must be complete or absent');

export const roomListSchema = z.array(roomSummarySchema).refine((rooms) =>
  new Set(rooms.map((room) => room.id)).size === rooms.length &&
  new Set(rooms.map((room) => room.slug)).size === rooms.length,
'Room identities must be unique');

export const roomDetailSchema = roomSummarySchema.extend({
  exhibits: z.array(exhibitSchema),
}).refine((room) =>
  room.exhibits.every((exhibit) => exhibit.roomId === room.id && (!exhibit.model
    || exhibit.model.url === `/rooms/${encodeURIComponent(room.slug)}/exhibits/${exhibit.id}/model?version=${exhibit.model.checksumSha256}`)) &&
  new Set(room.exhibits.map((exhibit) => exhibit.id)).size === room.exhibits.length,
'Exhibits must belong to this room and have unique identities');

export function roomResponseSchema<Schema extends z.ZodTypeAny>(dataSchema: Schema) {
  return z.object({ success: z.literal(true), data: dataSchema, message: z.string().nullable() });
}

/** GET /rooms/search — chỉ lấy trường cần hiển thị; hiện vật đầy đủ đọc ở trang chi tiết. */
export const exhibitSearchResponseSchema = z.object({
  success: z.literal(true),
  data: z.array(z.object({
    id: z.string().uuid(), roomId: z.string().uuid(), name: z.string().min(1), description: z.string(),
  })),
  meta: z.object({
    page: z.number().int().positive(), pageSize: z.number().int().positive(), total: z.number().int().nonnegative(),
  }),
});

export type ExhibitSearchResult = z.infer<typeof exhibitSearchResponseSchema>['data'][number];
export type RoomSummary = z.infer<typeof roomSummarySchema>;
export type RoomDetail = z.infer<typeof roomDetailSchema>;
