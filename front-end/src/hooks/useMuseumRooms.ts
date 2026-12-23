import { useCallback, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiException } from '@/core/api/api-error';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { localizeRoom } from '@/helpers/localizeExhibit';
import { museumService } from '@/services/museum.service';
import type { RoomDetail, RoomSummary } from '@/validations/roomSchema';

export function useMuseumRooms(requestedSlug: string | null) {
  const client = useQueryClient();
  const { locale } = usePublicLocale();
  // Dịch ở `select`: cache giữ dữ liệu gốc, đổi ngôn ngữ không phải tải lại.
  const localizeList = useCallback((list: RoomSummary[]) => list.map((item) => localizeRoom(item, locale)), [locale]);
  const localizeDetail = useCallback((detail: RoomDetail) => localizeRoom(detail, locale), [locale]);
  const rooms = useQuery({
    queryKey: ['museum-tour', 'rooms'],
    meta: { public: true },
    queryFn: ({ signal }) => museumService.listRooms(signal),
    select: localizeList,
    retry: false,
    // Phòng có thể được ẩn/mở trong CMS khi khách đang để tab mở: quay lại tab thì cập nhật danh sách (theo staleTime).
    refetchOnWindowFocus: true,
  });
  const selectedSlug = requestedSlug ?? rooms.data?.[0]?.slug;
  const selectedRoom = rooms.isSuccess ? rooms.data.find((room) => room.slug === selectedSlug) : undefined;
  const room = useQuery({
    queryKey: ['museum-tour', 'room', selectedRoom?.id, selectedRoom?.slug],
    meta: { public: true },
    queryFn: ({ signal }) => {
      if (!selectedRoom) throw new Error('No public room selected');
      return museumService.getRoom(selectedRoom, signal);
    },
    enabled: !!selectedRoom,
    select: localizeDetail,
    retry: false,
  });
  // Phòng còn trong danh sách đã tải nhưng máy chủ báo 404 = vừa bị ẩn/xóa: tải lại danh sách để bỏ phòng đó.
  const isRoomGone = room.error instanceof ApiException && room.error.status === 404;
  useEffect(() => {
    if (isRoomGone) void client.invalidateQueries({ queryKey: ['museum-tour', 'rooms'] });
  }, [client, isRoomGone, room.errorUpdatedAt]);
  return {
    rooms, room, selectedRoom, selectedSlug,
    refresh: () => client.invalidateQueries({ queryKey: ['museum-tour'] }),
  };
}
