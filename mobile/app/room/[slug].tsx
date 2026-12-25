import { useVisitorLinkParams } from '@/features/navigation/useVisitorLinkParams';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { useOptionalToast } from '@/components/feedback/ToastProvider';
import { NightStatusBar } from '@/components/layout/NightStatusBar';
import { Screen } from '@/components/layout/Screen';
import { isFeatureEnabled } from '@/config/env';
import { useI18n, useT } from '@/core/i18n/I18nProvider';
import { analytics, useTrackRoomView } from '@/core/observability/analytics';
import { consumeArReturnState, peekArReturnState } from '@/features/ar/arReturnState';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { LinkFeedback } from '@/features/navigation/LinkFeedback';
import { localizeRoom } from '@/features/catalogue/localizeContent';
import { useRoomsQuery } from '@/features/catalogue/room-queries';
import { parseRoomIntent } from '@/features/navigation/deepLinkParams';
import { resolveRoomTarget, type ValidRoomIntent } from '@/features/navigation/roomLinkTarget';
import { useRoomLink } from '@/features/navigation/useRoomLink';
import { GalleryRoomView } from '@/features/scene3d/GalleryRoomView';
import { mapRoomDisplays } from '@/features/scene3d/gallerySlots';
import { useTheme } from '@/theme/ThemeProvider';
import { night } from '@/theme/tokens';

export default function RoomDetailScreen() {
  const intent = parseRoomIntent(useVisitorLinkParams());
  const sceneEnabled = isFeatureEnabled('scene3d');
  if (intent.kind === 'invalid') {
    return (
      <CatalogueSurface edges={['top', 'bottom', 'left', 'right']}>
        <LinkFeedback kind="invalid" />
      </CatalogueSurface>
    );
  }
  if (!sceneEnabled && !intent.exhibitId) {
    return <RoomFallback slug={intent.slug} invalidTarget={intent.invalidTarget} />;
  }
  return <RoomBySlug key={intent.slug} intent={intent} sceneEnabled={sceneEnabled} />;
}

function useInvalidTargetMessage() {
  const t = useT();
  return t('ui.mobile.links.target-invalid', 'Không tìm thấy hiện vật hoặc điểm thông tin được liên kết trong phòng này.');
}

function RoomFallback({ slug, exhibitId, invalidTarget }: {
  slug: string;
  exhibitId?: string;
  invalidTarget: boolean;
}) {
  const message = useInvalidTargetMessage();
  const toast = useOptionalToast();
  useEffect(() => {
    if (invalidTarget) toast?.show(message);
  }, [invalidTarget, message, toast]);

  return <Redirect href={exhibitId
    ? { pathname: '/exhibit/[exhibitId]', params: { exhibitId, slug } }
    : { pathname: '/catalogue/[slug]', params: { slug } }}
  />;
}

function RoomBySlug({ intent, sceneEnabled }: { intent: ValidRoomIntent; sceneEnabled: boolean }) {
  const router = useRouter();
  const theme = useTheme();
  const { locale, t } = useI18n();
  const roomList = useRoomsQuery().data;
  const invalidTargetMessage = useInvalidTargetMessage();
  const state = useRoomLink(intent.slug);
  const room = state.status === 'ready' ? state.room : undefined;
  const identity = JSON.stringify([intent.exhibitId, intent.hotspotId, intent.invalidTarget]);
  const [sceneActive, setSceneActive] = useState(false);
  const [restored] = useState(() => {
    const snapshot = peekArReturnState();
    return snapshot?.roomSlug === intent.slug ? { identity, snapshot } : undefined;
  });

  useFocusEffect(useCallback(() => {
    if (sceneEnabled) consumeArReturnState(intent.slug);
    setSceneActive(sceneEnabled);
    return () => setSceneActive(false);
  }, [intent.slug, sceneEnabled]));

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/tour');
    }
  }, [router]);

  useTrackRoomView(sceneEnabled ? room?.id : undefined);
  const displays = useMemo(() => room && sceneEnabled ? mapRoomDisplays(room) : [], [room, sceneEnabled]);

  if (state.status !== 'ready') {
    const title = state.status === 'loading' ? t('ui.tour.loading-room', 'Đang tải phòng trưng bày…')
      : state.status === 'not-found' ? t('ui.exhibit.room-not-found', 'Không tìm thấy phòng trưng bày')
        : state.status === 'error' ? t('ui.tour.room-load-error', 'Không tải được phòng trưng bày')
          : undefined;
    return (
      <CatalogueSurface edges={['top', 'bottom', 'left', 'right']}>
        <LinkFeedback kind={state.status} title={title} onRetry={state.status === 'error' ? state.retry : undefined} />
      </CatalogueSurface>
    );
  }

  const target = resolveRoomTarget(intent, state.room);
  if (!sceneEnabled) {
    return <RoomFallback slug={intent.slug} exhibitId={target.exhibitId} invalidTarget={target.invalidTarget} />;
  }

  const snapshot = restored && restored.identity === identity && !target.invalidTarget
    && (!intent.exhibitId || (intent.exhibitId === restored.snapshot.exhibitId && intent.hotspotId === restored.snapshot.hotspotId))
    ? restored.snapshot : undefined;
  const snapshotTarget = snapshot && resolveRoomTarget({
    kind: 'valid', slug: intent.slug, exhibitId: snapshot.exhibitId, hotspotId: snapshot.hotspotId, invalidTarget: false,
  }, state.room);
  const initialExhibitId = target.exhibitId ?? (target.invalidTarget ? null : snapshotTarget?.exhibitId);

  const rooms = roomList?.map((item) => localizeRoom(item, locale));
  return (
    <Screen edges={[]} style={styles.scene}>
      <NightStatusBar />
      {target.invalidTarget ? (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={{ color: theme.colors.text, backgroundColor: theme.colors.surface, padding: theme.spacing.md }}
        >
          {invalidTargetMessage}
        </Text>
      ) : null}
      <GalleryRoomView
        key={JSON.stringify([state.room.id, identity, target.exhibitId, target.hotspotId])}
        roomId={state.room.id}
        roomSlug={state.room.slug}
        roomName={state.room.name}
        displays={displays}
        initialMode={snapshotTarget?.exhibitId ? snapshot?.viewMode : undefined}
        initialExhibitId={initialExhibitId}
        initialHotspotId={target.exhibitId ? target.hotspotId : snapshotTarget?.hotspotId}
        sceneActive={sceneActive}
        onBack={handleBack}
        rooms={rooms}
        onSwitchRoom={(slug) => router.replace({ pathname: '/room/[slug]', params: { slug } })}
        onSelectExhibit={(exhibit) => analytics.track('exhibit_view', { exhibitId: exhibit.id, mode: 'room' })}
        onOpenDetail={(exhibit) => router.push({
          pathname: '/exhibit/[exhibitId]',
          params: { exhibitId: exhibit.id, slug: state.room.slug },
        })}
        onOpenAr={(exhibit) => router.push({
          pathname: '/ar-exhibit',
          params: { roomSlug: state.room.slug, exhibitId: exhibit.id },
        })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ scene: { padding: 0, backgroundColor: night.bg } });
