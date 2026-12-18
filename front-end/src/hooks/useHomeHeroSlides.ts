import { useQueries } from '@tanstack/react-query';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { mixHomeHeroSlides } from '@/helpers/homeHeroSlides';
import { museumService } from '@/services/museum.service';
import type { useMuseumRooms } from './useMuseumRooms';

type MuseumRooms = ReturnType<typeof useMuseumRooms>;

/** Số phòng tối đa (ngoài phòng đang chọn) góp ảnh cho dải trưng bày trang chủ. */
const EXTRA_ROOMS = 4;

/**
 * Ảnh cho dải trưng bày trang chủ, lấy từ nhiều phòng (nhiều thể loại). Trong lúc các phòng còn lại đang tải,
 * dải hiện ảnh của phòng đang chọn; tải xong (kể cả phòng lỗi) mới trộn một lần để ảnh không đổi liên tục.
 * Dùng chung cache `museum-tour` với trang Bộ sưu tập nên vào trang đó không phải tải lại.
 */
export function useHomeHeroSlides({ rooms, room, selectedRoom }: Pick<MuseumRooms, 'rooms' | 'room' | 'selectedRoom'>) {
  const { locale } = usePublicLocale();
  const extraRooms = selectedRoom ? (rooms.data ?? []).filter((item) => item.id !== selectedRoom.id).slice(0, EXTRA_ROOMS) : [];
  const queries = useQueries({
    queries: extraRooms.map((summary) => ({
      queryKey: ['museum-tour', 'room', summary.id, summary.slug],
      meta: { public: true },
      queryFn: ({ signal }: { signal: AbortSignal }) => museumService.getRoom(summary, signal),
      enabled: rooms.isSuccess && room.isSuccess,
      retry: false,
    })),
  });
  const primary = room.isSuccess && selectedRoom ? [room.data] : [];
  const settled = queries.every((query) => query.isSuccess || query.isError);
  return mixHomeHeroSlides(settled ? [...primary, ...queries.flatMap((query) => query.isSuccess ? [query.data] : [])] : primary, locale);
}
