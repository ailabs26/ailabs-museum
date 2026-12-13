import { forwardRef, type CSSProperties } from 'react';
import {
  IconBuildingArch, IconBuildingBank, IconChevronRight, IconCube, IconHandFinger, IconPalette, IconScript, IconStar,
} from '@tabler/icons-react';
import { usePublicLocale } from '@/core/i18n/public-locale';
import classes from './TourRoomPicker.module.css';

type PickerRoom = { id: string; slug: string; name: string };

export interface TourRoomPickerProps {
  rooms: readonly PickerRoom[];
  selectedSlug: string | null;
  /** Ảnh thật của phòng đang chọn (nếu có), thay cho ảnh minh họa chung. */
  selectedCoverUrl?: string;
  onSelect: (slug: string) => void;
}

/** Biểu tượng xoay vòng theo thứ tự phòng: chỉ để phân biệt thẻ, không mang nghĩa nội dung. */
const ROOM_ICONS = [IconBuildingBank, IconScript, IconBuildingArch, IconHandFinger, IconStar, IconPalette];
/** Mỗi thẻ cắt một vùng khác của ảnh không gian bảo tàng để các phòng nhìn khác nhau mà không phải tải thêm dữ liệu phòng. */
const COVER_POSITIONS = ['12% 55%', '38% 60%', '62% 45%', '88% 55%', '50% 85%', '25% 30%'];

/**
 * Khu "Chọn phòng để khám phá": tiêu đề trang + dải thẻ phòng.
 * Chỉ dùng danh sách phòng đã có (không tải chi tiết các phòng khác).
 */
export const TourRoomPicker = forwardRef<HTMLHeadingElement, TourRoomPickerProps>(function TourRoomPicker(
  { rooms, selectedSlug, selectedCoverUrl, onSelect }, headingRef,
) {
  const { t } = usePublicLocale();

  return (
    <section className={classes.picker} aria-labelledby="tour-picker-title" data-motion-depth>
      <div className={classes.backdrop} data-motion-depth-layer aria-hidden="true" />
      <p className={classes.eyebrow}>{t('ui.tour.eyebrow', 'Aura / Tham quan bảo tàng')}</p>
      <div className={classes.ornament} aria-hidden="true"><IconCube size={30} stroke={1.4} /></div>
      <h1 ref={headingRef} id="tour-picker-title" tabIndex={-1} className={classes.title} data-motion="enter">
        {t('ui.tour.picker-title', 'Chọn phòng để khám phá')}
      </h1>
      <p className={classes.subtitle} data-motion="enter" data-motion-delay="1">
        {t('ui.tour.picker-subtitle', 'Bước thẳng vào không gian trưng bày 3D')}
      </p>

      {rooms.length > 0 && (
        <div className={classes.rail} role="group" aria-label={t('ui.tour.picker-list', 'Danh sách phòng trưng bày')}>
          {rooms.map((room, index) => {
            const selected = room.slug === selectedSlug;
            const Icon = ROOM_ICONS[index % ROOM_ICONS.length];
            const cover = selected ? selectedCoverUrl : undefined;
            return (
              <button key={room.id} type="button" className={classes.card} aria-pressed={selected} onClick={() => onSelect(room.slug)}
                style={{ '--cover-position': COVER_POSITIONS[index % COVER_POSITIONS.length] } as CSSProperties}>
                <span className={classes.media} data-generic={cover ? undefined : true}>
                  {cover && <img src={cover} alt="" loading="lazy" decoding="async" />}
                  <span className={classes.index} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  {selected && <span className={classes.badge}>{t('ui.tour.picker-current', 'Đang chọn')}</span>}
                </span>
                <span className={classes.label}>
                  <Icon size={22} stroke={1.5} aria-hidden="true" className={classes.icon} />
                  <span className={classes.name}>{room.name}</span>
                  <IconChevronRight size={18} aria-hidden="true" className={classes.chevron} />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
});
