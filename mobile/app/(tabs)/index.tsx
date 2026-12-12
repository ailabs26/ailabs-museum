import { useRouter } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { isFeatureEnabled } from '@/config/env';
import { useT } from '@/core/i18n/I18nProvider';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { HomeExperienceSection } from '@/features/home/HomeExperienceSection';
import { HomeFeaturedSection } from '@/features/home/HomeFeaturedSection';
import { HomeHero } from '@/features/home/HomeHero';
import { HomeRoomsSection } from '@/features/home/HomeRoomsSection';
import { HomeTopBar } from '@/features/home/HomeTopBar';
import { useHomeContent } from '@/features/home/useHomeContent';

export default function HomeScreen() {
  const router = useRouter();
  const t = useT();
  const theme = useCatalogueTheme();
  const home = useHomeContent();
  const canVisit3d = isFeatureEnabled('scene3d');
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await home.refresh();
    } finally {
      setRefreshing(false);
    }
  };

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
        <HomeTopBar />
        <HomeHero hero={home.hero} firstRoom={home.firstRoom} canVisit3d={canVisit3d} />
        <HomeRoomsSection rooms={home.rooms} state={home.roomsState} onRetry={home.retryRooms} canVisit3d={canVisit3d} />
        {home.firstRoom ? (
          <HomeFeaturedSection
            items={home.featured} firstRoom={home.firstRoom} state={home.featuredState}
            onRetry={home.retryFeatured}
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
