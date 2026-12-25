import { useRouter } from 'expo-router';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NightStatusBar } from '@/components/layout/NightStatusBar';
import { VitrineSurface } from '@/components/ui/VitrineSurface';
import { isFeatureEnabled } from '@/config/env';
import { useI18n } from '@/core/i18n/I18nProvider';
import { AssistantButton } from '@/features/ai/AssistantButton';
import { CatalogueSurface } from '@/features/catalogue/CatalogueSurface';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { HomeContinueSection } from '@/features/home/HomeContinueSection';
import { HomeExperienceSection } from '@/features/home/HomeExperienceSection';
import { HomeFeaturedSection } from '@/features/home/HomeFeaturedSection';
import { HomeHero } from '@/features/home/HomeHero';
import { HomePostsSection } from '@/features/home/HomePostsSection';
import { HomeRoomsSection } from '@/features/home/HomeRoomsSection';
import { HomeStats } from '@/features/home/HomeStats';
import { HomeTopBar } from '@/features/home/HomeTopBar';
import { useHomeContent } from '@/features/home/useHomeContent';
import { NewsletterForm } from '@/features/newsletter/NewsletterForm';
import { toExhibitRef } from '@/features/saved/exhibitRef';
import { useOptionalSaved } from '@/features/saved/SavedProvider';
import { usePullRefresh } from '@/hooks/usePullRefresh';

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { locale, t } = useI18n();
  const saved = useOptionalSaved();
  const theme = useCatalogueTheme();
  const home = useHomeContent();
  const canVisit3d = isFeatureEnabled('scene3d');
  const { refreshing, onRefresh } = usePullRefresh(home.refresh);

  return (
    <CatalogueSurface edges={['left', 'right']}>
      <ScrollView
        testID="home-scroll"
        automaticallyAdjustKeyboardInsets
        refreshControl={(
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()}
            tintColor={theme.bronze} colors={[theme.action]}
            title={t('ui.mobile.common.pull-refresh', 'Kéo để làm mới')} />
        )}
      >
        <VitrineSurface>
          <NightStatusBar />
          <HomeHero hero={home.hero} firstRoom={home.firstRoom} canVisit3d={canVisit3d} />
          <View style={[styles.topBar, { paddingTop: insets.top + 4 }]}>
            <HomeTopBar scanHref="/scan" savedHref={saved ? '/me' : undefined} savedCount={saved?.saved.length ?? 0}>
              <AssistantButton compact />
            </HomeTopBar>
          </View>
        </VitrineSurface>
        <View style={styles.sections}>
          <HomeStats rooms={home.allRooms} />
          {saved ? (
            <HomeContinueSection items={saved.recent} allHref={{ pathname: '/me', params: { tab: 'recent' } }} />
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
          <HomePostsSection index={4} />
          <View style={[styles.newsletter, { borderTopColor: theme.border }]}><NewsletterForm /></View>
        </View>
      </ScrollView>
    </CatalogueSurface>
  );
}

const styles = StyleSheet.create({
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 16, width: '100%', maxWidth: 700, alignSelf: 'center' },
  sections: { gap: 40, paddingHorizontal: 16, paddingTop: 24, paddingBottom: 40, width: '100%', maxWidth: 700, alignSelf: 'center' },
  newsletter: { borderTopWidth: 1, paddingTop: 32 },
});
