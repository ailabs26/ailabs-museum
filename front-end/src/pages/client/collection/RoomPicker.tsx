import { useClickOutside } from '@mantine/hooks';
import { IconBuildingBank, IconChevronDown } from '@tabler/icons-react';
import { useEffect, useId, useRef, useState, type CSSProperties, type RefObject } from 'react';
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
  // Bảng còn trên trang trong lúc thu lên sau khi đóng; gỡ hẳn khi hiệu ứng thu kết thúc.
  const [isShown, setIsShown] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const animates = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const setOpen = (next: boolean) => {
    setIsOpen(next);
    if (next || !animates()) setIsShown(next);
  };
  // Phòng vừa chọn chỉ được nạp khi bảng thu xong: nạp ngay thì cả trang vẽ lại giữa hiệu ứng và làm giật
  // đoạn cuối. Hẹn giờ dự phòng phòng khi animationend không tới (tab ẩn, trình duyệt bỏ hiệu ứng).
  const pending = useRef<{ slug: string; timer: number } | null>(null);
  const commitPending = () => {
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    window.clearTimeout(next.timer);
    onSelect(next.slug);
  };
  useEffect(() => () => commitPending(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (slug: string) => {
    close();
    if (slug === selectedSlug) return;
    if (!animates()) { onSelect(slug); return; }
    if (pending.current) window.clearTimeout(pending.current.timer);
    pending.current = { slug, timer: window.setTimeout(commitPending, 900) };
  };
  const rootRef = useClickOutside<HTMLDivElement>(() => setOpen(false));
  const details = usePublicRoomDetails(rooms, isOpen);
  const label = t('ui.collection.pick-room-aria', 'Chọn phòng trưng bày');
  const current = rooms.find((room) => room.slug === selectedSlug)?.name ?? t('ui.collection.room-unavailable', 'Phòng không khả dụng');
  const close = () => { setOpen(false); triggerRef.current?.focus(); };
  const isClosing = isShown && !isOpen;

  return (
    <div ref={rootRef as RefObject<HTMLDivElement>} className={classes.root}
      onKeyDown={(event) => { if (isOpen && event.key === 'Escape') { event.stopPropagation(); close(); } }}
      onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <button ref={triggerRef} type="button" className={classes.trigger} aria-expanded={isOpen} aria-controls={isOpen ? panelId : undefined}
        aria-label={`${label}: ${current}`} onClick={() => setOpen(!isOpen)}>
        <span>{current}</span><IconChevronDown size={20} stroke={1.5} aria-hidden="true" />
      </button>
      {/* Màn che làm mờ trang phía sau; bấm vào là đóng (nằm trong root nên useClickOutside không bắt). */}
      {isShown && <div className={classes.scrim} data-closing={isClosing || undefined} aria-hidden="true" onClick={() => setOpen(false)} />}
      {isShown && <div id={isOpen ? panelId : undefined} className={classes.panel} data-closing={isClosing || undefined}
        role={isOpen ? 'group' : undefined} aria-label={isOpen ? label : undefined} aria-hidden={isClosing || undefined}
        onAnimationEnd={(event) => { if (event.target === event.currentTarget && isClosing) { setIsShown(false); commitPending(); } }}>
        <div className={classes.grid}>
          {rooms.map((room, index) => {
            const cover = details[index]?.data?.exhibits.find((exhibit) => exhibit.image)?.image;
            return (
              <button key={room.slug} type="button" className={classes.room} aria-pressed={room.slug === selectedSlug}
                style={{ '--i': index } as CSSProperties}
                onClick={() => choose(room.slug)}>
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
