import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { resolveAltText } from '@/features/catalogue/exhibit-detail';
import { localizeExhibit } from '@/features/catalogue/localizeContent';
import type { PublicRoomSummary } from '@/features/scene3d/publicRoomApi';
import type { HomeExhibit } from './homeContent';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const HERO_ARTWORK = require('../../../assets/aura-gallery-hero.webp');

/** Thumbnail vuông của hiện vật tuyển chọn; lỗi ảnh thì giữ khung và vẽ ký hiệu thay thế. */
function CuratorThumbnail({ uri, alt, identity }: { uri: string; alt: string; identity: string }) {
  const theme = useCatalogueTheme();
  const [failed, setFailed] = useState(false);
  return (
    <View testID="home-hero-frame" style={[styles.thumb, { backgroundColor: theme.sand }]}>
      {failed ? (
        <VisitorIcon name="image-outline" color={theme.muted} size={22} />
      ) : (
        <Image
          testID="home-hero-image"
          source={uri}
          alt={alt}
          accessible={Boolean(alt)}
          contentFit="cover"
          recyclingKey={identity}
          cachePolicy="disk"
          onError={() => setFailed(true)}
          style={styles.thumbImage}
        />
      )}
    </View>
  );
}

/**
 * Hero Trang chủ Luxury Editorial: ảnh kiến trúc bảo tàng phủ gradient tối, eyebrow đồng, tiêu đề
 * Newsreader, hàng CTA Primary (champagne) + Secondary (kính mờ), mini-card "Tuyển chọn" kính mờ.
 */
export function HomeHero({ hero, firstRoom, canVisit3d }: {
  hero?: HomeExhibit;
  firstRoom?: PublicRoomSummary;
  canVisit3d: boolean;
}) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const first = t('ui.home.title.first', 'Chạm vào di sản.');
  const second = t('ui.home.title.second', 'Khám phá theo cách của bạn.');
  const badge = t('ui.mobile.home.badge', 'Bộ sưu tập di sản số');
  const openDetail = t('ui.mobile.catalogue.open-detail', 'Xem chi tiết');
  const explore = t('ui.mobile.home.explore', 'Khám phá bộ sưu tập');
  const uri = hero?.exhibit.image?.url.trim();
  const exhibit = hero && localizeExhibit(hero.exhibit, locale);
  const alt = resolveAltText(exhibit?.image, locale).trim();
  const identity = hero && exhibit && uri ? `${hero.roomSlug}:${exhibit.id}:${uri}` : undefined;
  const show3d = canVisit3d && firstRoom;

  return (
    <View style={[styles.hero, { backgroundColor: theme.charcoal }]}>
      <Image
        testID="home-hero-artwork"
        source={HERO_ARTWORK}
        accessible={false}
        contentFit="cover"
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        testID="home-hero-scrim"
        pointerEvents="none"
        colors={['rgba(11, 18, 16, 0.18)', 'rgba(11, 18, 16, 0.62)', 'rgba(11, 18, 16, 0.94)']}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.content}>
        <Text style={[styles.eyebrow, theme.type.label, { color: theme.bronze }]}>
          {`AURA MUSEUM · ${badge}`.toUpperCase()}
        </Text>
        <Text
          testID="home-heading"
          accessibilityRole="header"
          textBreakStrategy="balanced"
          style={[styles.heading, theme.type.display, { color: theme.onCharcoal }]}
        >
          {`${first}\n${second}`}
        </Text>
        <Text numberOfLines={3} style={[styles.intro, theme.type.body, { color: theme.onCharcoal }]}>
          {t('ui.mobile.home.intro', 'Khám phá các hiện vật đã xuất bản và chọn cách trải nghiệm phù hợp với bạn.')}
        </Text>
        <View style={styles.actions}>
          {show3d ? (
            <EditorialButton grow variant="champagne" iconLeft="cube-outline"
              label={t('ui.mobile.catalogue.open-3d', 'Tham quan 3D')}
              href={{ pathname: '/room/[slug]', params: { slug: firstRoom.slug } }} />
          ) : null}
          <EditorialButton grow variant={show3d ? 'glass' : 'champagne'} iconRight="arrow-forward"
            label={explore} href="/rooms" />
        </View>
        {hero && exhibit && uri && identity ? (
          <Link href={{ pathname: '/exhibit/[exhibitId]', params: { exhibitId: exhibit.id, slug: hero.roomSlug } }} asChild>
            <Pressable
              testID="home-curator-pick"
              accessibilityRole="link"
              accessibilityLabel={`${openDetail} · ${exhibit.name}`}
              style={{ ...styles.pick, backgroundColor: theme.glassOnDark, borderColor: theme.glassOnDarkBorder }}
            >
              <CuratorThumbnail key={identity} identity={identity} uri={uri}
                alt={alt === exhibit.name.trim() ? '' : alt} />
              <View style={styles.pickCopy}>
                <Text style={[styles.pickEyebrow, theme.type.label, { color: theme.bronze }]}>
                  {t('ui.mobile.home.curator-pick', 'Tuyển chọn của giám tuyển').toUpperCase()}
                </Text>
                <Text numberOfLines={2} style={[styles.pickTitle, theme.type.title, { color: theme.onCharcoal }]}>
                  {exhibit.name}
                </Text>
              </View>
              <VisitorIcon name="chevron-forward" color={theme.onCharcoal} size={20} />
            </Pressable>
          </Link>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { minHeight: 380, borderRadius: 22, overflow: 'hidden', justifyContent: 'flex-end' },
  content: { gap: 12, padding: 22, paddingTop: 96 },
  eyebrow: { fontSize: 11, lineHeight: 16, letterSpacing: 2.2 },
  heading: { fontSize: 34, lineHeight: 40, letterSpacing: -0.8 },
  intro: { fontSize: 15, lineHeight: 23, opacity: 0.92 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 4 },
  pick: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 14,
    marginTop: 6, borderRadius: 16, borderWidth: 1, minHeight: 48,
  },
  thumb: { width: 56, height: 56, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  thumbImage: { width: '100%', height: '100%' },
  pickCopy: { flex: 1, gap: 2 },
  pickEyebrow: { fontSize: 10, lineHeight: 14, letterSpacing: 1.8 },
  pickTitle: { fontSize: 16, lineHeight: 21 },
});
