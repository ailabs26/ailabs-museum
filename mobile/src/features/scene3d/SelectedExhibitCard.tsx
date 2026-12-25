import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { useTheme } from '@/theme/ThemeProvider';
import type { MuseumDisplay } from './museumTypes';

/** Hiện vật đang chọn. Trong dock của khung 3D thì thu gọn được; ở danh sách 2D luôn mở đủ. */
export function SelectedExhibitCard({ exhibit, dock, children }: {
  exhibit: MuseumDisplay;
  dock?: { open: boolean; onToggle: () => void };
  /** Các nút thao tác: chi tiết, AR, đến gần... */
  children?: ReactNode;
}) {
  const theme = useTheme();
  const catalogue = useCatalogueTheme();
  const t = useT();
  const ink = dock ? catalogue.ink : theme.colors.text;
  const muted = dock ? catalogue.muted : theme.colors.textMuted;
  return (
    <View
      testID="gallery-selected-card"
      style={dock ? styles.selectedInDock : [
        styles.selectedCard,
        catalogue.cardShadow,
        { backgroundColor: catalogue.paper, borderColor: catalogue.hairline },
      ]}
    >
      {dock ? (
        <Pressable
          // iOS gộp phần tử con của nút, nên mã để kiểm thử phải nằm trên chính nút.
          testID={`gallery-selected-${exhibit.id}`}
          accessibilityRole="button"
          accessibilityState={{ expanded: dock.open }}
          accessibilityLabel={dock.open
            ? t('ui.mobile.room.collapse', 'Thu gọn thông tin {name}', { name: exhibit.title })
            : t('ui.mobile.room.expand', 'Xem mô tả và thao tác của {name}', { name: exhibit.title })}
          onPress={dock.onToggle}
          style={styles.dockToggle}
        >
          <Text numberOfLines={1}
            style={[catalogue.type.heading, styles.selectedTitle, styles.dockTitle, { color: ink }]}>
            {exhibit.title}
          </Text>
          <VisitorIcon name={dock.open ? 'chevron-down' : 'chevron-up'} color={muted} size={20} />
        </Pressable>
      ) : (
        <>
          <Text style={[catalogue.type.label, styles.eyebrow, { color: catalogue.bronzeText }]}>
            {t('ui.mobile.room.selected', 'Đang chọn')}
          </Text>
          <Text testID={`gallery-selected-${exhibit.id}`} numberOfLines={1} style={[catalogue.type.heading, styles.selectedTitle, { color: ink }]}>
            {exhibit.title}
          </Text>
        </>
      )}
      {dock && !dock.open ? null : (
        <>
          <Text numberOfLines={2} style={[catalogue.type.body, styles.selectedBody, { color: muted }]}>
            {exhibit.description}
          </Text>
          {children ? <View style={styles.actionRow}>{children}</View> : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  selectedCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, padding: 14, gap: 4 },
  selectedInDock: { gap: 4 },
  dockToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  dockTitle: { flex: 1 },
  eyebrow: { fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  selectedTitle: { fontSize: 18 },
  selectedBody: { fontSize: 13, lineHeight: 19 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
});
