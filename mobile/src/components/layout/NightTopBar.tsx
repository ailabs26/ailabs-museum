import { Link, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { VitrineSurface } from '@/components/ui/VitrineSurface';
import { night } from '@/theme/tokens';
import { NightStatusBar } from './NightStatusBar';

/** Thanh trên cùng nền đêm của các tab: nội dung bên trái, nút biểu tượng bên phải. */
export function NightTopBar({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <VitrineSurface style={{ paddingTop: top }}>
      <NightStatusBar />
      <View style={styles.row}>
        <View style={styles.main}>{children}</View>
        {actions}
      </View>
    </VitrineSurface>
  );
}

export function TopBarLink({ icon, href, label, testID }: { icon: VisitorIconName; href: Href; label: string; testID: string }) {
  return (
    <Link href={href} asChild>
      <Pressable testID={testID} accessibilityRole="link" accessibilityLabel={label} style={styles.icon}>
        <VisitorIcon name={icon} color={night.ink} size={22} />
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingLeft: 16, paddingRight: 4, width: '100%', maxWidth: 600, alignSelf: 'center' },
  main: { flex: 1 },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
