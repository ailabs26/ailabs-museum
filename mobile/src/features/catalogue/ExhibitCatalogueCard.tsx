import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useI18n } from '@/core/i18n/I18nProvider';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { resolveAltText } from './exhibit-detail';
import { useCatalogueTheme } from './catalogueTheme';

function ExhibitMedia({ uri, alt, imageKey, missing }: {
  uri?: string; alt: string; imageKey: string; missing: string;
}) {
  const theme = useCatalogueTheme();
  const [failed, setFailed] = useState(false);
  return (
    <View
      testID="catalogue-image-frame"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.frame, { backgroundColor: theme.sand }]}
    >
      {uri && !failed ? (
        <Image
          testID="catalogue-image"
          style={styles.image}
          source={uri}
          alt={alt}
          contentFit="contain"
          recyclingKey={imageKey}
          onError={() => setFailed(true)}
        />
      ) : (
        <View style={styles.placeholder}>
          <View style={[styles.placeholderMark, { borderColor: theme.bronze }]} />
          <Text style={[styles.caption, { color: theme.muted }]}>{missing}</Text>
        </View>
      )}
    </View>
  );
}

export function ExhibitCatalogueCard({ exhibit, onSelect }: {
  exhibit: PublicRoomExhibitPayload;
  onSelect: (id: string) => void;
}) {
  const theme = useCatalogueTheme();
  const { locale, t } = useI18n();
  const { fontScale } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  const openDetail = t('ui.mobile.catalogue.open-detail', 'Xem chi tiết');
  const uri = exhibit.image?.url.trim();
  const imageKey = `${exhibit.id}:${uri ?? ''}`;

  return (
    <Pressable
      testID={`catalogue-exhibit-${exhibit.id}`}
      accessibilityRole="button"
      accessibilityLabel={exhibit.name}
      accessibilityHint={openDetail}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={() => onSelect(exhibit.id)}
      style={({ pressed }) => [styles.card, {
        backgroundColor: theme.paper,
        borderColor: focused ? theme.focus : theme.border,
        opacity: pressed ? 0.85 : 1,
      }]}
    >
      <ExhibitMedia key={imageKey} imageKey={imageKey} uri={uri}
        alt={resolveAltText(exhibit.image, locale, exhibit.name)}
        missing={t('ui.mobile.catalogue.image-missing', 'Chưa có ảnh hiện vật')}
      />
      <View style={styles.copy}>
        <Text
          numberOfLines={fontScale > 1.3 ? undefined : 2}
          style={[styles.title, { color: theme.ink, fontFamily: theme.headingFont }]}
        >
          {exhibit.name}
        </Text>
        {exhibit.description?.trim() ? (
          <Text numberOfLines={2} style={[styles.description, { color: theme.muted }]}>
            {exhibit.description}
          </Text>
        ) : null}
        <Text style={[styles.caption, { color: theme.action, fontWeight: '700' }]}>{openDetail} ↗</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 48, borderWidth: 2, borderRadius: 16, overflow: 'hidden' },
  frame: { width: '100%', aspectRatio: 4 / 3, justifyContent: 'center', alignItems: 'center' },
  image: { width: '100%', height: '100%' },
  placeholder: { alignItems: 'center', gap: 12, padding: 16 },
  placeholderMark: { width: 28, height: 28, borderWidth: 1, borderRadius: 4, transform: [{ rotate: '45deg' }] },
  copy: { gap: 6, padding: 16 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  description: { fontSize: 16, lineHeight: 23 },
  caption: { fontSize: 14, lineHeight: 20 },
});
