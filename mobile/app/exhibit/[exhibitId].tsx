import { useVisitorLinkParams } from '@/features/navigation/useVisitorLinkParams';
import { useIsRestoring, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { saveArReturnState } from '@/features/ar/arReturnState';
import { isFeatureEnabled } from '@/config/env';
import { useTrackExhibitView } from '@/core/observability/analytics';
import { useIsOnline } from '@/core/network/online-status';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { ExhibitDetailView } from '@/features/catalogue/ExhibitDetailView';
import { getDetailStatus } from '@/features/catalogue/detailStatus';
import { useExhibit } from '@/features/catalogue/exhibit-detail';
import { localizeExhibit } from '@/features/catalogue/localizeContent';
import { CompareTray } from '@/features/compare/CompareTray';
import { useCompareToggle } from '@/features/compare/useCompareToggle';
import { ExhibitTourBar } from '@/features/tour/ExhibitTourBar';
import { useOptionalGuidedTour } from '@/features/tour/GuidedTourProvider';
import { roomKeys } from '@/features/catalogue/room-queries';
import { parseExhibitIntent } from '@/features/navigation/deepLinkParams';
import { LinkFeedback } from '@/features/navigation/LinkFeedback';
import { getRetryDeadline, useRetryAllowed } from '@/features/navigation/retryAfter';
import { useExhibitDestination } from '@/features/navigation/useExhibitDestination';
import { toExhibitRef } from '@/features/saved/exhibitRef';
import { useOptionalSaved } from '@/features/saved/SavedProvider';
import { useI18n } from '@/core/i18n/I18nProvider';

export default function ExhibitDetailScreen() {
  const intent = parseExhibitIntent(useVisitorLinkParams());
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

  const destination = useExhibitDestination(intent, focused);
  const lookup = intent.kind === 'lookup';

  return (
    <CatalogueSurface edges={['bottom', 'left', 'right']}>
      {destination.status === 'ready' ? (
        <ResolvedExhibitDetail key={`${intent.kind}:${destination.slug}:${destination.exhibitId}`}
          slug={destination.slug} exhibitId={destination.exhibitId} lookup={lookup}
          active={focused && foreground}
        />
      ) : (
        <LinkFeedback kind={destination.status} location={lookup}
          onRetry={destination.status === 'error' ? destination.retry : undefined}
        />
      )}
    </CatalogueSurface>
  );
}

function ResolvedExhibitDetail({ slug, exhibitId, lookup, active }: {
  slug: string;
  exhibitId: string;
  lookup: boolean;
  active: boolean;
}) {
  const router = useRouter();
  const client = useQueryClient();
  const isRestoring = useIsRestoring();
  const online = useIsOnline();
  const refreshOnMount = lookup && online;
  const roomKey = roomKeys.detail(slug);
  // Location alone does not establish membership in a room snapshot loaded earlier.
  const [initialUpdateCount] = useState(() => client.getQueryState(roomKey)?.dataUpdateCount ?? 0);
  const { query, exhibit } = useExhibit(slug, exhibitId, lookup ? { enabled: online, refreshOnMount } : undefined);
  const updates = client.getQueryState(roomKey)?.dataUpdateCount ?? 0;
  const status = getDetailStatus({
    slug, exhibitId, query, exhibit, isRestoring,
    awaitingFreshData: refreshOnMount && updates === initialUpdateCount,
  });
  const retryDeadline = getRetryDeadline(query.error, query.errorUpdatedAt);
  const retryAllowed = useRetryAllowed(retryDeadline);
  const { locale } = useI18n();
  const compare = useCompareToggle();
  const tour = useOptionalGuidedTour();
  const saved = useOptionalSaved();
  const recordView = saved?.recordView;
  const viewed = status === 'ready' && exhibit ? exhibit : undefined;
  // Ghi lịch sử một lần cho mỗi hiện vật mở ra (không ghi lại khi đổi ngôn ngữ hay làm mới dữ liệu).
  const viewedId = viewed?.id;
  useTrackExhibitView(viewedId, 'detail');
  const latestRef = useRef({ viewed, locale });
  latestRef.current = { viewed, locale };
  useEffect(() => {
    const current = latestRef.current.viewed;
    if (!recordView || !viewedId || !current) return;
    recordView(toExhibitRef(current, slug, latestRef.current.locale));
  }, [recordView, viewedId, slug]);

  if (status !== 'ready' || !exhibit) {
    return <LinkFeedback kind={status === 'ready' ? 'not-found' : status}
      onRetry={status === 'error' && retryAllowed && online ? () => {
        if (Date.now() >= retryDeadline) void query.refetch({ cancelRefetch: false });
      } : undefined}
    />;
  }

  const room = query.data;
  const touring = Boolean(room && tour && tour.status !== 'idle' && tour.roomId === room.id);
  return (
    <View style={{ flex: 1 }}>
    <ExhibitDetailView
      exhibit={exhibit}
      room={room}
      comparing={compare.isComparing(exhibit.id)}
      onToggleCompare={() => compare.toggle(toExhibitRef(exhibit, slug, locale))}
      onStartTour={tour && room && !touring && room.exhibits.length > 1 ? () => tour.start(room, exhibit.id) : undefined}
      status={status}
      canVisit3d={isFeatureEnabled('scene3d')}
      active={active}
      onOpenAr={isFeatureEnabled('ar') && Platform.OS !== 'web' ? () => {
        saveArReturnState({ roomSlug: slug, exhibitId: exhibit.id, viewMode: '3d' });
        router.push({ pathname: '/ar-exhibit', params: { roomSlug: slug, exhibitId: exhibit.id } });
      } : undefined}
      saved={saved?.isSaved(exhibit.id) ?? false}
      onToggleSave={saved ? () => saved.toggleSaved(toExhibitRef(exhibit, slug, locale)) : undefined}
      onSelectRelated={(nextId) => router.push({ pathname: '/exhibit/[exhibitId]', params: { exhibitId: nextId, slug } })}
      onReport={() => router.push({
        pathname: '/report/[exhibitId]',
        params: {
          exhibitId: exhibit.id,
          ...(exhibit.revisionId ? { reportedRevisionId: exhibit.revisionId } : {}),
        },
      })}
    />
      <CompareTray />
      {room ? (
        <ExhibitTourBar room={room} exhibitId={exhibit.id}
          nameOf={(id) => { const item = room.exhibits.find((entry) => entry.id === id); return item ? localizeExhibit(item, locale).name : ''; }}
          onNavigate={(nextId) => router.replace({ pathname: '/exhibit/[exhibitId]', params: { exhibitId: nextId, slug } })} />
      ) : null}
    </View>
  );
}
