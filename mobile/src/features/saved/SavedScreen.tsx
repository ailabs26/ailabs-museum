import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useI18n } from '@/core/i18n/I18nProvider';
import { formatNumber } from '@/core/i18n/format';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { CataloguePageHeader } from '@/features/catalogue/CatalogueSurface';
import { NoteList } from '@/features/notes/NoteList';
import { notesStore } from '@/features/notes/notesStore';
import { useOptionalSaved } from './SavedProvider';
import type { ExhibitRef } from './savedStore';

export type SavedTab = 'saved' | 'recent' | 'notes';

/**
 * Hiện vật của tôi (Phase 6): tab "Đã lưu" và "Đã xem gần đây", thẻ gọn mở lại trang hiện vật, nút xóa
 * từng mục, xóa toàn bộ lịch sử, và trạng thái trống dẫn khách đi khám phá các phòng.
 */
export function SavedScreen({ initialTab = 'saved' }: { initialTab?: SavedTab }) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const store = useOptionalSaved();
  const [tab, setTab] = useState<SavedTab>(initialTab);
  const saved = store?.saved ?? [];
  const recent = store?.recent ?? [];
  const { value: notes } = notesStore.useStore();
  const items = tab === 'saved' ? saved : recent;

  const tabs: { value: SavedTab; label: string; count: number }[] = [
    { value: 'saved', label: t('ui.mobile.saved.tab-saved', 'Đã lưu'), count: saved.length },
    { value: 'recent', label: t('ui.mobile.saved.tab-recent', 'Đã xem gần đây'), count: recent.length },
    { value: 'notes', label: t('ui.mobile.saved.tab-notes', 'Ghi chú'), count: notes.length },
  ];

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.top}>
        <Link href="/settings" asChild>
          <Pressable testID="open-settings" accessibilityRole="link" accessibilityLabel={t('ui.mobile.tabs.settings', 'Cài đặt')} style={styles.remove}>
            <VisitorIcon name="settings-outline" color={theme.ink} size={24} />
          </Pressable>
        </Link>
      </View>
      <CataloguePageHeader
        testID="saved-heading"
        title={t('ui.mobile.saved.title', 'Hiện vật của tôi')}
        description={t('ui.mobile.saved.description', 'Hiện vật bạn đã lưu và vừa xem, chỉ lưu trên máy này.')}
      />

      <View accessibilityRole="tablist" style={[styles.segment, { borderColor: theme.border, backgroundColor: theme.paper }]}>
        {tabs.map(({ value, label, count }) => {
          const selected = value === tab;
          return (
            <Pressable
              key={value}
              testID={`saved-tab-${value}`}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={`${label} · ${formatNumber(count, locale)}`}
              onPress={() => setTab(value)}
              style={[styles.segmentOption, selected && { backgroundColor: theme.action }]}
            >
              <Text numberOfLines={2} style={[styles.segmentText, theme.type.bold, { color: selected ? theme.onAction : theme.ink }]}>
                {label} · {formatNumber(count, locale)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'recent' && recent.length > 0 ? (
        <View style={styles.toolbar}>
          <EditorialButton testID="saved-clear-recent" variant="ghost" size="compact" iconLeft="trash-outline"
            label={t('ui.mobile.saved.clear-recent', 'Xóa lịch sử xem')} onPress={() => store?.clearRecent()} />
        </View>
      ) : null}

      {tab === 'notes' ? (notes.length ? <NoteList notes={notes} /> : (
        <View testID="saved-empty-notes" style={[styles.empty, { backgroundColor: theme.paper, borderColor: theme.hairline }]}>
          <VisitorIcon name="create-outline" color={theme.bronzeText} size={26} />
          <Text style={[styles.emptyTitle, theme.type.heading, { color: theme.ink }]}>{t('ui.notes.empty', 'Chưa có ghi chú.')}</Text>
          <Text style={[styles.emptyBody, { color: theme.muted }]}>
            {t('ui.mobile.notes.empty-hint', 'Viết cảm nghĩ ngay dưới câu chuyện của mỗi hiện vật.')}
          </Text>
        </View>
      )) : items.length === 0 ? (
        <View testID={`saved-empty-${tab}`} style={[styles.empty, { backgroundColor: theme.paper, borderColor: theme.hairline }]}>
          <View style={[styles.emptyIcon, { backgroundColor: theme.bronzeSoft }]}>
            <VisitorIcon name={tab === 'saved' ? 'heart-outline' : 'time-outline'} color={theme.bronzeText} size={26} />
          </View>
          <Text style={[styles.emptyTitle, theme.type.heading, { color: theme.ink }]}>
            {tab === 'saved'
              ? t('ui.mobile.saved.empty-saved', 'Chưa lưu hiện vật nào')
              : t('ui.mobile.saved.empty-recent', 'Chưa xem hiện vật nào')}
          </Text>
          <Text style={[styles.emptyBody, { color: theme.muted }]}>
            {tab === 'saved'
              ? t('ui.mobile.saved.empty-saved-hint', 'Chạm biểu tượng trái tim trên hiện vật để lưu lại và xem sau.')
              : t('ui.mobile.saved.empty-recent-hint', 'Hiện vật bạn mở sẽ xuất hiện ở đây để quay lại nhanh.')}
          </Text>
          <EditorialButton testID="saved-explore" variant="primary" iconRight="arrow-forward"
            label={t('ui.mobile.saved.explore', 'Khám phá các phòng')} href="/tour" />
        </View>
      ) : (
        <View style={styles.list}>
          {items.map((item) => (
            <SavedRow
              key={item.exhibitId}
              item={item}
              removeLabel={tab === 'saved'
                ? t('ui.mobile.saved.remove', 'Bỏ lưu {name}', { name: item.name })
                : t('ui.mobile.saved.remove-recent', 'Xóa {name} khỏi lịch sử', { name: item.name })}
              onRemove={() => (tab === 'saved' ? store?.removeSaved(item.exhibitId) : store?.removeRecent(item.exhibitId))}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function SavedRow({ item, removeLabel, onRemove }: { item: ExhibitRef; removeLabel: string; onRemove: () => void }) {
  const theme = useCatalogueTheme();
  return (
    <View testID={`saved-item-${item.exhibitId}`}
      style={[styles.row, theme.cardShadow, { backgroundColor: theme.paper, borderColor: theme.hairline }]}>
      <Link href={{ pathname: '/exhibit/[exhibitId]', params: { exhibitId: item.exhibitId, slug: item.roomSlug } }} asChild>
        <Pressable accessibilityRole="link" accessibilityLabel={item.name} style={styles.rowBody}>
          {item.imageUrl ? (
            <Image source={{ uri: item.imageUrl }} contentFit="cover" cachePolicy="disk" accessible={false}
              style={[styles.thumb, { backgroundColor: theme.sand }]} />
          ) : (
            <View style={[styles.thumb, styles.thumbIcon, { backgroundColor: theme.sand }]}>
              <VisitorIcon name="image-outline" color={theme.muted} size={22} />
            </View>
          )}
          <Text numberOfLines={2} style={[styles.rowTitle, theme.type.title, { color: theme.ink }]}>{item.name}</Text>
          <VisitorIcon name="chevron-forward" color={theme.muted} size={18} />
        </Pressable>
      </Link>
      <Pressable accessibilityRole="button" accessibilityLabel={removeLabel} onPress={onRemove} style={styles.remove}>
        <VisitorIcon name="close" color={theme.muted} size={20} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-end', marginBottom: -18 },
  page: { gap: 18, padding: 16, paddingBottom: 40 },
  segment: { flexDirection: 'row', borderWidth: 1, borderRadius: 28, padding: 3, gap: 2 },
  segmentOption: { flex: 1, minHeight: 48, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  segmentText: { fontSize: 13, lineHeight: 17, textAlign: 'center' },
  toolbar: { alignItems: 'flex-end' },
  empty: { alignItems: 'center', gap: 12, padding: 24, borderRadius: 4, borderWidth: 1 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 20, lineHeight: 26, textAlign: 'center' },
  emptyBody: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  list: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 4, paddingRight: 4 },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, minHeight: 84 },
  thumb: { width: 64, height: 64, borderRadius: 2 },
  thumbIcon: { alignItems: 'center', justifyContent: 'center' },
  rowTitle: { flex: 1, fontSize: 17, lineHeight: 23 },
  remove: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
