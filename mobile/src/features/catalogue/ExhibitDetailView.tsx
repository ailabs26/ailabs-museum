import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/ThemeProvider';
import { useI18n } from '@/core/i18n/I18nProvider';
import { AudioGuidePlayer } from './AudioGuidePlayer';
import { ExhibitDetailMedia } from './ExhibitDetailMedia';
import { ExhibitStorySection } from './ExhibitStorySection';
import { CatalogueAction } from './CatalogueSurface';
import { CatalogueFeedback } from './CatalogueFeedback';
import type { DetailStatus } from './detailStatus';
import { useCatalogueTheme } from './catalogueTheme';
import { hasExhibitTranslation, localizeExhibit, localizeRoom } from './localizeContent';
import type { PublicRoomExhibitPayload, PublicRoomPayload } from '@/features/scene3d/museumTypes';

/**
 * Màn chi tiết hiện vật 2D (MOB-E5-01): tiêu đề, ảnh (kèm alt text), mô tả và transcript.
 * Chạm ảnh mở trình xem toàn màn hình có pinch-zoom (MOB-E5-03).
 * Presentational thuần để unit test; route truyền sẵn trạng thái query.
 */
export function ExhibitDetailView({
  exhibit,
  room,
  canVisit3d = false,
  active = true,
  loading = false,
  status,
  errorMessage,
  onRetry,
  onReport,
}: {
  exhibit: PublicRoomExhibitPayload | undefined;
  room?: PublicRoomPayload;
  canVisit3d?: boolean;
  active?: boolean;
  loading?: boolean;
  status?: DetailStatus;
  errorMessage?: string | null;
  onRetry?: () => void;
  onReport?: () => void;
}) {
  const theme = useTheme();
  const editorial = useCatalogueTheme();
  const { locale, t } = useI18n();

  const screenStatus = status ?? (loading ? 'loading' : errorMessage ? 'error' : exhibit ? 'ready' : 'not-found');

  if (screenStatus !== 'ready' || !exhibit) {
    let feedback;
    if (screenStatus === 'loading') {
      feedback = <CatalogueFeedback kind="loading" title={t('ui.exhibit.loading', 'Đang tải hiện vật…')} />;
    } else if (screenStatus === 'offline') {
      feedback = <CatalogueFeedback kind="offline"
        title={t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.')} />;
    } else if (screenStatus === 'error') {
      feedback = <CatalogueFeedback kind="error"
        title={t('ui.mobile.exhibit.load-error', 'Không tải được hiện vật')}
        description={errorMessage ?? t('ui.common.load-failed-detail', 'Vui lòng kiểm tra kết nối rồi thử lại.')}
        onRetry={onRetry} />;
    } else {
      feedback = (
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[styles.title, { color: editorial.ink, fontFamily: editorial.headingFont }]}>
            {t('ui.exhibit.not-found', 'Không tìm thấy hiện vật')}
          </Text>
          <Text style={[styles.context, { color: editorial.muted }]}>
            {t('ui.exhibit.not-found-detail', 'Hiện vật không có trong bộ sưu tập công khai của phòng này.')}
          </Text>
          {room?.slug ? (
            <CatalogueAction label={t('ui.mobile.rooms.open-catalogue', 'Xem danh sách hiện vật')}
              href={{ pathname: '/catalogue/[slug]', params: { slug: room.slug } }} variant="outline" />
          ) : <CatalogueAction label={t('ui.mobile.rooms.heading', 'Danh sách phòng')} href="/rooms" variant="outline" />}
        </View>
      );
    }
    return <ScrollView contentContainerStyle={styles.content}>{feedback}</ScrollView>;
  }

  const { name } = localizeExhibit(exhibit, locale);
  const context = room?.id === exhibit.roomId && room.slug ? localizeRoom(room, locale) : undefined;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.heading}>
        {context ? (
          <View style={styles.roomLink}>
            <CatalogueAction label={context.name} variant="outline"
              href={{ pathname: '/catalogue/[slug]', params: { slug: context.slug } }} />
          </View>
        ) : null}
        <Text testID={`exhibit-detail-${exhibit.id}`} accessibilityRole="header"
          style={[styles.title, { color: editorial.ink, fontFamily: editorial.headingFont }]}>
          {name}
        </Text>
        {!hasExhibitTranslation(exhibit, locale) ? (
          <Text style={[styles.context, { color: editorial.muted }]}>
            {t('ui.mobile.exhibit.source-copy', 'Một phần nội dung đang hiển thị bằng ngôn ngữ gốc.')}
          </Text>
        ) : null}
      </View>

      <ExhibitDetailMedia exhibit={exhibit} active={active} />

      {context && canVisit3d ? (
        <CatalogueAction label={t('ui.mobile.catalogue.open-3d', 'Tham quan 3D')} variant="outline"
          href={{ pathname: '/room/[slug]', params: { slug: context.slug, exhibitId: exhibit.id } }} />
      ) : null}

      {exhibit.audio ? (
        <AudioGuidePlayer exhibitId={exhibit.id} audio={exhibit.audio} active={active}
          sessionKey={`${exhibit.roomId}:${exhibit.id}:${exhibit.revisionId ?? ''}`} />
      ) : null}

      <ExhibitStorySection exhibit={exhibit} />

      {onReport ? (
        <Button
          label={t('ui.mobile.exhibit.report', 'Báo cáo nội dung sai')}
          variant="ghost"
          onPress={onReport}
          style={{ marginTop: theme.spacing.sm }}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { gap: 24, padding: 16 },
  heading: { gap: 8 },
  context: { fontSize: 14, lineHeight: 20 },
  roomLink: { alignSelf: 'flex-start', maxWidth: '100%' },
  title: { fontSize: 32, lineHeight: 38, fontWeight: '700' },
});
