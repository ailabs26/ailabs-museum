
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import type { SearchItem } from './search-api';

export function SearchResultCard({ item, roomName, onSelect, disabled }: {
  item: SearchItem;
  roomName?: string;
  onSelect: () => void;
  disabled?: boolean;
}) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const [focused, setFocused] = useState(false);
  const open = t('ui.mobile.catalogue.open-detail', 'Xem chi tiết');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={roomName ? `${item.name}, ${roomName}` : item.name} accessibilityHint={open}
      accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onSelect}
      style={({ pressed }) => [styles.card, {
        backgroundColor: theme.paper, borderColor: focused ? theme.focus : theme.border, opacity: pressed ? 0.85 : 1,
      }]}
    >
      <ResultImage key={`${item.id}:${item.image?.url ?? ''}`} item={item}
        alt={[item.image?.localizedAltText, locale === 'en' ? item.image?.altText?.en : item.image?.altText?.vi,
          item.image?.altText?.vi, item.image?.altText?.en].find((text) => text?.trim()) ?? item.name}
        missing={t('ui.mobile.catalogue.image-missing', 'Chưa có ảnh hiện vật')}
      />
      <View style={styles.copy}>
        {roomName ? <Text style={[styles.caption, { color: theme.bronzeText }]}>{roomName}</Text> : null}
        <Text style={[styles.title, { color: theme.ink, fontFamily: theme.headingFont }]}>{item.name}</Text>
        {item.description.trim() ? <Text numberOfLines={2} style={[styles.description, { color: theme.muted }]}>
          {item.description}
        </Text> : null}
        <View style={styles.affordance}>
          <Text style={[styles.caption, { color: theme.action, fontWeight: '700' }]}>{open}</Text>
          <VisitorIcon name="arrow-forward" size={16} color={theme.action} />
        </View>
      </View>
    </Pressable>
  );
}

function ResultImage({ item, alt, missing }: { item: SearchItem; alt: string; missing: string }) {
  const theme = useCatalogueTheme();
  const [failed, setFailed] = useState(false);
  const uri = item.image?.url;
  return (
    <View testID="search-image-frame" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      aria-hidden style={[styles.frame, { backgroundColor: theme.sand }]}>
      {uri && !failed ? (
        <Image testID="search-result-image" source={uri} contentFit="contain" alt={alt} style={styles.image}
          recyclingKey={`${item.id}:${uri}`} onError={() => setFailed(true)} />
      ) : <View style={styles.placeholder}>
        <VisitorIcon name="image-outline" color={theme.bronzeText} />
        <Text style={[styles.caption, { color: theme.muted, textAlign: 'center' }]}>{missing}</Text>
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 48, borderWidth: 2, borderRadius: 16, overflow: 'hidden' },
  frame: { width: '100%', aspectRatio: 4 / 3, justifyContent: 'center', alignItems: 'center' },
  image: { width: '100%', height: '100%' },
  placeholder: { padding: 16, alignItems: 'center', gap: 8 },
  copy: { padding: 16, gap: 8 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  description: { fontSize: 16, lineHeight: 24 },
  caption: { fontSize: 14, lineHeight: 20, flexShrink: 1 },
  affordance: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
