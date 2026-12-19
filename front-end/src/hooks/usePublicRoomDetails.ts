import { useQueries } from '@tanstack/react-query';
import { museumService } from '@/services/museum.service';
import type { RoomSummary } from '@/validations/roomSchema';

/**
 * Chi tiết nhiều phòng cùng lúc để lấy ảnh đại diện; không tự làm mới hay thử lại thay cho trang. Kết quả theo
 * đúng thứ tự `rooms`. Mặc định dùng chung cache với trang đang xem (`museum-tour`). Phần tử sống suốt mọi trang
 * (chân trang) phải dùng cache riêng: nếu cùng theo dõi request của trang, request đó không còn bị hủy khi
 * khách đổi phòng hay rời trang.
 */
export function usePublicRoomDetails(rooms: readonly RoomSummary[], enabled: boolean, scope: 'museum-tour' | 'museum-footer' = 'museum-tour') {
  return useQueries({ queries: rooms.map((room) => ({
    queryKey: [scope, 'room', room.id, room.slug],
    meta: { public: true },
    queryFn: ({ signal }: { signal: AbortSignal }) => museumService.getRoom(room, signal),
    enabled,
    retry: false,
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    retryOnMount: false,
  })) });
}
