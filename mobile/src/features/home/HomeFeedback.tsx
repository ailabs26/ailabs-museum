import { useT } from '@/core/i18n/I18nProvider';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import type { HomeLoadState } from './useHomeContent';

export function HomeFeedback({ state, section, onRetry }: {
  state: HomeLoadState;
  section: 'rooms' | 'featured';
  onRetry: () => void;
}) {
  const t = useT();
  const rooms = section === 'rooms';
  switch (state) {
    case 'ready':
      return null;
    case 'loading':
      return <CatalogueFeedback kind="loading" skeleton={rooms ? 'room' : 'carousel'} title={rooms
        ? t('ui.rooms.loading', 'Đang tải danh sách phòng…')
        : t('ui.home.featured.loading', 'Đang tải hiện vật nổi bật…')} />;
    case 'offline':
      return <CatalogueFeedback kind="offline"
        title={t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.')} />;
    case 'error':
      return <CatalogueFeedback kind="error" title={rooms
        ? t('ui.rooms.load-error', 'Không tải được danh sách phòng')
        : t('ui.home.featured.load-error', 'Không tải được hiện vật nổi bật')}
        description={t('ui.common.load-failed-detail', 'Vui lòng kiểm tra kết nối rồi thử lại.')}
        onRetry={onRetry} />;
    case 'empty':
      return <CatalogueFeedback kind="empty" title={rooms
        ? t('ui.rooms.empty', 'Chưa có phòng trưng bày công khai.')
        : t('ui.rooms.no-exhibits', 'Phòng này chưa có hiện vật được xuất bản.')} />;
  }
}
