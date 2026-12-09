import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Screen } from '@/components/layout/Screen';
import { analytics, useTrackRoomView } from '@/core/observability/analytics';
import { useTheme } from '@/theme/ThemeProvider';
import { consumeArReturnState } from '@/features/ar/arReturnState';
import { GalleryRoomView } from '@/features/scene3d/GalleryRoomView';
import { mapRoomDisplays } from '@/features/scene3d/gallerySlots';
import { usePublicRoom } from '@/features/scene3d/usePublicRoom';

export default function RoomDetailScreen() {
  const { slug, exhibitId, hotspotId } = useLocalSearchParams<{
    slug: string;
    exhibitId?: string;
    hotspotId?: string;
  }>();
  const router = useRouter();
  const theme = useTheme();
  const { state, retry } = usePublicRoom(slug);
  const room = state.status === 'ready' ? state.room : null;
  const [sceneActive, setSceneActive] = useState(false);
  const [restoredState] = useState(() => consumeArReturnState(slug));
  useFocusEffect(useCallback(() => {
    consumeArReturnState(slug);
    setSceneActive(true);
    return () => setSceneActive(false);
  }, [slug]));
  useTrackRoomView(room?.id);
  const displays = useMemo(() => room ? mapRoomDisplays(room) : [], [room]);

  return (
    <Screen edges={['bottom']}>
      {state.status === 'loading' ? (
        <View accessibilityRole="progressbar" style={{ flex: 1, justifyContent: 'center' }}>
          <ActivityIndicator color={theme.colors.primary} />
          <Text style={{ color: theme.colors.text, textAlign: 'center' }}>Đang tải phòng trưng bày...</Text>
        </View>
      ) : state.status === 'error' ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: theme.spacing.lg, gap: theme.spacing.md }}>
          <Text accessibilityRole="alert" style={{ color: theme.colors.text }}>{state.message}</Text>
          <Pressable accessibilityRole="button" onPress={retry}>
            <Text style={{ color: theme.colors.primary }}>Thử lại</Text>
          </Pressable>
        </View>
      ) : (
        <GalleryRoomView
          key={state.room.id}
          roomId={state.room.id}
          roomSlug={state.room.slug}
          roomName={state.room.name}
          displays={displays}
          initialMode={restoredState?.viewMode}
          initialExhibitId={restoredState?.exhibitId ?? exhibitId}
          initialHotspotId={restoredState?.hotspotId ?? hotspotId}
          sceneActive={sceneActive}
          onSelectExhibit={(exhibit) => analytics.track('exhibit_view', { exhibitId: exhibit.id, mode: 'room' })}
          onOpenAr={(exhibit) => router.push({
            pathname: '/ar-exhibit',
            params: { roomSlug: state.room.slug, exhibitId: exhibit.id },
          })}
        />
      )}
    </Screen>
  );
}
