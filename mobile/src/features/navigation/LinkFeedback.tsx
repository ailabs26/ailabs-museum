import { ScrollView, StyleSheet } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import { CatalogueAction } from '@/features/catalogue/CatalogueSurface';

export function LinkFeedback({ kind, onRetry, fallback = 'rooms', location = false, title }: {
  kind: 'invalid' | 'loading' | 'offline' | 'not-found' | 'error';
  onRetry?: () => void;
  fallback?: 'home' | 'rooms';
  location?: boolean;
  title?: string;
}) {
  const t = useT();
  const titles = {
    invalid: t('ui.mobile.links.invalid', 'Liên kết không hợp lệ'),
    loading: location
      ? t('ui.mobile.links.location-loading', 'Đang tìm phòng trưng bày…')
      : t('ui.exhibit.loading', 'Đang tải hiện vật…'),
    offline: t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.'),
    'not-found': t('ui.exhibit.not-found', 'Không tìm thấy hiện vật'),
    error: location
      ? t('ui.mobile.links.location-error', 'Không xác định được phòng trưng bày')
      : t('ui.mobile.exhibit.load-error', 'Không tải được hiện vật'),
  };
  const label = fallback === 'home' ? t('ui.mobile.tabs.home', 'Trang chủ') : t('ui.mobile.rooms.heading', 'Danh sách phòng');

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <CatalogueFeedback kind={kind === 'loading' || kind === 'offline' ? kind : 'error'}
        title={title ?? titles[kind]}
        description={kind === 'error' ? t('ui.common.load-failed-detail', 'Vui lòng kiểm tra kết nối rồi thử lại.') : undefined}
        onRetry={kind === 'error' ? onRetry : undefined}
      />
      {kind !== 'loading' ? (
        <CatalogueAction label={label} href={fallback === 'home' ? '/' : '/rooms'} replace variant="outline" />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ content: { gap: 16, padding: 16 } });
