import { Link, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useCatalogueTheme, type CatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { VisitorIcon, type VisitorIconName } from './VisitorIcon';

export type EditorialButtonVariant = 'primary' | 'champagne' | 'glass' | 'outline' | 'ghost';

function variantColors(theme: CatalogueTheme, variant: EditorialButtonVariant) {
  switch (variant) {
    case 'champagne':
      return { bg: theme.champagne, fg: theme.onChampagne, border: theme.champagne, focus: theme.onCharcoal };
    case 'glass':
      return { bg: theme.glassOnDark, fg: theme.onCharcoal, border: theme.glassOnDarkBorder, focus: theme.onCharcoal };
    case 'outline':
      return { bg: 'transparent', fg: theme.action, border: theme.action, focus: theme.focus };
    case 'ghost':
      return { bg: 'transparent', fg: theme.action, border: 'transparent', focus: theme.focus };
    case 'primary':
    default:
      return { bg: theme.action, fg: theme.onAction, border: theme.action, focus: theme.focus };
  }
}

type Target =
  | { href: Href; replace?: boolean; onPress?: never }
  | { href?: never; replace?: never; onPress: () => void };

export type EditorialButtonProps = {
  label: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  variant?: EditorialButtonVariant;
  iconLeft?: VisitorIconName;
  iconRight?: VisitorIconName;
  /** `compact` = pill gọn cho hàng hành động phụ (vẫn giữ vùng chạm 48dp). */
  size?: 'regular' | 'compact';
  disabled?: boolean;
  /** Co giãn chia đều hàng ngang (flex: 1). */
  grow?: boolean;
  style?: ViewStyle;
} & Target;

/**
 * Nút chuẩn của app khách: primary (mực trên giấy, vàng trên nền đêm), champagne (vàng trên ảnh), glass (kính mờ),
 * outline, ghost. Vùng chạm ≥ 48dp, focus ring rõ, nhấn thu nhỏ 0.98 trừ khi bật Giảm chuyển động.
 */
export function EditorialButton({
  label, accessibilityLabel, accessibilityHint, testID, variant = 'primary', iconLeft, iconRight,
  size = 'regular', disabled = false, grow = false, style, href, replace, onPress,
}: EditorialButtonProps) {
  const theme = useCatalogueTheme();
  const reducedMotion = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const colors = variantColors(theme, variant);
  const compact = size === 'compact';

  const button = (
    <Pressable
      testID={testID}
      accessibilityRole={href ? 'link' : 'button'}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      // Link asChild gộp style của con như một object, nên không dùng mảng/hàm style ở đây.
      style={{
        ...styles.base,
        ...(compact ? styles.compact : styles.regular),
        ...(grow ? styles.grow : null),
        backgroundColor: colors.bg,
        borderColor: focused ? colors.focus : colors.border,
        borderWidth: focused ? 2 : variant === 'ghost' ? 0 : 1,
        opacity: disabled ? 0.5 : pressed && reducedMotion ? 0.85 : 1,
        transform: pressed && !reducedMotion ? [{ scale: 0.98 }] : [],
        ...StyleSheet.flatten(style),
      }}
    >
      <View style={styles.inner}>
        {iconLeft ? <VisitorIcon name={iconLeft} color={colors.fg} size={compact ? 16 : 18} /> : null}
        <Text
          numberOfLines={2}
          style={[styles.label, theme.type.label, { color: colors.fg, fontSize: compact ? 14 : 15 }]}
        >
          {label}
        </Text>
        {iconRight ? <VisitorIcon name={iconRight} color={colors.fg} size={compact ? 16 : 18} /> : null}
      </View>
    </Pressable>
  );
  return href ? <Link href={href} replace={replace} asChild>{button}</Link> : button;
}

const styles = StyleSheet.create({
  base: { minHeight: 48, borderRadius: 999, justifyContent: 'center', alignItems: 'center' },
  regular: { paddingHorizontal: 20, paddingVertical: 10 },
  compact: { paddingHorizontal: 14, paddingVertical: 6 },
  // flexBasis 140: chia đều một hàng, tự xuống dòng khi fontScale lớn (hàng cha flexWrap).
  grow: { flexGrow: 1, flexBasis: 140 },
  inner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, flexShrink: 1 },
  label: { lineHeight: 20, letterSpacing: 0.2, textAlign: 'center', flexShrink: 1 },
});
