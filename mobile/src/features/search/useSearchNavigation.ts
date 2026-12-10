
import { useRouter } from 'expo-router';
import { useLayoutEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { http } from '@/core/api/http-client';
import type { SearchItem } from './search-api';

const locationSchema = z.object({
  exhibitId: z.string().uuid(),
  roomSlug: z.string().trim().min(1),
});

export function useSearchNavigation({ rooms, identity, focused, online }: {
  rooms: ReadonlyMap<string, { slug: string }>;
  identity: string;
  focused: boolean;
  online: boolean;
}) {
  const router = useRouter();
  const controller = useRef<AbortController>();
  const [opening, setOpening] = useState(false);
  const [failedItem, setFailedItem] = useState<SearchItem>();

  useLayoutEffect(() => {
    setFailedItem(undefined);
    setOpening(false);
    return () => {
      controller.current?.abort();
      controller.current = undefined;
    };
  }, [identity, focused]);

  const openExhibit = async (item: SearchItem) => {
    if (!focused || controller.current) return;
    setFailedItem(undefined);
    const push = (slug: string) => router.push({
      pathname: '/exhibit/[exhibitId]',
      params: { exhibitId: item.id, slug },
    });
    const room = rooms.get(item.roomId);
    if (room) {
      push(room.slug);
      return;
    }
    if (!online) {
      setFailedItem(item);
      return;
    }

    const request = new AbortController();
    controller.current = request;
    setOpening(true);
    try {
      const body = await http.get<unknown>(`/public/exhibits/${encodeURIComponent(item.id)}/location`, {
        signal: request.signal,
      });
      if (controller.current !== request) return;
      const location = locationSchema.safeParse(body);
      if (location.success && location.data.exhibitId.toLowerCase() === item.id.toLowerCase()) {
        push(location.data.roomSlug);
      } else {
        setFailedItem(item);
      }
    } catch {
      if (controller.current === request) setFailedItem(item);
    } finally {
      if (controller.current === request) {
        controller.current = undefined;
        setOpening(false);
      }
    }
  };
  return {
    opening, failedItem, openExhibit,
    retry: () => { if (failedItem) void openExhibit(failedItem); },
  };
}
