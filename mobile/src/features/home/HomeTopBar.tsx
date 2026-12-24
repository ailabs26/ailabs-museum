import { Link, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { formatNumber } from '@/core/i18n/format';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

function TopBarIcon({ icon, href, label, badge, testID }: {
  icon: VisitorIconName; href: Href; label: string; badge?: string; testID: string;
}) {
  const theme = useCatalogueTheme();
  return (
    <Link href={href} asChild>
      <Pressable testID={testID} accessibilityRole="link" accessibilityLabel={label} style={styles.iconButton}>
        <View style={[styles.iconCircle, { backgroundColor: theme.glass, borderColor: theme.hairline }]}>
          <VisitorIcon name={icon} color={theme.ink} size={20} />
        </View>
        {badge ? (
          <View style={[styles.badge, { backgroundColor: theme.bronze }]}>
            <Text style={[styles.badgeText, theme.type.bold, { color: theme.onChampagne }]}>{badge}</Text>
          </View>
        ) : null}
      </Pressable>
    </Link>
  );
}

/**
 * Header gọn của Trang chủ: wordmark AURA MUSEUM + nút tròn kính mờ Quét QR và Đã lưu (có badge số).
 * Nút chỉ hiện khi màn hình truyền đích đến tương ứng.
 */
export function HomeTopBar({ scanHref, savedHref, savedCount = 0, children }: {
  scanHref?: Href;
  savedHref?: Href;
  savedCount?: number;
  /** Nút phụ đặt trước nút quét. */
  children?: ReactNode;
}) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const savedLabel = savedCount > 0
    ? t('ui.mobile.home.saved-count', 'Hiện vật đã lưu: {count}', { count: formatNumber(savedCount, locale) })
    : t('ui.mobile.home.saved', 'Hiện vật đã lưu');
  return (
    <View testID="home-top-bar" style={styles.row}>
      <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}
        style={[styles.wordmark, theme.type.heading, { color: theme.ink }]}>
        AURA MUSEUM
      </Text>
      <View style={styles.actions}>
        {children}
        <TopBarIcon testID="home-search" icon="search-outline" href="/search" label={t('ui.mobile.tabs.search', 'Tìm kiếm')} />
        {scanHref ? (
          <TopBarIcon testID="home-scan" icon="qr-code-outline" href={scanHref}
            label={t('ui.mobile.home.scan', 'Quét mã QR hiện vật')} />
        ) : null}
        {savedHref ? (
          <TopBarIcon testID="home-saved" icon="heart-outline" href={savedHref} label={savedLabel}
            badge={savedCount > 0 ? (savedCount > 99 ? '99+' : formatNumber(savedCount, locale)) : undefined} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48 },
  wordmark: { fontSize: 16, lineHeight: 24, letterSpacing: 1.4, flex: 1 },
  actions: { flexDirection: 'row' },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  iconCircle: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute', top: 2, right: 0, minWidth: 18, height: 18, borderRadius: 9,
    paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center',
  },
  badgeText: { fontSize: 10, lineHeight: 12 },
});
