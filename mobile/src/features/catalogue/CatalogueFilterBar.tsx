import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { CATALOGUE_FILTERS, type CatalogueFilter, type CatalogueLayout } from './catalogueFilters';
import { useCatalogueTheme } from './catalogueTheme';

/**
 * Thanh công cụ của bộ sưu tập phòng: tìm nhanh trong phòng, chip lọc theo năng lực
 * (Tất cả / Có thuyết minh / Có 3D·AR / Điểm khám phá) và chuyển lưới ↔ danh sách. Mọi vùng chạm ≥ 48dp.
 */
export function CatalogueFilterBar({ filter, onFilterChange, layout, onLayoutChange, query, onQueryChange, showSaved = false }: {
  filter: CatalogueFilter;
  onFilterChange: (filter: CatalogueFilter) => void;
  layout: CatalogueLayout;
  onLayoutChange: (layout: CatalogueLayout) => void;
  query: string;
  onQueryChange: (query: string) => void;
  /** Hiện chip "Đã lưu" (chỉ khi app có kho lưu). */
  showSaved?: boolean;
}) {
  const t = useT();
  const theme = useCatalogueTheme();
  const labels: Record<CatalogueFilter, string> = {
    all: t('ui.mobile.catalogue.filter-all', 'Tất cả'),
    audio: t('ui.mobile.catalogue.filter-audio', 'Có thuyết minh'),
    model: t('ui.mobile.catalogue.filter-3d', 'Có 3D/AR'),
    hotspots: t('ui.mobile.catalogue.filter-hotspots', 'Điểm khám phá'),
    saved: t('ui.mobile.saved.tab-saved', 'Đã lưu'),
  };
  const searchLabel = t('ui.mobile.catalogue.search-placeholder', 'Tìm trong phòng này');
  const layouts: { value: CatalogueLayout; icon: VisitorIconName; label: string }[] = [
    { value: 'grid', icon: 'grid-outline', label: t('ui.mobile.catalogue.layout-grid', 'Dạng lưới') },
    { value: 'list', icon: 'list-outline', label: t('ui.mobile.catalogue.layout-list', 'Dạng danh sách') },
  ];

  return (
    <View style={styles.bar}>
      <View style={styles.row}>
        <View style={[styles.search, { backgroundColor: theme.paper, borderColor: theme.controlBorder }]}>
          <VisitorIcon name="search-outline" color={theme.muted} size={18} />
          <TextInput
            testID="catalogue-search"
            value={query}
            onChangeText={onQueryChange}
            placeholder={searchLabel}
            placeholderTextColor={theme.muted}
            accessibilityLabel={searchLabel}
            returnKeyType="search"
            autoCorrect={false}
            style={[styles.input, theme.type.body, { color: theme.ink }]}
          />
          {query ? (
            <Pressable
              testID="catalogue-search-clear"
              accessibilityRole="button"
              accessibilityLabel={t('ui.mobile.catalogue.search-clear', 'Xóa từ khóa')}
              onPress={() => onQueryChange('')}
              style={styles.iconTarget}
            >
              <VisitorIcon name="close-circle" color={theme.muted} size={18} />
            </Pressable>
          ) : null}
        </View>
        <View style={[styles.segment, { borderColor: theme.border, backgroundColor: theme.paper }]}>
          {layouts.map((option) => {
            const selected = option.value === layout;
            return (
              <Pressable
                key={option.value}
                testID={`catalogue-layout-${option.value}`}
                accessibilityRole="button"
                accessibilityLabel={option.label}
                accessibilityState={{ selected }}
                onPress={() => onLayoutChange(option.value)}
                style={[styles.iconTarget, selected && { backgroundColor: theme.sand }]}
              >
                <VisitorIcon name={option.icon} color={selected ? theme.ink : theme.muted} size={18} />
              </Pressable>
            );
          })}
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityLabel={t('ui.mobile.catalogue.filters', 'Bộ lọc hiện vật')}
        contentContainerStyle={styles.chips}
      >
        {CATALOGUE_FILTERS.filter((value) => showSaved || value !== 'saved').map((value) => {
          const selected = value === filter;
          return (
            <Pressable
              key={value}
              testID={`catalogue-filter-${value}`}
              accessibilityRole="button"
              accessibilityLabel={labels[value]}
              accessibilityState={{ selected }}
              onPress={() => onFilterChange(value)}
              style={styles.chipTarget}
            >
              <View style={[styles.chip, selected
                ? { backgroundColor: theme.action, borderColor: theme.action }
                : { backgroundColor: 'transparent', borderColor: theme.controlBorder }]}
              >
                {selected ? <VisitorIcon name="checkmark" color={theme.onAction} size={14} /> : null}
                <Text style={[styles.chipLabel, theme.type.label, { color: selected ? theme.onAction : theme.ink }]}>
                  {labels[value]}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  search: {
    flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8,
    borderWidth: 1, borderRadius: 999, paddingLeft: 14,
  },
  input: { flex: 1, minHeight: 46, fontSize: 15, paddingVertical: 0 },
  iconTarget: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  segment: { flexDirection: 'row', borderWidth: 1, borderRadius: 999, overflow: 'hidden' },
  chips: { gap: 4, paddingRight: 8 },
  chipTarget: { minHeight: 48, justifyContent: 'center' },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999,
    paddingHorizontal: 14, paddingVertical: 8,
  },
  chipLabel: { fontSize: 13, lineHeight: 18 },
});
