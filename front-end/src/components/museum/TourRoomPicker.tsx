import { forwardRef, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { IMAGE_SIZES, imageSrcSet, smallestImageUrl, type ResponsiveImage } from '@/shared/components/media/responsive-image';
import classes from './TourRoomPicker.module.css';

type PickerRoom = { id: string; slug: string; name: string };

export interface TourRoomPickerProps {
  rooms: readonly PickerRoom[];
  selectedSlug: string | null;
  /** Ảnh thật của phòng đang chọn (nếu có), hiện trong ô cửa mở thay cho ảnh không gian chung. */
  cover?: ResponsiveImage;
  onSelect: (slug: string) => void;
  /** Tên phòng theo chi tiết vừa tải (mới hơn danh sách phòng); không có thì dùng tên trong danh sách. */
  activeName?: string;
  /** Nút vào phòng, đặt ngay trong ô cửa đang mở. */
  children?: ReactNode;
}

/** Không gian sau cánh cửa: ảnh hiện vật tan viền vào nền là chính ảnh đó làm mờ. */
function RoomCover({ image }: { image: ResponsiveImage }) {
  // Tỉ lệ thật chỉ biết sau khi ảnh tải xong; đó cũng là lúc bật sáng ô cửa.
  const [ratio, setRatio] = useState<number>();
  const srcSet = imageSrcSet(image.url, image);
  return (
    <span className={classes.cover} data-ready={ratio ? true : undefined}>
      <img className={classes.ambient} src={smallestImageUrl(image.url, image)} alt="" referrerPolicy="no-referrer" />
      <img className={classes.photo} style={{ '--ratio': ratio ?? 4 / 3 } as CSSProperties} src={image.url} srcSet={srcSet}
        sizes={srcSet ? IMAGE_SIZES.hero : undefined} alt="" referrerPolicy="no-referrer" 
        onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => setRatio(naturalWidth / naturalHeight || 4 / 3)} />
    </span>
  );
}

/**
 * Sảnh chọn phòng: mỗi phòng là một cửa đôi, dãy cửa chạy kín hai mép màn hình. Phòng đang chọn thì cửa mở.
 * Chỉ dùng danh sách phòng đã có (không tải chi tiết các phòng khác).
 */
export const TourRoomPicker = forwardRef<HTMLHeadingElement, TourRoomPickerProps>(function TourRoomPicker(
  { rooms, selectedSlug, cover, onSelect, activeName, children }, headingRef,
) {
  const { t } = usePublicLocale();
  const hallRef = useRef<HTMLDivElement>(null);
  const activeIndex = rooms.findIndex((room) => room.slug === selectedSlug);
  const active = rooms[activeIndex];

  // Nhiều phòng thì dãy cửa cuộn ngang: đưa cửa đang mở vào giữa (không dùng scrollIntoView để trang khỏi cuộn dọc).
  useEffect(() => {
    const hall = hallRef.current;
    if (!hall || activeIndex < 0) return;
    const openShare = (activeIndex + 2) / (rooms.length + 3);
    hall.scrollLeft = openShare * hall.scrollWidth - hall.clientWidth / 2;
  }, [activeIndex, rooms.length]);

  return (
    <section className={classes.picker} aria-labelledby="tour-picker-title">
      <header className={classes.lintel}>
        <h1 ref={headingRef} id="tour-picker-title" tabIndex={-1} className={classes.title} data-motion="enter">
          {t('ui.tour.picker-title', 'Chọn phòng để khám phá')}
        </h1>
      </header>
      {rooms.length > 0 && (
        <div ref={hallRef} className={classes.hall}>
          <div className={classes.row} data-open={active ? true : undefined}
            style={{ '--count': rooms.length, '--active': activeIndex } as CSSProperties}>
            <div className={classes.doors} role="group" aria-label={t('ui.tour.picker-list', 'Danh sách phòng trưng bày')}>
              {rooms.map((room) => {
                const isOpen = room.slug === selectedSlug;
                return (
                  <button key={room.id} type="button" className={classes.door} aria-pressed={isOpen} onClick={() => onSelect(room.slug)}>
                    <span className={classes.sign}><span>{room.name}</span></span>
                    <span className={classes.doorway} aria-hidden="true">
                      {isOpen && cover && <RoomCover key={cover.url} image={cover} />}
                      <span className={classes.leaf} />
                      <span className={classes.leaf} />
                    </span>
                  </button>
                );
              })}
            </div>
            {active && <div key={active.id} className={classes.welcome}>
              <h2 className={classes.roomName}>{activeName ?? active.name}</h2>
              {children}
            </div>}
            <div className={classes.floor} aria-hidden="true" />
          </div>
        </div>
      )}
    </section>
  );
});
