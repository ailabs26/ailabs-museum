import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, BackHandler, Pressable, Text, View } from 'react-native';
import { Screen } from '@/components/layout/Screen';
import { useTrackExhibitView } from '@/core/observability/analytics';
import { useT } from '@/core/i18n/I18nProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { ArExhibitExperienceView } from '@/features/ar/ArExhibitExperienceView';
import { useOptionalGlobalAudio } from '@/features/audio/GlobalAudioProvider';
import { peekArReturnState } from '@/features/ar/arReturnState';
import { mapRoomDisplays } from '@/features/scene3d/gallerySlots';
import { usePublicRoom } from '@/features/scene3d/usePublicRoom';

export default function ArExhibitScreen() {
  const { roomSlug, exhibitId, hotspotId } = useLocalSearchParams<{
    roomSlug: string;
    exhibitId: string;
    hotspotId?: string;
  }>();
  const router = useRouter();
  const theme = useTheme();
  const t = useT();
  const { state, retry } = usePublicRoom(roomSlug);
  const room = state.status === 'ready' ? state.room : null;
  const exhibit = useMemo(() => room && exhibitId
    ? mapRoomDisplays(room).find((item) => item.id === exhibitId) ?? null
    : null, [room, exhibitId]);
  useTrackExhibitView(exhibit?.id, 'ar');

  // AR cần camera + âm thanh môi trường: tạm dừng thuyết minh đang phát (khách tự phát lại từ thanh mini).
  const pauseAudio = useRef(useOptionalGlobalAudio()?.pause);
  useEffect(() => {
    void pauseAudio.current?.();
  }, []);

  const handleExit = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    const snapshot = peekArReturnState();
    const targetExhibitId = snapshot?.exhibitId ?? exhibitId;
    const targetHotspotId = hotspotId ?? snapshot?.hotspotId;
    router.replace({
      pathname: '/room/[slug]',
      params: {
        slug: roomSlug,
        ...(targetExhibitId ? { exhibitId: targetExhibitId } : {}),
        ...(targetHotspotId ? { hotspotId: targetHotspotId } : {}),
      },
    });
  }, [exhibitId, hotspotId, roomSlug, router]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleExit();
      return true;
    });
    return () => subscription.remove();
  }, [handleExit]);

  return (
    <Screen edges={['bottom']}>
      {state.status === 'loading' ? (
        <View accessibilityRole="progressbar" style={{ flex: 1, justifyContent: 'center' }}>
          <ActivityIndicator color={theme.colors.primary} />
          <Text style={{ color: theme.colors.text, textAlign: 'center' }}>{t('ui.exhibit.loading', 'Đang tải hiện vật…')}</Text>
        </View>
      ) : state.status === 'error' || !exhibit ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: theme.spacing.lg, gap: theme.spacing.md }}>
          <Text accessibilityRole="alert" style={{ color: theme.colors.text }}>
            {state.status === 'error' && state.reason === 'offline'
              ? t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.')
              : state.status === 'error'
              ? t('ui.exhibit.load-error', 'Không tải được nội dung')
              : t('ui.mobile.ar.not-found', 'Không tìm thấy hiện vật đã xuất bản trong phòng này.')}
          </Text>
          <Pressable accessibilityRole="button" onPress={retry} style={{ minHeight: 48, justifyContent: 'center' }}>
            <Text style={{ color: theme.colors.primary }}>{t('ui.common.retry', 'Thử lại')}</Text>
          </Pressable>
        </View>
      ) : (
        <ArExhibitExperienceView
          exhibit={exhibit}
          onFallback3D={handleExit}
          onExit={handleExit}
        />
      )}
    </Screen>
  );
}
