import { ScrollView } from 'react-native';
import { isFeatureEnabled } from '@/config/env';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { HomeHero } from '@/features/home/HomeHero';
import { HomeRoomsSection } from '@/features/home/HomeRoomsSection';
import { useHomeContent } from '@/features/home/useHomeContent';

export default function HomeScreen() {
  const home = useHomeContent();
  const canVisit3d = isFeatureEnabled('scene3d');

  return (
    <CatalogueSurface>
      <ScrollView contentContainerStyle={{ gap: 24, padding: 16 }}>
        <HomeHero hero={home.hero} firstRoom={home.firstRoom} canVisit3d={canVisit3d} />
        <HomeRoomsSection rooms={home.rooms} state={home.roomsState} onRetry={home.retryRooms} canVisit3d={canVisit3d} />
      </ScrollView>
    </CatalogueSurface>
  );
}
