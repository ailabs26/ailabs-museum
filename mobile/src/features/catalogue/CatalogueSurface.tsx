import { Link, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { useCatalogueTheme } from './catalogueTheme';

export function CatalogueSurface({
  children,
  edges = ['top', 'bottom', 'left', 'right'],
}: {
  children: ReactNode;
  edges?: readonly Edge[];
}) {
  const theme = useCatalogueTheme();
  return (
    <SafeAreaView edges={edges} style={[styles.safe, { backgroundColor: theme.background }]}>
      <View style={styles.column}>{children}</View>
    </SafeAreaView>
  );
}

/**
 * Header trang editorial sáng (thay hero đen): eyebrow đồng, tiêu đề Newsreader lớn, mô tả muted và
 * hàng hành động tùy chọn. Dùng cho Phòng và Bộ sưu tập.
 */
export function CataloguePageHeader({ title, description, eyebrow, children, testID }: {
  title: string;
  description?: string | null;
  eyebrow?: string;
  children?: ReactNode;
  testID?: string;
}) {
  const theme = useCatalogueTheme();
  return (
    <View style={styles.pageHeader}>
      {eyebrow ? (
        <Text style={[styles.pageEyebrow, theme.type.label, { color: theme.bronzeText }]}>{eyebrow.toUpperCase()}</Text>
      ) : null}
      <Text testID={testID} accessibilityRole="header" style={[styles.pageTitle, theme.type.display, { color: theme.ink }]}>
        {title}
      </Text>
      {description?.trim() ? (
        <Text numberOfLines={3} style={[styles.body, theme.type.body, { color: theme.muted }]}>{description}</Text>
      ) : null}
      {children ? <View style={styles.pageActions}>{children}</View> : null}
    </View>
  );
}

export function CatalogueHero({ title, description, eyebrow, children, testID }: {
  title: string;
  description?: string | null;
  eyebrow?: string;
  children?: ReactNode;
  testID?: string;
}) {
  const theme = useCatalogueTheme();
  return (
    <View style={[styles.hero, { backgroundColor: theme.charcoal }]}>
      <View
        testID="catalogue-hero-motif"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={styles.motif}
      >
        <View style={[styles.outerRing, { borderColor: theme.bronze }]} />
        <View style={[styles.innerRing, { borderColor: theme.bronze }]} />
      </View>
      {eyebrow ? <Text style={[styles.eyebrow, { color: theme.onCharcoal }]}>{eyebrow}</Text> : null}
      <Text
        testID={testID}
        accessibilityRole="header"
        style={[styles.heading, { color: theme.onCharcoal, fontFamily: theme.headingFont }]}
      >
        {title}
      </Text>
      {description?.trim() ? (
        <Text numberOfLines={3} style={[styles.body, { color: theme.onCharcoal }]}>{description}</Text>
      ) : null}
      {children}
    </View>
  );
}

type CatalogueActionProps = {
  label: string;
  accessibilityLabel?: string;
  testID?: string;
  variant?: 'primary' | 'outline' | 'on-hero';
} & ({ href: Href; replace?: boolean; onPress?: never } | { href?: never; replace?: never; onPress: () => void });

export function CatalogueAction({
  label, accessibilityLabel, testID, variant = 'primary', href, replace, onPress,
}: CatalogueActionProps) {
  const theme = useCatalogueTheme();
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const primary = variant === 'primary';
  const onHero = variant === 'on-hero';
  const foreground = primary ? theme.onAction : onHero ? theme.onCharcoal : theme.action;
  const border = onHero ? theme.onCharcoal : theme.action;
  const focusColor = onHero ? theme.onCharcoal : theme.focus;
  const button = (
    <Pressable
      testID={testID}
      accessibilityRole={href ? 'link' : 'button'}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      // Expo Router's Link slot merges the child style as an object.
      style={{
        ...styles.action,
        backgroundColor: primary ? theme.action : 'transparent',
        borderColor: focused ? focusColor : border,
        borderWidth: focused ? 3 : 1,
        paddingHorizontal: focused ? 10 : 12,
        paddingVertical: focused ? 6 : 8,
        opacity: pressed ? 0.85 : 1,
      }}
    >
      <Text style={[styles.actionText, { color: foreground }]}>{label}</Text>
    </Pressable>
  );
  return href ? <Link href={href} replace={replace} asChild>{button}</Link> : button;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  column: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  pageHeader: { gap: 8, paddingTop: 8 },
  pageEyebrow: { fontSize: 11, lineHeight: 16, letterSpacing: 2.2 },
  pageTitle: { fontSize: 32, lineHeight: 38, letterSpacing: -0.6 },
  pageActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingTop: 4 },
  hero: { position: 'relative', overflow: 'hidden', gap: 12, padding: 20, borderRadius: 16 },
  motif: { position: 'absolute', top: -42, right: -38, width: 164, height: 164, opacity: 0.18 },
  outerRing: { position: 'absolute', width: 164, height: 164, borderRadius: 82, borderWidth: 1 },
  innerRing: { position: 'absolute', inset: 14, borderRadius: 68, borderWidth: 1 },
  eyebrow: { fontSize: 14, fontWeight: '700', letterSpacing: 2, lineHeight: 20 },
  heading: { fontSize: 32, lineHeight: 38, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 24 },
  action: { minHeight: 48, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  actionText: { fontSize: 16, lineHeight: 22, fontWeight: '600', textAlign: 'center' },
});
