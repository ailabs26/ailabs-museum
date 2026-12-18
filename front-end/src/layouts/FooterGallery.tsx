import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { usePublicRoomDetails } from '@/hooks/usePublicRoomDetails';
import { museumService } from '@/services/museum.service';
import { imageSrcSet, smallestImageUrl } from '@/shared/components/media/responsive-image';
import type { RoomDetail } from '@/validations/roomSchema';
import classes from './FooterGallery.module.css';

const COLUMNS = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6];
const ROWS = [-1, 0, 1];
const MAX_ROOMS = 6;

/** Trộn hiện vật có ảnh của các phòng theo kiểu xen kẽ, để cạnh nhau không toàn ảnh cùng một phòng. */
function interleave(rooms: RoomDetail[]) {
  const lists = rooms.map((room) => room.exhibits.flatMap(({ id, name, image }) => image ? [{ id, name, image, slug: room.slug }] : []));
  return Array.from({ length: Math.max(0, ...lists.map((list) => list.length)) }, (_, index) => lists.flatMap((list) => list[index] ?? [])).flat();
}

/**
 * Vòng tường tranh ở chân trang: ảnh hiện vật xếp thành mặt trụ bao quanh người xem, xoay theo chuột.
 * Chỉ tải khi chân trang hiện ra. Là lối tắt cho chuột nên ẩn với trình đọc màn hình và bàn phím (đã có trang Bộ sưu tập).
 */
export function FooterGallery() {
  const ref = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setIsVisible(true);
      observer.disconnect();
    });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  const rooms = useQuery({
    queryKey: ['museum-tour', 'rooms'],
    meta: { public: true },
    queryFn: ({ signal }) => museumService.listRooms(signal),
    enabled: isVisible,
    retry: false,
    staleTime: Infinity,
    retryOnMount: false,
  });
  const queries = usePublicRoomDetails((rooms.data ?? []).slice(0, MAX_ROOMS), isVisible, 'museum-footer');
  // Đợi đủ các phòng rồi mới treo tranh, để tranh không đổi chỗ giữa chừng.
  const tiles = isVisible && queries.every((query) => !query.isLoading) ? interleave(queries.flatMap((query) => query.data ?? [])) : [];

  return (
    <div ref={ref} className={classes.gallery} aria-hidden="true">
      {tiles.length > 0 && <div className={classes.ring}>
        {COLUMNS.flatMap((column, x) => ROWS.map((row, y) => {
          // Đi theo cột, mỗi cột ba tranh liên tiếp: lặp lại xa nhau nhất có thể.
          const { id, name, image, slug } = tiles[(x * ROWS.length + y) % tiles.length];
          return (
            <Link key={`${column}:${row}`} tabIndex={-1} title={name} className={classes.tile}
              to={`/collection/${encodeURIComponent(slug)}/exhibits/${encodeURIComponent(id)}`}
              style={{ '--column': column, '--row': row } as CSSProperties}>
              <img src={smallestImageUrl(image.url, image)} srcSet={imageSrcSet(image.url, image)} sizes="(min-width: 48em) 24vw, 50vw" alt="" referrerPolicy="no-referrer" />
            </Link>
          );
        }))}
      </div>}
    </div>
  );
}
