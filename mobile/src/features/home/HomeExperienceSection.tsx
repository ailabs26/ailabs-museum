import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import type { PublicRoomSummary } from '@/features/scene3d/publicRoomApi';
import type { HomeExhibit } from './homeContent';

function ExperienceCard({ icon, title, body, children, testID }: {
  icon: VisitorIconName; title: string; body: string; children?: ReactNode; testID: string;
}) {
  const theme = useCatalogueTheme();
  return (
    <View testID={testID} style={[styles.card, theme.cardShadow, { backgroundColor: theme.paper, borderColor: theme.hairline }]}>
      <View style={[styles.iconRing, { backgroundColor: theme.bronzeSoft }]}>
        <VisitorIcon name={icon} color={theme.bronzeText} size={22} />
      </View>
      <Text accessibilityRole="header" style={[styles.title, theme.type.title, { color: theme.ink }]}>{title}</Text>
      <Text style={[styles.body, theme.type.body, { color: theme.muted }]}>{body}</Text>
      {children}
    </View>
  );
}

/** Hai thẻ trải nghiệm ngang: Không gian 3D & AR + Thuyết minh đa ngôn ngữ (icon đồng trong vòng mờ). */
export function HomeExperienceSection({ firstRoom, audio, canVisit3d }: {
  firstRoom?: PublicRoomSummary;
  audio?: HomeExhibit;
  canVisit3d: boolean;
}) {
  const t = useT();
  return (
    <View style={styles.section}>
      <SectionHeader index={3}
        eyebrow={t('ui.mobile.home.experience-eyebrow', 'Trải nghiệm')}
        title={canVisit3d
          ? t('ui.home.story.title', 'Hai cách khám phá di sản')
          : t('ui.mobile.home.story-title', 'Khám phá di sản')}
      />
      <View style={styles.row}>
        {canVisit3d ? (
          <ExperienceCard testID="experience-3d" icon="cube-outline"
            title={t('ui.home.story.tour.title', 'Tham quan trong không gian 3D')}
            body={t('ui.mobile.home.story-3d', 'Khám phá các phòng trưng bày trong không gian 3D.')}>
            {firstRoom ? (
              <EditorialButton variant="ghost" size="compact" iconRight="arrow-forward" style={styles.cta}
                label={t('ui.mobile.catalogue.open-3d', 'Tham quan 3D')}
                href={{ pathname: '/room/[slug]', params: { slug: firstRoom.slug } }} />
            ) : null}
          </ExperienceCard>
        ) : null}
        <ExperienceCard testID="experience-audio" icon="headset-outline"
          title={t('ui.home.story.audio.title', 'Lắng nghe thuyết minh')}
          body={t('ui.home.story.audio.text', 'Một số hiện vật có thuyết minh âm thanh trên trang chi tiết.')}>
          {audio ? (
            <EditorialButton variant="ghost" size="compact" iconRight="arrow-forward" style={styles.cta}
              label={t('ui.mobile.home.audio-cta', 'Xem hiện vật có thuyết minh')}
              href={{ pathname: '/exhibit/[exhibitId]', params: { exhibitId: audio.exhibit.id, slug: audio.roomSlug } }} />
          ) : null}
        </ExperienceCard>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { flexGrow: 1, flexBasis: 220, borderWidth: 1, borderRadius: 4, padding: 18, gap: 8 },
  iconRing: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { fontSize: 18, lineHeight: 24 },
  body: { fontSize: 14, lineHeight: 21 },
  cta: { alignSelf: 'flex-start', paddingHorizontal: 0, marginTop: 'auto' },
});
