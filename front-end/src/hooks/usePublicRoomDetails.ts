import { useQueries } from '@tanstack/react-query';
import { museumService } from '@/services/museum.service';
import type { RoomSummary } from '@/validations/roomSchema';

/**
 * Chi tiết nhiều phòng cùng lúc để lấy ảnh đại diện. Dùng chung cache với trang đang xem nhưng không tự
 * làm mới hay thử lại thay cho trang đó. Kết quả theo đúng thứ tự `rooms`.
 */
export function usePublicRoomDetails(rooms: readonly RoomSummary[], enabled: boolean) {
  return useQueries({ queries: rooms.map((room) => ({
    queryKey: ['museum-tour', 'room', room.id, room.slug],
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
