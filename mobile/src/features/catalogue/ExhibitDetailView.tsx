import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Loading } from '@/components/feedback/Loading';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useTheme } from '@/theme/ThemeProvider';
import { useI18n } from '@/core/i18n/I18nProvider';
import { toBcp47 } from '@/core/i18n/format';
import { AudioGuidePlayer } from './AudioGuidePlayer';
import { ImageViewerModal } from './ImageViewerModal';
import { useCatalogueTheme } from './catalogueTheme';
import { resolveAltText } from './exhibit-detail';
import { hasExhibitTranslation, localizeExhibit, localizeRoom, resolveTranscript } from './localizeContent';
import type { PublicRoomExhibitPayload, PublicRoomPayload } from '@/features/scene3d/museumTypes';

/**
 * Màn chi tiết hiện vật 2D (MOB-E5-01): tiêu đề, ảnh (kèm alt text), mô tả và transcript.
 * Chạm ảnh mở trình xem toàn màn hình có pinch-zoom (MOB-E5-03).
 * Presentational thuần để unit test; route truyền sẵn trạng thái query.
 */
export function ExhibitDetailView({
  exhibit,
  room,
  loading,
  errorMessage,
  onRetry,
  onReport,
}: {
  exhibit: PublicRoomExhibitPayload | undefined;
  room?: PublicRoomPayload;
  loading: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  onReport?: () => void;
}) {
  const theme = useTheme();
  const editorial = useCatalogueTheme();
  const { locale, t } = useI18n();
  const [viewerExhibitId, setViewerExhibitId] = useState<string | null>(null);

  if (loading) return <Loading fullscreen message={t('ui.exhibit.loading', 'Đang tải hiện vật…')} />;

  if (errorMessage) {
    return (
      <EmptyState
        title={t('ui.mobile.exhibit.load-error', 'Không tải được hiện vật')}
        description={errorMessage}
        actionLabel={onRetry ? t('ui.common.retry', 'Thử lại') : undefined}
        onAction={onRetry}
      />
    );
  }

  if (!exhibit) {
    return (
      <EmptyState
        title={t('ui.exhibit.not-found', 'Không tìm thấy hiện vật')}
        description={t('ui.exhibit.not-found-detail', 'Hiện vật không có trong bộ sưu tập công khai của phòng này.')}
      />
    );
  }

  const { name, description } = localizeExhibit(exhibit, locale);
  const alt = resolveAltText(exhibit.image, locale, name);
  const transcript = resolveTranscript(exhibit, locale);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.heading}>
        {room ? (
          <Text style={[styles.context, { color: editorial.muted }]}>{localizeRoom(room, locale).name}</Text>
        ) : null}
        <Text accessibilityRole="header" style={[styles.title, { color: editorial.ink, fontFamily: editorial.headingFont }]}>
          {name}
        </Text>
        {!hasExhibitTranslation(exhibit, locale) ? (
          <Text style={[styles.context, { color: editorial.muted }]}>
            {t('ui.mobile.exhibit.source-copy', 'Một phần nội dung đang hiển thị bằng ngôn ngữ gốc.')}
          </Text>
        ) : null}
      </View>

      {exhibit.image ? (
        <>
          <Pressable
            accessibilityRole="imagebutton"
            accessibilityLabel={alt}
            accessibilityHint={t('ui.mobile.exhibit.image-hint', 'Mở ảnh toàn màn hình để phóng to')}
            onPress={() => setViewerExhibitId(exhibit.id)}
            testID="exhibit-image"
          >
            <Image
              accessible={false}
              source={{ uri: exhibit.image.url }}
              contentFit="cover"
              style={{
                width: '100%',
                aspectRatio: 4 / 3,
                borderRadius: theme.radius.lg,
                backgroundColor: theme.colors.surface,
              }}
            />
          </Pressable>
          <ImageViewerModal
            visible={viewerExhibitId === exhibit.id}
            uri={exhibit.image.url}
            alt={alt}
            onClose={() => setViewerExhibitId(null)}
          />
        </>
      ) : null}

      {exhibit.audio ? <AudioGuidePlayer exhibitId={exhibit.id} audio={exhibit.audio} /> : null}

      {description.trim() ? <Text style={[styles.story, { color: editorial.ink }]}>{description}</Text> : null}

      {transcript.text && transcript.locale ? (
        <View style={{ gap: theme.spacing.xs }}>
          <AppText variant="heading">{t('ui.exhibit.transcript', 'Bản thuyết minh')}</AppText>
          {transcript.locale === 'vi' && locale !== 'vi' ? (
            <AppText variant="caption" color="textMuted">
              {t('ui.mobile.exhibit.transcript-original', 'Chưa có bản dịch thuyết minh, đang hiển thị bản tiếng Việt gốc.')}
            </AppText>
          ) : null}
          <AppText variant="body" color="textMuted" accessibilityLanguage={toBcp47(transcript.locale)}>
            {transcript.text}
          </AppText>
        </View>
      ) : null}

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
  story: { fontSize: 16, lineHeight: 26 },
  title: { fontSize: 32, lineHeight: 38, fontWeight: '700' },
});
