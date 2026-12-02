import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Loading } from '@/components/feedback/Loading';
import { EmptyState } from '@/components/feedback/EmptyState';
import { useTheme } from '@/theme/ThemeProvider';
import { AudioGuidePlayer } from './AudioGuidePlayer';
import { ImageViewerModal } from './ImageViewerModal';
import { resolveAltText } from './exhibit-detail';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';

/**
 * Màn chi tiết hiện vật 2D (MOB-E5-01): tiêu đề, ảnh (kèm alt text), mô tả và transcript.
 * Chạm ảnh mở trình xem toàn màn hình có pinch-zoom (MOB-E5-03).
 * Presentational thuần để unit test; route truyền sẵn trạng thái query.
 */
export function ExhibitDetailView({
  exhibit,
  loading,
  errorMessage,
  onRetry,
  onReport,
}: {
  exhibit: PublicRoomExhibitPayload | undefined;
  loading: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  onReport?: () => void;
}) {
  const theme = useTheme();
  const [viewerOpen, setViewerOpen] = useState(false);

  if (loading) return <Loading fullscreen message="Đang tải hiện vật…" />;

  if (errorMessage) {
    return (
      <EmptyState
        title="Không tải được hiện vật"
        description={errorMessage}
        actionLabel={onRetry ? 'Thử lại' : undefined}
        onAction={onRetry}
      />
    );
  }

  if (!exhibit) {
    return (
      <EmptyState
        title="Không tìm thấy hiện vật"
        description="Hiện vật không còn trong phòng này."
      />
    );
  }

  const alt = resolveAltText(exhibit.image);

  return (
    <ScrollView contentContainerStyle={{ gap: theme.spacing.md, padding: theme.spacing.md }}>
      <AppText variant="title">{exhibit.name}</AppText>

      {exhibit.image ? (
        <>
          <Pressable
            accessibilityRole="imagebutton"
            accessibilityLabel={alt || exhibit.name}
            accessibilityHint="Mở ảnh toàn màn hình để phóng to"
            onPress={() => setViewerOpen(true)}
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
            visible={viewerOpen}
            uri={exhibit.image.url}
            alt={alt || exhibit.name}
            onClose={() => setViewerOpen(false)}
          />
        </>
      ) : null}

      {exhibit.description ? <AppText variant="body">{exhibit.description}</AppText> : null}

      {exhibit.audio ? <AudioGuidePlayer audio={exhibit.audio} /> : null}

      {exhibit.transcript ? (
        <View style={{ gap: theme.spacing.xs }}>
          <AppText variant="heading">Thuyết minh</AppText>
          <AppText variant="body" color="textMuted">
            {exhibit.transcript}
          </AppText>
        </View>
      ) : null}

      {onReport ? (
        <Button
          label="Báo cáo nội dung sai"
          variant="ghost"
          onPress={onReport}
          style={{ marginTop: theme.spacing.sm }}
        />
      ) : null}
    </ScrollView>
  );
}
