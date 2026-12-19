import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MediaBadge } from '@/components/ui/MediaBadge';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import type { ExhibitCapabilities } from '@/features/catalogue/exhibitCapabilities';
import type { SearchItem } from './search-api';

/**
 * Thẻ kết quả tìm kiếm dạng ngang gọn: ảnh 76×76 bo góc, tên serif, tên phòng màu đồng, badge
 * Audio/3D (khi biết năng lực hiện vật từ dữ liệu phòng đã tải) và mũi tên mở chi tiết.
 */
export function SearchResultCard({ item, roomName, onSelect, disabled, capabilities }: {
  item: SearchItem;
  roomName?: string;
  onSelect: () => void;
  disabled?: boolean;
  capabilities?: ExhibitCapabilities;
}) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const [focused, setFocused] = useState(false);
  const open = t('ui.mobile.catalogue.open-detail', 'Xem chi tiết');
  const showBadges = Boolean(capabilities?.audio || capabilities?.model);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={roomName ? `${item.name}, ${roomName}` : item.name} accessibilityHint={open}
      accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onPress={onSelect}
      style={({ pressed }) => [styles.card, theme.cardShadow, {
        backgroundColor: theme.paper, borderColor: focused ? theme.focus : theme.hairline,
        borderWidth: focused ? 2 : 1, opacity: pressed ? 0.88 : 1,
      }]}
    >
      <ResultImage key={`${item.id}:${item.image?.url ?? ''}`} item={item}
        alt={[item.image?.localizedAltText, locale === 'en' ? item.image?.altText?.en : item.image?.altText?.vi,
          item.image?.altText?.vi, item.image?.altText?.en].find((text) => text?.trim()) ?? item.name}
        missing={t('ui.mobile.catalogue.image-missing', 'Chưa có ảnh hiện vật')}
      />
      <View style={styles.copy}>
        <Text numberOfLines={2} style={[styles.title, theme.type.heading, { color: theme.ink }]}>{item.name}</Text>
        {roomName ? (
          <Text numberOfLines={1} style={[styles.room, theme.type.label, { color: theme.bronzeText }]}>{roomName}</Text>
        ) : null}
        {showBadges ? (
          <View style={styles.badges}>
            {capabilities?.audio ? <MediaBadge kind="audio" label={t('ui.mobile.badge.audio', 'Thuyết minh')} /> : null}
            {capabilities?.model ? <MediaBadge kind="3d" label={t('ui.mobile.badge.3d', '3D')} /> : null}
          </View>
        ) : null}
      </View>
      <VisitorIcon name="chevron-forward" size={18} color={theme.muted} />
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
        <Image testID="search-result-image" source={uri} contentFit="cover" cachePolicy="disk" transition={200}
          alt={alt} style={styles.image} recyclingKey={`${item.id}:${uri}`} onError={() => setFailed(true)} />
      ) : (
        <View style={styles.placeholder}>
          <VisitorIcon name="image-outline" color={theme.bronzeText} size={22} />
          <Text numberOfLines={2} style={[styles.missing, { color: theme.muted }]}>{missing}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { minHeight: 96, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, paddingRight: 14, borderRadius: 18 },
  frame: { width: 76, height: 76, borderRadius: 14, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  image: { width: '100%', height: '100%' },
  placeholder: { padding: 6, alignItems: 'center', gap: 2 },
  missing: { fontSize: 10, lineHeight: 12, textAlign: 'center' },
  copy: { flex: 1, gap: 4 },
  title: { fontSize: 18, lineHeight: 24 },
  room: { fontSize: 12, lineHeight: 16, letterSpacing: 0.8, textTransform: 'uppercase' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
});
