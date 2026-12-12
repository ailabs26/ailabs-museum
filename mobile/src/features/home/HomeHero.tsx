import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '@/core/i18n/I18nProvider';
import { CatalogueAction, CatalogueHero } from '@/features/catalogue/CatalogueSurface';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { resolveAltText } from '@/features/catalogue/exhibit-detail';
import { localizeExhibit } from '@/features/catalogue/localizeContent';
import type { PublicRoomSummary } from '@/features/scene3d/publicRoomApi';
import type { HomeExhibit } from './homeContent';

function HomePoster({ uri, alt, identity }: { uri: string; alt: string; identity: string }) {
  const t = useI18n().t;
  const theme = useCatalogueTheme();
  const [failed, setFailed] = useState(false);
  return (
    <View testID="home-hero-frame" style={[styles.frame, { backgroundColor: theme.sand }]}>
      {failed ? (
        <Text style={[styles.caption, { color: theme.muted }]}>
          {t('ui.mobile.catalogue.image-missing', 'Chưa có ảnh hiện vật')}
        </Text>
      ) : (
        <Image
          testID="home-hero-image"
          source={uri}
          alt={alt}
          accessible={Boolean(alt)}
          contentFit="contain"
          recyclingKey={identity}
          cachePolicy="disk"
          onError={() => setFailed(true)}
          style={styles.image}
        />
      )}
    </View>
  );
}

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
  const uri = hero?.exhibit.image?.url.trim();
  const exhibit = hero && localizeExhibit(hero.exhibit, locale);
  const alt = resolveAltText(exhibit?.image, locale).trim();
  const identity = hero && exhibit && uri ? `${hero.roomSlug}:${exhibit.id}:${uri}` : undefined;

  return (
    <CatalogueHero testID="home-heading" title={`${first}\n${second}`} eyebrow={`AURA MUSEUM · ${badge}`}>
      <Text style={[styles.intro, { color: theme.onCharcoal }]}>
        {t('ui.mobile.home.intro', 'Khám phá các hiện vật đã xuất bản và chọn cách trải nghiệm phù hợp với bạn.')}
      </Text>
      {hero && exhibit && uri && identity ? (
        <View style={styles.poster}>
          <HomePoster
            key={identity} identity={identity} uri={uri}
            alt={alt === exhibit.name.trim() ? '' : alt}
          />
          <CatalogueAction
            label={`${exhibit.name} · ${openDetail}`}
            accessibilityLabel={`${openDetail} · ${exhibit.name}`}
            href={{ pathname: '/exhibit/[exhibitId]', params: { exhibitId: exhibit.id, slug: hero.roomSlug } }}
            variant="on-hero"
          />
        </View>
      ) : null}
      <CatalogueAction label={t('ui.mobile.home.explore', 'Khám phá bộ sưu tập')} href="/rooms" variant="on-hero" />
      {canVisit3d && firstRoom ? (
        <View style={styles.secondary}>
          <CatalogueAction label={t('ui.mobile.catalogue.open-3d', 'Tham quan 3D')}
            href={{ pathname: '/room/[slug]', params: { slug: firstRoom.slug } }} variant="on-hero" />
        </View>
      ) : null}
    </CatalogueHero>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: 16, lineHeight: 24 },
  poster: { gap: 8 },
  frame: {
    width: '100%', aspectRatio: 4 / 3, borderRadius: 12, overflow: 'hidden',
    justifyContent: 'center', alignItems: 'center',
  },
  image: { width: '100%', height: '100%' },
  caption: { padding: 12, textAlign: 'center', fontSize: 14, lineHeight: 20 },
  secondary: { alignSelf: 'flex-start', maxWidth: '100%' },
});
