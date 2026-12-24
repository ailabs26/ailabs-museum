import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { VisitorIcon, type VisitorIconName } from '@/components/ui/VisitorIcon';
import { VitrineSurface } from '@/components/ui/VitrineSurface';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import type { GuidedTourRoomSource } from './buildGuidedTourSteps';
import { useGuidedTourMessages } from './guidedTourMessages';
import { useOptionalGuidedTour, type GuidedTourContextValue } from './GuidedTourProvider';

type Props = { room: GuidedTourRoomSource; exhibitId: string; nameOf: (exhibitId: string) => string; onNavigate: (exhibitId: string) => void };

/** Thanh tham quan 2D ở cuối trang hiện vật; chỉ hiện khi khách đang tham quan đúng phòng này. */
export function ExhibitTourBar(props: Props) {
  const tour = useOptionalGuidedTour();
  const reconcileRoom = tour?.reconcileRoom;
  const active = Boolean(tour && tour.status !== 'idle' && tour.roomId === props.room.id);
  // Phòng vừa đổi hiện vật: giữ hành trình, bỏ các bước không còn.
  useEffect(() => {
    if (active) reconcileRoom?.(props.room);
  }, [active, reconcileRoom, props.room]);
  return tour && active && tour.currentStep ? (
    <VitrineSurface testID="tour-2d-bar"><BarContent tour={tour} {...props} /></VitrineSurface>
  ) : null;
}

function BarContent({ tour, room, exhibitId, nameOf, onNavigate }: Props & { tour: GuidedTourContextValue }) {
  const t = useT();
  const messages = useGuidedTourMessages();
  const theme = useCatalogueTheme();
  const { currentIndex: index, steps } = tour;
  const current = tour.currentStep!.exhibitId;
  const completed = tour.status === 'completed';
  const drifted = current !== exhibitId;
  const step = (offset: 1 | -1) => {
    const target = steps[index + offset]?.exhibitId;
    if (offset === 1) tour.next();
    else tour.previous();
    if (target) onNavigate(target);
  };
  return (
    <View accessibilityLabel={t('ui.guided2d.label', 'Điều khiển tham quan 2D')} style={[styles.bar, { borderTopColor: theme.hairline }]}>
      <View style={[styles.track, { backgroundColor: theme.hairline }]}>
        <View style={[styles.fill, { width: `${tour.progress * 100}%`, backgroundColor: theme.bronze }]} />
      </View>
      <View style={styles.copy}>
        <Text accessibilityLiveRegion="polite" style={[theme.type.label, styles.small, { color: theme.bronzeText }]}>
          {completed ? t('ui.guided2d.status.completed', 'Hoàn thành')
            : t('ui.guided2d.progress', 'Bước {current}/{total}', { current: index + 1, total: tour.total })}
        </Text>
        <Text numberOfLines={1} style={[theme.type.title, styles.name, { color: theme.ink }]}>{nameOf(current)}</Text>
      </View>
      {drifted ? (
        <TextButton testID="tour-2d-return" label={t('ui.guided2d.return', 'Quay lại bước đang tham quan')} onPress={() => onNavigate(current)} />
      ) : completed ? (
        <TextButton testID="tour-2d-restart" label={t('ui.guided2d.restart', 'Bắt đầu lại')} onPress={() => {
          tour.start(room);
          if (steps[0]) onNavigate(steps[0].exhibitId);
        }} />
      ) : (
        <>
          <IconButton testID="tour-2d-previous" icon="arrow-back" label={messages.previous} disabled={!tour.canPrevious} onPress={() => step(-1)} />
          <IconButton testID="tour-2d-next" icon={index === tour.total - 1 ? 'checkmark' : 'arrow-forward'} label={messages.next} onPress={() => step(1)} />
        </>
      )}
      <IconButton testID="tour-2d-exit" icon="close" label={messages.exit} onPress={tour.exit} />
    </View>
  );
}

function TextButton({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }) {
  const theme = useCatalogueTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.textButton}>
      <Text numberOfLines={2} style={[theme.type.label, styles.small, { color: theme.action }]}>{label}</Text>
    </Pressable>
  );
}

function IconButton({ icon, label, onPress, disabled = false, testID }: {
  icon: VisitorIconName; label: string; onPress: () => void; disabled?: boolean; testID: string;
}) {
  const theme = useCatalogueTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled}
      onPress={onPress} style={[styles.icon, { opacity: disabled ? 0.4 : 1 }]}>
      <VisitorIcon name={icon} color={theme.ink} size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: 64, paddingLeft: 16, borderTopWidth: 1 },
  track: { position: 'absolute', top: 0, left: 0, right: 0, height: 2 },
  fill: { height: 2 },
  copy: { flex: 1, gap: 2, paddingVertical: 8 },
  small: { fontSize: 13, lineHeight: 18 },
  name: { fontSize: 16, lineHeight: 21 },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  textButton: { minHeight: 48, maxWidth: 150, justifyContent: 'center', paddingHorizontal: 8 },
});
