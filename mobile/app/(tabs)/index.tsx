import { useRouter } from 'expo-router';
import { RefreshControl, ScrollView } from 'react-native';
import { isFeatureEnabled } from '@/config/env';
import { useI18n } from '@/core/i18n/I18nProvider';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { HomeContinueSection } from '@/features/home/HomeContinueSection';
import { HomeExperienceSection } from '@/features/home/HomeExperienceSection';
import { HomeFeaturedSection } from '@/features/home/HomeFeaturedSection';
import { HomeHero } from '@/features/home/HomeHero';
import { HomeRoomsSection } from '@/features/home/HomeRoomsSection';
import { HomeTopBar } from '@/features/home/HomeTopBar';
import { useHomeContent } from '@/features/home/useHomeContent';
import { toExhibitRef } from '@/features/saved/exhibitRef';
import { useOptionalSaved } from '@/features/saved/SavedProvider';
import { usePullRefresh } from '@/hooks/usePullRefresh';

export default function HomeScreen() {
  const router = useRouter();
  const { locale, t } = useI18n();
  const saved = useOptionalSaved();
  const theme = useCatalogueTheme();
  const home = useHomeContent();
  const canVisit3d = isFeatureEnabled('scene3d');
  const { refreshing, onRefresh } = usePullRefresh(home.refresh);

  return (
    <CatalogueSurface edges={['top', 'left', 'right']}>
      <ScrollView
        testID="home-scroll"
        contentContainerStyle={{ gap: 28, padding: 16, paddingBottom: 32 }}
        refreshControl={(
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()}
            tintColor={theme.bronze} colors={[theme.action]}
            title={t('ui.mobile.common.pull-refresh', 'Kéo để làm mới')} />
        )}
      >
        <HomeTopBar scanHref="/scan" savedHref={saved ? '/saved' : undefined} savedCount={saved?.saved.length ?? 0} />
        <HomeHero hero={home.hero} firstRoom={home.firstRoom} canVisit3d={canVisit3d} />
        {saved ? (
          <HomeContinueSection items={saved.recent} allHref={{ pathname: '/saved', params: { tab: 'recent' } }} />
        ) : null}
        <HomeRoomsSection rooms={home.rooms} state={home.roomsState} onRetry={home.retryRooms} canVisit3d={canVisit3d} />
        {home.firstRoom ? (
          <HomeFeaturedSection
            items={home.featured} firstRoom={home.firstRoom} state={home.featuredState}
            onRetry={home.retryFeatured}
            isSaved={saved ? ({ exhibit }) => saved.isSaved(exhibit.id) : undefined}
            onToggleSave={saved ? ({ exhibit, roomSlug }) => saved.toggleSaved(toExhibitRef(exhibit, roomSlug, locale)) : undefined}
            onSelect={({ exhibit, roomSlug }) => router.push({
              pathname: '/exhibit/[exhibitId]', params: { exhibitId: exhibit.id, slug: roomSlug },
            })}
          />
        ) : null}
        <HomeExperienceSection firstRoom={home.firstRoom} audio={home.audio} canVisit3d={canVisit3d} />
      </ScrollView>
    </CatalogueSurface>
  );
}
