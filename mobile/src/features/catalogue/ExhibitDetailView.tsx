import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { MediaBadge } from '@/components/ui/MediaBadge';
import { Button } from '@/components/ui/Button';
import { VitrineSurface } from '@/components/ui/VitrineSurface';
import { AssistantButton } from '@/features/ai/AssistantButton';
import { NoteEditor } from '@/features/notes/NoteEditor';
import { ReadingControls } from '@/features/reading/ReadingControls';
import { useTheme } from '@/theme/ThemeProvider';
import { useI18n } from '@/core/i18n/I18nProvider';
import { AudioGuidePlayer } from './AudioGuidePlayer';
import { ExhibitDetailMedia } from './ExhibitDetailMedia';
import { ExhibitStorySection } from './ExhibitStorySection';
import { ExhibitHeroActions } from './ExhibitHeroActions';
import { ExhibitHotspotHighlights } from './ExhibitHotspotHighlights';
import { RelatedExhibits } from './RelatedExhibits';
import { getExhibitCapabilities } from './exhibitCapabilities';
import { CatalogueAction } from './CatalogueSurface';
import { CatalogueFeedback } from './CatalogueFeedback';
import type { DetailStatus } from './detailStatus';
import { useCatalogueTheme } from './catalogueTheme';
import { hasExhibitTranslation, localizeExhibit, localizeRoom } from './localizeContent';
import type { PublicRoomExhibitPayload, PublicRoomPayload } from '@/features/scene3d/museumTypes';

