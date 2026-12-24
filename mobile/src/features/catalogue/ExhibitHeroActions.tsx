import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useOptionalToast } from '@/components/feedback/ToastProvider';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { triggerSelectionFeedback } from '@/core/haptics/haptics';
import { useT } from '@/core/i18n/I18nProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useCatalogueTheme } from './catalogueTheme';
import { shareExhibit } from './shareExhibit';

/**
 * Hai nút kính mờ nổi trên ảnh hero của chi tiết hiện vật: Chia sẻ (bảng chia sẻ hệ thống, web thì chép
 * liên kết) và Lưu yêu thích (chỉ hiện khi có `onToggleSave`, rung nhẹ khi bấm). Mỗi nút 48×48dp.
 */
export function ExhibitHeroActions({ exhibitId, name, saved = false, onToggleSave, comparing = false, onToggleCompare }: {
  exhibitId: string;
  name: string;
  saved?: boolean;
  onToggleSave?: () => void;
  comparing?: boolean;
  onToggleCompare?: () => void;
}) {
  const t = useT();
  const toast = useOptionalToast();
  const reducedMotion = useReducedMotion();
  const [sharing, setSharing] = useState(false);

  const share = async () => {
    if (sharing) return;
    setSharing(true);
    const outcome = await shareExhibit({
      exhibitId,
      name,
      message: t('ui.mobile.detail.share-message', 'Khám phá {name} tại Aura Museum', { name }),
    });
    setSharing(false);
    if (outcome === 'copied') toast?.show(t('ui.mobile.detail.share-copied', 'Đã chép liên kết hiện vật.'), 'success');
    if (outcome === 'failed') toast?.show(t('ui.mobile.detail.share-failed', 'Không chia sẻ được. Vui lòng thử lại.'), 'error');
  };

  return (
    <View style={styles.row}>
      <GlassButton
        testID="exhibit-share"
        icon="share-outline"
        label={t('ui.mobile.detail.share', 'Chia sẻ {name}', { name })}
        disabled={sharing}
        onPress={() => void share()}
      />
      {onToggleCompare ? (
        <GlassButton testID="exhibit-compare" icon="git-compare-outline" selected={comparing} onPress={onToggleCompare}
          label={comparing
            ? t('ui.compare.remove-aria', 'Bỏ so sánh {name}', { name })
            : t('ui.collection.compare-aria', 'So sánh {name}', { name })} />
      ) : null}
      {onToggleSave ? (
        <GlassButton
          testID="exhibit-save"
          icon={saved ? 'heart' : 'heart-outline'}
          label={saved
            ? t('ui.mobile.saved.remove', 'Bỏ lưu {name}', { name })
            : t('ui.mobile.saved.add', 'Lưu {name}', { name })}
          selected={saved}
          onPress={() => {
            triggerSelectionFeedback({ reducedMotion });
            onToggleSave();
          }}
        />
      ) : null}
    </View>
  );
}

function GlassButton({ testID, icon, label, selected, disabled, onPress }: {
  testID: string;
  icon: VisitorIconName;
  label: string;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useCatalogueTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={styles.target}
    >
      <View style={[styles.circle, { backgroundColor: theme.scrimPill, borderColor: theme.glassOnDarkBorder }]}>
        <VisitorIcon name={icon} color={selected ? theme.champagne : theme.onCharcoal} size={20} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  target: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
