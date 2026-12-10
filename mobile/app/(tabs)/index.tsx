import { useRouter } from 'expo-router';
import { ScrollView } from 'react-native';
import { isFeatureEnabled } from '@/config/env';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { HomeExperienceSection } from '@/features/home/HomeExperienceSection';
import { HomeFeaturedSection } from '@/features/home/HomeFeaturedSection';
import { HomeHero } from '@/features/home/HomeHero';
import { HomeRoomsSection } from '@/features/home/HomeRoomsSection';
import { useHomeContent } from '@/features/home/useHomeContent';

export default function HomeScreen() {
  const router = useRouter();
  const home = useHomeContent();
  const canVisit3d = isFeatureEnabled('scene3d');

  return (
    <CatalogueSurface edges={['top', 'left', 'right']}>
      <ScrollView testID="screen-home" contentContainerStyle={{ gap: 24, padding: 16 }}>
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
