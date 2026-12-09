import { StyleSheet, Text, View } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { CatalogueAction } from '@/features/catalogue/CatalogueSurface';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import type { PublicRoomSummary } from '@/features/scene3d/publicRoomApi';
import type { HomeExhibit } from './homeContent';

export function HomeExperienceSection({ firstRoom, audio, canVisit3d }: {
  firstRoom?: PublicRoomSummary;
  audio?: HomeExhibit;
  canVisit3d: boolean;
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  return (
    <View style={[styles.panel, { backgroundColor: theme.paper, borderColor: theme.border }]}>
      <Text accessibilityRole="header" style={[styles.heading, { color: theme.ink, fontFamily: theme.headingFont }]}>
        {canVisit3d
          ? t('ui.home.story.title', 'Hai cách khám phá di sản')
          : t('ui.mobile.home.story-title', 'Khám phá di sản')}
      </Text>
      {canVisit3d ? (
        <View style={styles.group}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>
            {t('ui.home.story.tour.title', 'Tham quan trong không gian 3D')}
          </Text>
          <Text style={[styles.body, { color: theme.muted }]}>
            {t('ui.mobile.home.story-3d', 'Khám phá các phòng trưng bày trong không gian 3D.')}
          </Text>
          {firstRoom ? (
            <CatalogueAction
              label={t('ui.mobile.catalogue.open-3d', 'Tham quan 3D')}
              href={{ pathname: '/room/[slug]', params: { slug: firstRoom.slug } }}
              variant="outline"
            />
          ) : null}
        </View>
      ) : null}
      <View style={styles.group}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>
          {t('ui.home.story.audio.title', 'Lắng nghe thuyết minh')}
        </Text>
        <Text style={[styles.body, { color: theme.muted }]}>
          {t('ui.home.story.audio.text', 'Một số hiện vật có thuyết minh âm thanh trên trang chi tiết.')}
        </Text>
        {audio ? (
          <CatalogueAction
            label={t('ui.mobile.home.audio-cta', 'Xem hiện vật có thuyết minh')}
            href={{ pathname: '/exhibit/[exhibitId]', params: { exhibitId: audio.exhibit.id, slug: audio.roomSlug } }}
            variant="outline"
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: 16, padding: 20, gap: 16 },
  group: { gap: 8 },
  heading: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 24 },
});
