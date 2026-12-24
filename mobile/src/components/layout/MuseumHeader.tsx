import type { NativeStackHeaderProps } from '@react-navigation/native-stack';
import { StyleSheet, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { VitrineTone } from '@/theme/ThemeProvider';
import { NightStatusBar } from './NightStatusBar';

type HeaderProps = Pick<NativeStackHeaderProps, 'navigation' | 'options'> & { back?: NativeStackHeaderProps['back'] };

/** Header riêng của app khách, thay header mặc định của hệ điều hành ở mọi màn trong stack. */
function HeaderBar({ navigation, options, back }: HeaderProps) {
  const t = useT();
  const theme = useCatalogueTheme();
  const { top, left, right } = useSafeAreaInsets();
  return (
    <View testID="museum-header" style={{
      paddingTop: top, paddingLeft: left, paddingRight: right,
      backgroundColor: theme.background, borderBottomColor: theme.hairline, borderBottomWidth: StyleSheet.hairlineWidth,
    }}>
      <View style={styles.row}>
        {back ? (
          <Pressable testID="museum-header-back" accessibilityRole="button" accessibilityLabel={t('ui.mobile.room.back', 'Quay lại')}
            onPress={navigation.goBack} style={styles.back}>
            <VisitorIcon name="chevron-back" color={theme.ink} size={24} />
          </Pressable>
        ) : <View style={styles.spacer} />}
        <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.4}
          style={[styles.title, theme.type.heading, { color: theme.ink }]}>
          {options.title}
        </Text>
        <View style={styles.right}>
          {options.headerRight?.({ tintColor: theme.ink, canGoBack: Boolean(back) })}
        </View>
      </View>
    </View>
  );
}

/** Header theo nền giấy của trang. */
export const pageHeader = (props: HeaderProps) => <HeaderBar {...props} />;

/** Header nền đêm, liền khối với vùng tủ kính ngay bên dưới. */
export const nightHeader = (props: HeaderProps) => (
  <VitrineTone>
    <NightStatusBar />
    <HeaderBar {...props} />
  </VitrineTone>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 4 },
  back: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  spacer: { width: 12 },
  title: { flex: 1, fontSize: 19, lineHeight: 26, letterSpacing: -0.2 },
  right: { flexDirection: 'row', alignItems: 'center', minWidth: 12 },
});
