import { z } from 'zod';
import { ApiException } from '@/core/api/api-error';
import { http } from '@/core/api/http-client';
import { parseExhibitId, parseRoomSlug } from './deepLinkParams';

const locationSchema = z.object({ exhibitId: z.string(), roomSlug: z.string() });

export type ExhibitLocation = { exhibitId: string; roomSlug: string };

export async function fetchExhibitLocation(exhibitId: string, signal?: AbortSignal): Promise<ExhibitLocation> {
  const id = parseExhibitId(exhibitId);
  if (!id) throw new ApiException('Invalid exhibit ID', 400);
  const response = await http.get<unknown>(`/public/exhibits/${encodeURIComponent(id)}/location`, { signal });
  const result = locationSchema.safeParse(response);
  const roomSlug = result.success ? parseRoomSlug(result.data.roomSlug) : undefined;
  if (!result.success || parseExhibitId(result.data.exhibitId) !== id || !roomSlug) {
    throw new ApiException('Invalid exhibit location response', 502);
  }
  return { exhibitId: id, roomSlug };
}
