import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { formatNumber } from '@/core/i18n/format';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { PublicRoomSummary } from '@/features/scene3d/publicRoomApi';
import { useCatalogueTheme } from './catalogueTheme';

const fallbackArtwork = require('../../../assets/aura-gallery-hero.webp');

/**
 * Thẻ phòng editorial: banner 16:9 (ảnh bìa hoặc artwork mặc định + scrim), pill số hiện vật, tiêu đề
 * Newsreader, mô tả 2 dòng. Chạm vùng banner/nội dung mở bộ sưu tập; chân thẻ hairline có liên kết
 * "Khám phá bộ sưu tập ›" (đích chính cho trình đọc màn hình) và pill nhỏ "Vào 3D".
 */
export function RoomCard({ room, renderOfflineControl, show3d = true }: {
  room: PublicRoomSummary;
  renderOfflineControl?: (style: ViewStyle) => ReactNode;
  show3d?: boolean;
}) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const reducedMotion = useReducedMotion();
  const [coverFailed, setCoverFailed] = useState(false);
  const [surfacePressed, setSurfacePressed] = useState(false);
  const explore = t('ui.mobile.rooms.explore-collection', 'Khám phá bộ sưu tập');
  const open3d = t('ui.mobile.catalogue.open-3d', 'Tham quan 3D');
  const enter3d = t('ui.mobile.rooms.enter-3d', 'Vào 3D');
  const params = { slug: room.slug };
  const catalogueHref = { pathname: '/catalogue/[slug]', params } as const;
  const cover = room.coverImageUrl && !coverFailed ? room.coverImageUrl : undefined;
  const count = room.exhibitCount;
  const countLabel = count === undefined
    ? undefined
    : t('ui.mobile.rooms.exhibit-count', '{count} hiện vật', { count: formatNumber(count, locale) });

  return (
    <View
      testID={`room-card-${room.id}`}
      style={[styles.shell, theme.cardShadow, { backgroundColor: theme.paper, borderColor: theme.hairline }]}
    >
      <View style={styles.clip}>
        {/* Vùng chạm lớn cho người dùng cảm ứng; trình đọc màn hình dùng liên kết rõ nghĩa ở chân thẻ. */}
        <Link href={catalogueHref} asChild>
          <Pressable
            testID={`room-surface-${room.id}`}
            accessible={false}
            onPressIn={() => setSurfacePressed(true)}
            onPressOut={() => setSurfacePressed(false)}
            style={{ opacity: surfacePressed ? (reducedMotion ? 0.85 : 0.92) : 1 }}
          >
            <View
              testID="room-banner"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[styles.banner, { backgroundColor: theme.charcoal }]}
            >
              <Image
                testID={cover ? 'room-cover' : 'room-artwork'}
                source={cover ?? fallbackArtwork}
                style={styles.bannerImage}
                contentFit="cover"
                cachePolicy="disk"
                transition={200}
                recyclingKey={room.id}
                onError={() => setCoverFailed(true)}
              />
              <LinearGradient
                colors={['rgba(11,18,16,0)', 'rgba(11,18,16,0.62)']}
                locations={[0.35, 1]}
                style={StyleSheet.absoluteFill}
              />
              {countLabel ? (
                <View
                  testID="room-count"
                  style={[styles.pill, { backgroundColor: 'rgba(11, 18, 16, 0.72)', borderColor: theme.glassOnDarkBorder }]}
                >
                  <VisitorIcon name="albums-outline" color={theme.onCharcoal} size={13} />
                  <Text style={[styles.pillLabel, theme.type.label, { color: theme.onCharcoal }]}>
                    {countLabel}
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={styles.copy}>
              <Text accessibilityRole="header" style={[styles.title, theme.type.heading, { color: theme.ink }]}>
                {room.name}
              </Text>
              {room.description?.trim() ? (
                <Text numberOfLines={2} style={[styles.description, theme.type.body, { color: theme.muted }]}>
                  {room.description}
                </Text>
              ) : null}
            </View>
          </Pressable>
        </Link>
        <View style={[styles.footer, { borderTopColor: theme.hairline }]}>
          <Link href={catalogueHref} asChild>
            <Pressable
              testID={`open-catalogue-${room.slug}`}
              accessibilityRole="link"
              accessibilityLabel={[explore, room.name, countLabel].filter(Boolean).join(' · ')}
              hitSlop={4}
              style={styles.exploreLink}
            >
              <Text style={[styles.exploreLabel, theme.type.bold, { color: theme.action }]}>{`${explore} ›`}</Text>
            </Pressable>
          </Link>
          {show3d ? (
            <Link href={{ pathname: '/room/[slug]', params }} asChild>
              <Pressable
                testID={`open-3d-${room.slug}`}
                accessibilityRole="link"
                accessibilityLabel={`${open3d} · ${room.name}`}
                style={styles.enter3dTarget}
              >
                <View style={[styles.enter3d, { borderColor: theme.border, backgroundColor: theme.bronzeSoft }]}>
                  <VisitorIcon name="cube-outline" color={theme.bronzeText} size={15} />
                  <Text style={[styles.enter3dLabel, theme.type.bold, { color: theme.bronzeText }]}>{enter3d}</Text>
                </View>
              </Pressable>
            </Link>
          ) : null}
        </View>
        {renderOfflineControl?.({ ...styles.offline, borderColor: theme.hairline })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { borderWidth: 1, borderRadius: 20 },
  clip: { borderRadius: 19, overflow: 'hidden' },
  banner: { width: '100%', aspectRatio: 16 / 9, overflow: 'hidden' },
  bannerImage: { width: '100%', height: '100%' },
  pill: {
    position: 'absolute', left: 12, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1,
  },
  pillLabel: { fontSize: 12, lineHeight: 16 },
  copy: { gap: 6, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12 },
  title: { fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
  description: { fontSize: 15, lineHeight: 22 },
  footer: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
    gap: 8, borderTopWidth: 1, paddingHorizontal: 8,
  },
  exploreLink: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 8, flexShrink: 1 },
  exploreLabel: { fontSize: 15, lineHeight: 20 },
  enter3dTarget: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center' },
  enter3d: {
    flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999,
    paddingHorizontal: 12, paddingVertical: 6,
  },
  enter3dLabel: { fontSize: 13, lineHeight: 18 },
  offline: { borderTopWidth: 1, paddingTop: 8, paddingHorizontal: 16, paddingBottom: 12 },
});
