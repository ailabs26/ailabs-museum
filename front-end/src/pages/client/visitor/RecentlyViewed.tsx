import { Link } from 'react-router-dom';
import { recentStore, exhibitRefKey } from '@/helpers/visitorState';
import { localizedAltText } from '@/helpers/localizeExhibit';
import { useVisitorStore } from '@/hooks/useVisitorStore';
import { useResolvedVisitorExhibits } from '@/hooks/useResolvedVisitorExhibits';
import { ExhibitImage } from '@/shared/components/media/ExhibitImage';
import { responsiveFields } from '@/shared/components/media/responsive-image';
import type { RoomSummary } from '@/validations/roomSchema';
import { VisitorStorageStatus } from './VisitorStorageStatus';
import { usePublicLocale } from '@/core/i18n/public-locale';
import classes from './RecentlyViewed.module.css';

/**
 * Dải "Đã xem gần đây": thẻ ảnh nhỏ vuốt ngang thay cho danh sách chữ dài — nhìn là nhận ra hiện vật,
 * không chiếm nhiều chiều cao trang. Tên phòng chỉ là dòng phụ nhỏ.
 */
export function RecentlyViewed({ rooms, isRoomsReady, onCleared }: {
  rooms: readonly RoomSummary[]; isRoomsReady: boolean;
  /** Khối tự ẩn khi lịch sử trống, nên trang phải đưa focus về chỗ khác. */
  onCleared: () => void;
}) {
  const recent = useVisitorStore(recentStore);
  const { locale, t } = usePublicLocale();
  const { entries, isLoading, hasError } = useResolvedVisitorExhibits(recent.value, isRoomsReady ? rooms : []);
  const available = entries.flatMap(entry => entry ? [entry] : []);
  if (recent.value.length === 0 && !recent.error) return null;
  const note = (text: string, role?: 'status') => <p className={classes.note} role={role}>{text}</p>;
  return <section aria-labelledby="recent-title" className={classes.section}>
    <header className={classes.head}>
      <h2 id="recent-title" className={classes.title}>{t('ui.recent.title', 'Đã xem gần đây')}</h2>
      {recent.value.length > 0 && <button type="button" className={classes.clear}
        aria-label={t('ui.recent.clear', 'Xóa lịch sử')}
        onClick={() => { onCleared(); recentStore.update(() => []); }}>{t('ui.recent.clear-short', 'Xóa')}</button>}
    </header>
    <VisitorStorageStatus error={recent.error} />
    {recent.value.length === 0 ? note(t('ui.recent.empty', 'Chưa có hiện vật đã xem.'))
      : !isRoomsReady ? note(t('ui.recent.unverified', 'Chưa xác minh được danh sách công khai.'))
        : isLoading ? note(t('ui.recent.checking', 'Đang kiểm tra hiện vật gần đây…'), 'status')
          : <>
            {available.length > 0 && <ul className={classes.strip}>
              {available.map(({ room, exhibit }) => <li key={exhibitRefKey({ roomId: room.id, exhibitId: exhibit.id })}>
                <Link className={classes.card}
                  to={`/collection/${encodeURIComponent(room.slug)}/exhibits/${encodeURIComponent(exhibit.id)}`}
                  aria-label={t('ui.recent.continue', 'Tiếp tục khám phá: {exhibit} — {room}', { exhibit: exhibit.name, room: room.name })}>
                  <span className={classes.thumb}>
                    <ExhibitImage image={exhibit.image
                      ? { url: exhibit.image.url, alt: localizedAltText(exhibit.image.altText, locale, exhibit.name), ...responsiveFields(exhibit.image) }
                      : null} sizes="168px" shape={exhibit.placeholderShape} color={exhibit.placeholderColor} className={classes.img} />
                  </span>
                  <span className={classes.name}>{exhibit.name}</span>
                  <span className={classes.room}>{room.name}</span>
                </Link>
              </li>)}
            </ul>}
            {available.length < recent.value.length && note(t('ui.recent.some-unavailable', 'Một số hiện vật không còn khả dụng hoặc chưa xác minh được.'))}
            {hasError && note(t('ui.recent.retry-hint', 'Hãy dùng Làm mới để thử tải lại nội dung công khai.'))}
          </>}
  </section>;
}
