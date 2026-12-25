import { StyleSheet, Text, View } from 'react-native';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { GalleryPill } from './GalleryPill';
import type { RoomModelState } from './roomModelManager';

/** Dưới thanh trên của phòng 3D: tiến độ tải mô hình, rồi báo mô hình còn thiếu kèm cách xử lý. */
export function RoomModelNotice({ states, onRetry, onShowList }: {
  states: ReadonlyMap<string, RoomModelState>;
  onRetry: () => void;
  onShowList: () => void;
}) {
  const theme = useCatalogueTheme();
  const t = useT();
  const all = [...states.values()];
  const total = all.length;
  const loading = all.filter((state) => state.status === 'loading').length;
  const failed = all.filter((state) => state.status === 'error').length;
  const surface = { backgroundColor: theme.glass, borderColor: theme.hairline };

  if (loading > 0) {
    const text = t('ui.mobile.room.models-loading', 'Đang tải mô hình {done}/{total}', { done: total - loading, total });
    return (
      <View
        testID="gallery-models-progress"
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={text}
        accessibilityValue={{ min: 0, max: total, now: total - loading }}
        style={[styles.progress, surface]}
      >
        <Text style={[theme.type.label, styles.text, { color: theme.ink }]}>{text}</Text>
      </View>
    );
  }
  if (failed === 0) return null;

  return (
    <View testID="gallery-glb-error-banner" style={[styles.banner, surface]}>
      <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[theme.type.body, styles.text, { color: theme.ink }]}>
        {failed === total
          ? t('ui.mobile.room.glb-failed', 'Không tải được mô hình 3D. Đang hiển thị hình khối mẫu hoặc bạn có thể xem danh sách 2D.')
          : t('ui.mobile.room.models-failed', 'Chưa tải được {failed}/{total} mô hình.', { failed, total })}
      </Text>
      <View style={styles.actions}>
        <GalleryPill testID="gallery-glb-retry" primary label={t('ui.common.retry', 'Thử lại')} onPress={onRetry} />
        {failed === total ? (
          <GalleryPill testID="gallery-glb-fallback" label={t('ui.mobile.room.glb-failed-action', 'Xem 2D')} onPress={onShowList} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  progress: {
    alignSelf: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6,
  },
  banner: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: 12, gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  text: { fontSize: 13 },
});
