import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { ExhibitDetailView } from '@/features/catalogue/ExhibitDetailView';
import { useExhibit } from '@/features/catalogue/exhibit-detail';
import { isWaitingForNetwork } from '@/features/catalogue/room-queries';
import { useT } from '@/core/i18n/I18nProvider';
import { isFeatureEnabled } from '@/config/env';

/**
 * Route chi tiết hiện vật (MOB-E5-01): nhận `slug` (phòng) + `exhibitId`,
 * lấy dữ liệu từ query phòng đã cache. Mở từ catalogue hoặc từ 3D.
 */
export default function ExhibitDetailScreen() {
  const { slug, roomSlug, exhibitId } = useLocalSearchParams<{
    slug?: string;
    roomSlug?: string;
    exhibitId: string;
  }>();
  const router = useRouter();
  const t = useT();
  const [focused, setFocused] = useState(false);
  const [foreground, setForeground] = useState(() => AppState.currentState == null || AppState.currentState === 'active');
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => subscription.remove();
  }, []);
  const { query, exhibit } = useExhibit(slug ?? roomSlug, exhibitId);

  const loading = query.data === undefined && query.isFetching;
  const errorMessage =
    query.data || loading
      ? null
      : isWaitingForNetwork(query)
        ? t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.')
        : query.isError
          ? t('ui.common.load-failed-detail', 'Vui lòng kiểm tra kết nối rồi thử lại.')
          : null;

  return (
    <CatalogueSurface edges={['bottom', 'left', 'right']}>
      <ExhibitDetailView
        exhibit={exhibit}
        room={query.data}
        canVisit3d={isFeatureEnabled('scene3d')}
        active={focused && foreground}
        loading={loading}
        errorMessage={errorMessage}
        onRetry={() => void query.refetch()}
        onReport={
          exhibit
            ? () => router.push({
                pathname: '/report/[exhibitId]',
                params: {
                  exhibitId,
                  ...(exhibit.revisionId ? { reportedRevisionId: exhibit.revisionId } : {}),
                },
              })
            : undefined
        }
      />
    </CatalogueSurface>
  );
}
