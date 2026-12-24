import { z } from 'zod';

const roomSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const uuid = z.string().uuid();

export function parseRoomSlug(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 120 || value !== value.trim() ||
      value === 'search' || !roomSlug.test(value)) return undefined;
  return value;
}

export function parsePostSlug(value: unknown): string | undefined {
  return typeof value === 'string' && value.length <= 200 && roomSlug.test(value) ? value : undefined;
}

export function parseExhibitId(value: unknown): string | undefined {
  if (typeof value !== 'string' || value !== value.trim()) return undefined;
  const result = uuid.safeParse(value);
  return result.success ? result.data.toLowerCase() : undefined;
}

export type ExhibitIntent =
  | { kind: 'invalid' }
  | { kind: 'lookup'; exhibitId: string }
  | { kind: 'explicit'; exhibitId: string; slug: string };

export function parseExhibitIntent(params: Record<string, unknown>): ExhibitIntent {
  const exhibitId = parseExhibitId(params.exhibitId);
  if (!exhibitId) return { kind: 'invalid' };
  if (params.slug === undefined && params.roomSlug === undefined) return { kind: 'lookup', exhibitId };

  const slug = parseRoomSlug(params.slug ?? params.roomSlug);
  if (!slug || (params.slug !== undefined && parseRoomSlug(params.slug) !== slug) ||
      (params.roomSlug !== undefined && parseRoomSlug(params.roomSlug) !== slug)) return { kind: 'invalid' };
  return { kind: 'explicit', exhibitId, slug };
}

export type RoomIntent =
  | { kind: 'invalid' }
  | { kind: 'valid'; slug: string; exhibitId?: string; hotspotId?: string; invalidTarget: boolean };

export function parseRoomIntent(params: Record<string, unknown>): RoomIntent {
  const slug = parseRoomSlug(params.slug);
  if (!slug) return { kind: 'invalid' };
  const exhibitId = parseExhibitId(params.exhibitId);
  const hotspotId = exhibitId ? parseExhibitId(params.hotspotId) : undefined;
  const invalidTarget = (params.exhibitId !== undefined && !exhibitId) ||
    (params.hotspotId !== undefined && !hotspotId);
  return { kind: 'valid', slug, exhibitId, hotspotId, invalidTarget };
}
