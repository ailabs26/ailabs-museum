import { z } from 'zod';
import { ApiException, parseRetryAfter } from '@/core/api/api-error';
import { appConfig } from '@/config/env';
import { mediaRightsSchema, publicModelSchema } from './glbSchema';
import type { PublicRoomPayload } from './museumTypes';

const roomCopySchema = z.object({ name: z.string().nullable(), description: z.string().nullable() });
const exhibitCopySchema = roomCopySchema.extend({ transcript: z.string().nullable().optional() });
const roomSummarySchema = z.object({
  id: z.string().uuid(), slug: z.string().min(1), name: z.string().min(1),
  description: z.string().nullable(),
  i18n: z.record(roomCopySchema).optional(),
  // Trường additive của `GET /rooms` cho thẻ phòng; API cũ không có, giá trị hỏng bị bỏ qua thay vì làm hỏng cả danh sách.
  exhibitCount: z.number().int().nonnegative().optional().catch(undefined),
  coverImageUrl: z.string().min(1).nullable().optional().catch(undefined),
});
const vec3Schema = z.object({ x: z.number().finite(), y: z.number().finite(), z: z.number().finite() });
const optionalMediaRights = mediaRightsSchema.partial().nullable().optional().catch(undefined);
const mediaRefSchema = z.object({
  url: z.string().min(1), mimeType: z.string().min(1), rights: optionalMediaRights,
}).passthrough();
const imageSchema = z.object({
  id: z.string().min(1), url: z.string().min(1), mimeType: z.string().min(1),
  altText: z.object({ vi: z.string().nullable(), en: z.string().nullable() }).partial().optional(),
  localizedAltText: z.string().nullable().optional(),
  rights: optionalMediaRights,
  // Có từ khi API tạo bản thu nhỏ; giá trị hỏng chỉ làm mất tối ưu, không làm hỏng phòng.
  width: z.number().int().positive().nullable().optional().catch(undefined),
  height: z.number().int().positive().nullable().optional().catch(undefined),
  variantWidths: z.array(z.number().int().positive()).optional().catch(undefined),
}).passthrough();
const audioTrackSchema = z.object({
  audio: mediaRefSchema, subtitle: mediaRefSchema.nullable(), transcript: z.string().nullable(),
}).passthrough();
const audioSchema = z.object({ vi: audioTrackSchema.nullable(), en: audioTrackSchema.nullable() });
const exhibitSchema = z.object({
  id: z.string().uuid(), roomId: z.string().uuid(), revisionId: z.string().uuid().optional(),
  displayOrder: z.number().int().nonnegative(), name: z.string().min(1), description: z.string(),
  positionX: z.number().finite().optional(), positionY: z.number().finite().optional(), positionZ: z.number().finite().optional(),
  rotation: vec3Schema.optional(), scale: vec3Schema.optional(),
  placeholderShape: z.enum(['box', 'sphere', 'cylinder', 'cone', 'torus']),
  placeholderColor: z.string().regex(/^#(?:[\da-f]{3}|[\da-f]{6})$/i),
  model: publicModelSchema.nullable().optional(),
  transcript: z.string().nullable().optional(),
  image: imageSchema.nullable().optional(),
  audio: audioSchema.nullable().optional(),
  hotspots: z.array(z.object({
    id: z.string().uuid(), label: z.string(), body: z.string(),
    positionX: z.number().finite(), positionY: z.number().finite(), positionZ: z.number().finite(),
    displayOrder: z.number().int().nonnegative(),
  })).optional(),
  i18n: z.record(exhibitCopySchema).optional(),
}).refine((item) => {
  const coords = [item.positionX, item.positionY, item.positionZ];
  return coords.every((v) => v === undefined) || coords.every((v) => v !== undefined);
});
const roomDetailSchema = roomSummarySchema.extend({ exhibits: z.array(exhibitSchema) }).refine((room) =>
  room.exhibits.every((item) => item.roomId === room.id && (!item.model ||
    item.model.url === `/rooms/${encodeURIComponent(room.slug)}/exhibits/${item.id}/model?version=${item.model.checksumSha256}`)) &&
  new Set(room.exhibits.map((item) => item.id)).size === room.exhibits.length,
);
const responseSchema = <T extends z.ZodTypeAny>(data: T) => z.object({ success: z.literal(true), data });

async function readPublicContent<T extends z.ZodTypeAny>(path: string, schema: T, signal?: AbortSignal): Promise<z.infer<T>> {
  const response = await fetch(`${appConfig.apiUrl.replace(/\/+$/, '')}${path}`, {
    headers: { Accept: 'application/json' }, signal,
  });
  if (!response.ok) {
    const message = response.status === 404 ? 'Không tìm thấy phòng trưng bày.' : `API trả lỗi ${response.status}.`;
    throw new ApiException(message, response.status, [], parseRetryAfter(response.headers?.get('Retry-After')));
  }
  const invalidResponse = 'Dữ liệu phòng từ API không hợp lệ.';
  let data: unknown;
  try {
    data = await response.json();
  } catch (error) {
    if (signal?.aborted || !(error instanceof SyntaxError)) throw error;
    throw new ApiException(invalidResponse, 502);
  }
  const parsed = responseSchema(schema).safeParse(data);
  if (!parsed.success) throw new ApiException(invalidResponse, 502);
  return parsed.data.data;
}

export type PublicRoomSummary = z.infer<typeof roomSummarySchema>;

export const publicRoomApi = {
  list(signal?: AbortSignal): Promise<PublicRoomSummary[]> {
    return readPublicContent('/rooms', z.array(roomSummarySchema), signal);
  },
  async detail(slug: string, signal?: AbortSignal): Promise<PublicRoomPayload> {
    const room = await readPublicContent(`/rooms/${encodeURIComponent(slug)}`, roomDetailSchema, signal);
    if (room.slug !== slug) throw new ApiException('API trả sai phòng trưng bày.', 502);
    return room as PublicRoomPayload;
  },
};