/**
 * Màn chi tiết hiện vật 2D (MOB-E5-01) phong cách Luxury Editorial: ảnh hero tràn viền kèm Chia sẻ/Lưu,
 * breadcrumb phòng, tiêu đề serif, badge năng lực, hành động 3D/AR, điểm khám phá, thuyết minh,
 * câu chuyện và hiện vật cùng phòng.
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
  onOpenAr,
  onSelectRelated,
  saved = false,
  onToggleSave,
  comparing,
  onToggleCompare,
  onStartTour,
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
  /** Route chỉ truyền khi AR khả dụng (cờ tính năng, không phải web); nút chỉ hiện khi hiện vật có GLB. */
  onOpenAr?: () => void;
  onSelectRelated?: (exhibitId: string) => void;
  saved?: boolean;
  onToggleSave?: () => void;
  comparing?: boolean;
  onToggleCompare?: () => void;
  /** Bắt đầu tham quan 2D từ hiện vật này; bỏ trống khi đang tham quan. */
  onStartTour?: () => void;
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
          ) : <CatalogueAction label={t('ui.mobile.rooms.heading', 'Danh sách phòng')} href="/tour" variant="outline" />}
        </View>
      );
    }
    return <ScrollView contentContainerStyle={styles.content}>{feedback}</ScrollView>;
  }

  const { name } = localizeExhibit(exhibit, locale);
  const context = room?.id === exhibit.roomId && room.slug ? localizeRoom(room, locale) : undefined;
  const capabilities = getExhibitCapabilities(exhibit);
  const show3d = Boolean(context && canVisit3d);
  const showAr = Boolean(onOpenAr && capabilities.model);

  return (
    <ScrollView testID="exhibit-detail-scroll" automaticallyAdjustKeyboardInsets contentContainerStyle={styles.page}>
      <VitrineSurface>
        <ExhibitDetailMedia exhibit={exhibit} active={active}
          actions={<ExhibitHeroActions exhibitId={exhibit.id} name={name} saved={saved} onToggleSave={onToggleSave}
            comparing={comparing} onToggleCompare={onToggleCompare} />} />

        <View style={styles.vitrine}>
          <ExhibitHeading exhibit={exhibit} name={name} context={context} />

          {show3d || showAr || onStartTour ? (
            <View style={styles.actions}>
              {show3d && context ? (
                <EditorialButton grow variant="primary" iconLeft="cube-outline"
                  label={t('ui.mobile.catalogue.open-3d', 'Tham quan 3D')}
                  href={{ pathname: '/room/[slug]', params: { slug: context.slug, exhibitId: exhibit.id } }} />
              ) : null}
              {onStartTour ? (
                <EditorialButton grow variant="outline" iconLeft="walk-outline" testID="exhibit-start-tour"
                  label={t('ui.guided2d.start-from-exhibit', 'Bắt đầu từ hiện vật này')} onPress={onStartTour} />
              ) : null}
              {showAr && onOpenAr ? (
                <EditorialButton grow variant="outline" iconLeft="scan-outline" testID="exhibit-open-ar"
                  label={t('ui.mobile.detail.open-ar', 'Xem trong AR')} onPress={onOpenAr} />
              ) : null}
            </View>
          ) : null}

          {exhibit.audio ? (
            <AudioGuidePlayer exhibitId={exhibit.id} audio={exhibit.audio} active={active}
              title={name} imageUrl={exhibit.image?.url} roomSlug={context?.slug}
              sessionKey={`${exhibit.roomId}:${exhibit.id}:${exhibit.revisionId ?? ''}`} />
          ) : null}
        </View>
      </VitrineSurface>

      <View style={styles.body}>
        <ExhibitHotspotHighlights exhibit={exhibit} roomSlug={context?.slug} canVisit3d={canVisit3d} />

        <ReadingControls />
        <ExhibitStorySection exhibit={exhibit} />
        <AssistantButton scope={{ type: 'exhibit', id: exhibit.id }} />
        {context ? <NoteEditor exhibit={{ exhibitId: exhibit.id, roomSlug: context.slug, name }} /> : null}

        {context && room && onSelectRelated ? (
          <RelatedExhibits exhibits={room.exhibits} currentId={exhibit.id} roomSlug={context.slug} onSelect={onSelectRelated} />
        ) : null}

        {onReport ? (
          <Button
            label={t('ui.mobile.exhibit.report', 'Báo cáo nội dung sai')}
            variant="ghost"
            onPress={onReport}
            style={{ marginTop: theme.spacing.sm }}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

/** Tách riêng để đọc bảng màu của `VitrineSurface` bao quanh, không phải của trang. */
function ExhibitHeading({ exhibit, name, context }: {
  exhibit: PublicRoomExhibitPayload; name: string; context?: PublicRoomPayload;
}) {
  const editorial = useCatalogueTheme();
  const { locale, t } = useI18n();
  const capabilities = getExhibitCapabilities(exhibit);
  const audioLanguages = (['vi', 'en'] as const)
    .filter((code) => exhibit.audio?.[code]?.audio.url.trim())
    .map((code) => code.toUpperCase())
    .join(' · ');
  return (
    <View style={styles.heading}>
      {context ? (
        <Link href={{ pathname: '/catalogue/[slug]', params: { slug: context.slug } }} asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={context.name} style={styles.breadcrumb}>
            <Text numberOfLines={1} style={[styles.crumbText, editorial.type.label, { color: editorial.bronzeText }]}>
              {context.name}
            </Text>
            <Text style={[styles.crumbText, editorial.type.label, { color: editorial.bronzeText }]}>›</Text>
          </Pressable>
        </Link>
      ) : null}
      <Text testID={`exhibit-detail-${exhibit.id}`} accessibilityRole="header"
        style={[styles.title, editorial.type.display, { color: editorial.ink }]}>
        {name}
      </Text>
      {capabilities.model || audioLanguages || capabilities.hotspots > 0 ? (
        <View style={styles.badges}>
          {capabilities.model ? <MediaBadge kind="3d" label={t('ui.mobile.detail.badge-3d', 'Mô hình 3D')} /> : null}
          {audioLanguages ? (
            <MediaBadge kind="audio" label={t('ui.mobile.detail.badge-audio', 'Thuyết minh {languages}', { languages: audioLanguages })} />
          ) : null}
          {capabilities.hotspots > 0 ? (
            <MediaBadge kind="hotspots"
              label={t('ui.mobile.detail.badge-hotspots', '{count} điểm khám phá', { count: capabilities.hotspots })} />
          ) : null}
        </View>
      ) : null}
      {!hasExhibitTranslation(exhibit, locale) ? (
        <Text style={[styles.context, { color: editorial.muted }]}>
          {t('ui.mobile.exhibit.source-copy', 'Một phần nội dung đang hiển thị bằng ngôn ngữ gốc.')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 24, padding: 16 },
  page: { paddingBottom: 32 },
  vitrine: { gap: 24, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 28, width: '100%', maxWidth: 700, alignSelf: 'center' },
  body: { width: '100%', maxWidth: 700, alignSelf: 'center', gap: 28, paddingHorizontal: 16, paddingTop: 20 },
  breadcrumb: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%', gap: 6, minHeight: 48 },
  crumbText: { fontSize: 13, lineHeight: 18, textTransform: 'uppercase', letterSpacing: 1.2, flexShrink: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  heading: { gap: 8 },
  context: { fontSize: 14, lineHeight: 20 },
  title: { fontSize: 34, lineHeight: 40 },
});
