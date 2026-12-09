import { useIsRestoring } from '@tanstack/react-query';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { isFeatureEnabled } from '@/config/env';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { ExhibitDetailView } from '@/features/catalogue/ExhibitDetailView';
import { getDetailStatus, readDetailParam } from '@/features/catalogue/detailStatus';
import { useExhibit } from '@/features/catalogue/exhibit-detail';

export default function ExhibitDetailScreen() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const isRestoring = useIsRestoring();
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

  const slug = readDetailParam(params.slug ?? params.roomSlug);
  const exhibitId = readDetailParam(params.exhibitId);
  const { query, exhibit } = useExhibit(exhibitId ? slug : undefined, exhibitId);
  const status = getDetailStatus({ slug, exhibitId, query, exhibit, isRestoring });
  const visibleExhibit = status === 'ready' ? exhibit : undefined;
  const room = query.data?.slug === slug ? query.data : undefined;

  return (
    <CatalogueSurface edges={['bottom', 'left', 'right']}>
      <ExhibitDetailView
        exhibit={visibleExhibit}
        room={room}
        status={status}
        canVisit3d={isFeatureEnabled('scene3d')}
        active={focused && foreground}
        onRetry={status === 'error' ? () => void query.refetch() : undefined}
        onReport={visibleExhibit ? () => router.push({
          pathname: '/report/[exhibitId]',
          params: {
            exhibitId: visibleExhibit.id,
            ...(visibleExhibit.revisionId ? { reportedRevisionId: visibleExhibit.revisionId } : {}),
          },
        }) : undefined}
      />
    </CatalogueSurface>
  );
}
