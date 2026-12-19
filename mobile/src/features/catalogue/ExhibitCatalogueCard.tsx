import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { MediaBadge } from '@/components/ui/MediaBadge';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useI18n, type Translator } from '@/core/i18n/I18nProvider';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { resolveAltText } from './exhibit-detail';
import { getExhibitCapabilities, type ExhibitCapabilities } from './exhibitCapabilities';
import { useCatalogueTheme } from './catalogueTheme';

export type ExhibitCardVariant = 'list' | 'grid' | 'carousel';

const ratios: Record<ExhibitCardVariant, number> = { list: 4 / 3, grid: 1, carousel: 4 / 5 };

function ExhibitMedia({ uri, alt, imageKey, missing, ratio, children }: {
  uri?: string; alt: string; imageKey: string; missing: string; ratio: number; children?: ReactNode;
}) {
  const theme = useCatalogueTheme();
  const [failed, setFailed] = useState(false);
  return (
    <View
      testID="catalogue-image-frame"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.frame, { aspectRatio: ratio, backgroundColor: theme.sand }]}
    >
      {uri && !failed ? (
        <Image
          testID="catalogue-image"
          style={styles.image}
          source={uri}
          alt={alt}
          contentFit="cover"
          cachePolicy="disk"
          transition={200}
          recyclingKey={imageKey}
          onError={() => setFailed(true)}
        />
      ) : (
        <View style={styles.placeholder}>
          <View style={[styles.placeholderMark, { borderColor: theme.bronze }]} />
          <Text style={[styles.caption, theme.type.medium, { color: theme.muted }]}>{missing}</Text>
        </View>
      )}
      {children}
    </View>
  );
}

/** Nhãn năng lực theo thứ tự hiển thị trên badge (3D, Thuyết minh, Điểm khám phá). */
export function capabilityLabels(capabilities: ExhibitCapabilities, t: Translator) {
  const labels: { kind: '3d' | 'audio' | 'hotspots'; label: string }[] = [];
  if (capabilities.model) labels.push({ kind: '3d', label: t('ui.mobile.badge.3d', '3D') });
  if (capabilities.audio) labels.push({ kind: 'audio', label: t('ui.mobile.badge.audio', 'Thuyết minh') });
  if (capabilities.hotspots) labels.push({ kind: 'hotspots', label: t('ui.mobile.badge.hotspots', 'Điểm khám phá') });
  return labels;
}

/**
 * Card hiện vật Luxury Editorial: ảnh `cover` bo góc, badge năng lực góc trên trái, nút lưu (tim)
 * tùy chọn góc trên phải, viền hairline + shadow mềm. Chạm toàn card để mở chi tiết.
 */
export function ExhibitCatalogueCard({ exhibit, onSelect, variant = 'list', saved, onToggleSave, style }: {
  exhibit: PublicRoomExhibitPayload;
  onSelect: (id: string) => void;
  variant?: ExhibitCardVariant;
  /** Trạng thái đã lưu; chỉ hiện nút tim khi có `onToggleSave`. */
  saved?: boolean;
  onToggleSave?: () => void;
  style?: ViewStyle;
}) {
  const theme = useCatalogueTheme();
  const { locale, t } = useI18n();
  const { fontScale } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  const openDetail = t('ui.mobile.catalogue.open-detail', 'Xem chi tiết');
  const uri = exhibit.image?.url.trim();
  const imageKey = `${exhibit.id}:${uri ?? ''}`;
  const badges = capabilityLabels(getExhibitCapabilities(exhibit), t);
  const grid = variant === 'grid';
  const saveLabel = saved
    ? t('ui.mobile.saved.remove', 'Bỏ lưu {name}', { name: exhibit.name })
    : t('ui.mobile.saved.add', 'Lưu {name}', { name: exhibit.name });

  return (
    <View style={[styles.shell, theme.cardShadow, { backgroundColor: theme.paper, borderColor: focused ? theme.focus : theme.hairline }, style]}>
      <Pressable
        testID={`catalogue-exhibit-${exhibit.id}`}
        accessibilityRole="button"
        accessibilityLabel={exhibit.name}
        accessibilityHint={openDetail}
        accessibilityValue={badges.length ? { text: badges.map((badge) => badge.label).join(', ') } : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPress={() => onSelect(exhibit.id)}
        style={({ pressed }) => [styles.card, { opacity: pressed ? 0.88 : 1 }]}
      >
        <ExhibitMedia key={imageKey} imageKey={imageKey} uri={uri} ratio={ratios[variant]}
          alt={resolveAltText(exhibit.image, locale, exhibit.name)}
          missing={t('ui.mobile.catalogue.image-missing', 'Chưa có ảnh hiện vật')}
        >
          {badges.length ? (
            <View style={styles.badges}>
              {badges.map((badge) => <MediaBadge key={badge.kind} kind={badge.kind} label={badge.label} tone="overlay" />)}
            </View>
          ) : null}
        </ExhibitMedia>
        <View style={[styles.copy, grid && styles.copyGrid]}>
          <Text
            numberOfLines={fontScale > 1.3 ? undefined : 2}
            style={[grid ? styles.titleGrid : styles.title, theme.type.title, { color: theme.ink }]}
          >
            {exhibit.name}
          </Text>
          {!grid && exhibit.description?.trim() ? (
            <Text numberOfLines={2} style={[styles.description, theme.type.body, { color: theme.muted }]}>
              {exhibit.description}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {onToggleSave ? (
        <Pressable
          testID={`save-exhibit-${exhibit.id}`}
          accessibilityRole="button"
          accessibilityLabel={saveLabel}
          accessibilityState={{ selected: Boolean(saved) }}
          onPress={onToggleSave}
          style={styles.save}
        >
          <View style={[styles.saveCircle, { backgroundColor: theme.glass, borderColor: theme.hairline }]}>
            <VisitorIcon name={saved ? 'heart' : 'heart-outline'} color={saved ? theme.bronze : theme.ink} size={18} />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { borderWidth: 1, borderRadius: 16 },
  card: { minHeight: 48, borderRadius: 15, overflow: 'hidden' },
  frame: { width: '100%', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  placeholder: { alignItems: 'center', gap: 12, padding: 16 },
  placeholderMark: { width: 28, height: 28, borderWidth: 1, borderRadius: 4, transform: [{ rotate: '45deg' }] },
  badges: { position: 'absolute', top: 10, left: 10, right: 56, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  copy: { gap: 6, padding: 16 },
  copyGrid: { padding: 12 },
  title: { fontSize: 19, lineHeight: 25, letterSpacing: -0.2 },
  titleGrid: { fontSize: 16, lineHeight: 21, letterSpacing: -0.1 },
  description: { fontSize: 15, lineHeight: 22 },
  caption: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
  save: { position: 'absolute', top: 4, right: 4, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  saveCircle: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
