import { ScrollView } from 'react-native';
import { isFeatureEnabled } from '@/config/env';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { HomeFeedback } from '@/features/home/HomeFeedback';
import { HomeHero } from '@/features/home/HomeHero';
import { useHomeContent } from '@/features/home/useHomeContent';

export default function HomeScreen() {
  const home = useHomeContent();
  const canVisit3d = isFeatureEnabled('scene3d');

  return (
    <CatalogueSurface>
      <ScrollView contentContainerStyle={{ gap: 24, padding: 16 }}>
        <HomeHero hero={home.hero} firstRoom={home.firstRoom} canVisit3d={canVisit3d} />
        <HomeFeedback state={home.roomsState} section="rooms" onRetry={home.retryRooms} />
      </ScrollView>
    </CatalogueSurface>
  );
}
