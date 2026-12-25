import { Link, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SectionIndex } from './SectionIndex';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';

/**
 * Tiêu đề mục editorial: eyebrow màu đồng + heading Newsreader + link "Xem tất cả ›" tùy chọn bên phải.
 */
export function SectionHeader({ title, eyebrow, index, actionLabel, actionHref, actionAccessibilityLabel, testID }: {
  title: string;
  eyebrow?: string;
  /** Có số thì eyebrow hiện dạng "01 — nhãn" như web. */
  index?: number;
  actionLabel?: string;
  actionHref?: Href;
  actionAccessibilityLabel?: string;
  testID?: string;
}) {
  const theme = useCatalogueTheme();
  return (
    <View testID={testID} style={styles.row}>
      <View style={styles.copy}>
        {eyebrow && index ? <SectionIndex index={index} label={eyebrow} /> : eyebrow ? (
          <Text style={[styles.eyebrow, theme.type.label, { color: theme.bronzeText }]}>{eyebrow.toUpperCase()}</Text>
        ) : null}
        <Text accessibilityRole="header" style={[styles.title, theme.type.heading, { color: theme.ink }]}>
          {title}
        </Text>
      </View>
      {actionLabel && actionHref ? (
        <Link href={actionHref} asChild>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={actionAccessibilityLabel ?? actionLabel}
            hitSlop={8}
            style={styles.action}
          >
            <Text style={[styles.actionText, theme.type.label, { color: theme.action }]}>{actionLabel} ›</Text>
          </Pressable>
        </Link>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  copy: { flexShrink: 1, flexGrow: 1, gap: 4 },
  eyebrow: { fontSize: 11, lineHeight: 16, letterSpacing: 2.2 },
  title: { fontSize: 25, lineHeight: 31, letterSpacing: -0.4 },
  action: { minHeight: 48, justifyContent: 'center' },
  actionText: { fontSize: 14, lineHeight: 20, letterSpacing: 0.2 },
});
