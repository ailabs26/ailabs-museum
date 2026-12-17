import { useClickOutside } from '@mantine/hooks';
import { IconBuildingBank, IconChevronDown } from '@tabler/icons-react';
import { useId, useRef, useState, type RefObject } from 'react';
import { usePublicLocale } from '@/core/i18n/public-locale';
import { usePublicRoomDetails } from '@/hooks/usePublicRoomDetails';
import { smallestImageUrl } from '@/shared/components/media/responsive-image';
import type { RoomSummary } from '@/validations/roomSchema';
import classes from './RoomPicker.module.css';

/** Nút ghi tên phòng đang xem; bấm vào mở bảng tất cả phòng kèm ảnh, không phải cuộn ngang để tìm. */
export function RoomPicker({ rooms, selectedSlug, onSelect }: {
  rooms: readonly RoomSummary[];
  selectedSlug?: string;
  onSelect: (slug: string) => void;
}) {
  const { t } = usePublicLocale();
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const rootRef = useClickOutside<HTMLDivElement>(() => setIsOpen(false));
  const details = usePublicRoomDetails(rooms, isOpen);
  const label = t('ui.collection.pick-room-aria', 'Chọn phòng trưng bày');
  const current = rooms.find((room) => room.slug === selectedSlug)?.name ?? t('ui.collection.room-unavailable', 'Phòng không khả dụng');
  const close = () => { setIsOpen(false); triggerRef.current?.focus(); };

  return (
    <div ref={rootRef as RefObject<HTMLDivElement>} className={classes.root}
      onKeyDown={(event) => { if (isOpen && event.key === 'Escape') { event.stopPropagation(); close(); } }}
      onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setIsOpen(false); }}>
      <button ref={triggerRef} type="button" className={classes.trigger} aria-expanded={isOpen} aria-controls={isOpen ? panelId : undefined}
        aria-label={`${label}: ${current}`} onClick={() => setIsOpen(!isOpen)}>
        <span>{current}</span><IconChevronDown size={20} stroke={1.5} aria-hidden="true" />
      </button>
      {isOpen && <div id={panelId} className={classes.panel} role="group" aria-label={label}>
        <div className={classes.grid}>
          {rooms.map((room, index) => {
            const cover = details[index]?.data?.exhibits.find((exhibit) => exhibit.image)?.image;
            return (
              <button key={room.slug} type="button" className={classes.room} aria-pressed={room.slug === selectedSlug}
                onClick={() => { close(); if (room.slug !== selectedSlug) onSelect(room.slug); }}>
                <span className={classes.cover}>
                  {cover ? <img src={smallestImageUrl(cover.url, cover)} alt="" referrerPolicy="no-referrer" />
                    : <IconBuildingBank size={26} stroke={1.2} aria-hidden="true" />}
                </span>
                <span>{room.name}</span>
              </button>
            );
          })}
        </div>
      </div>}
    </div>
  );
}
