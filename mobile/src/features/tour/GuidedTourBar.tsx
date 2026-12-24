import { StyleSheet, Text, View } from 'react-native';
import { Button, Stack } from '@/components/ui';
import { formatNumber } from '@/core/i18n/format';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { useGuidedTourMessages, type GuidedTourMessages } from './guidedTourMessages';
import type { GuidedTourPhase, useGuidedCameraTour } from './useGuidedCameraTour';

export type GuidedTourController = Pick<
  ReturnType<typeof useGuidedCameraTour>,
  'tour' | 'phase' | 'ready' | 'canStart' | 'start' | 'pause'
>;

function getPhaseLabel(phase: GuidedTourPhase, messages: GuidedTourMessages): string {
  switch (phase) {
    case 'moving':
      return messages.moving;
    case 'viewing':
      return messages.viewing;
    case 'paused':
      return messages.paused;
    case 'completed':
      return messages.completed;
    case 'blocked':
      return messages.blocked;
    case 'idle':
    default:
      return messages.ready;
  }
}

/** Thanh điều khiển tham quan có hướng dẫn trong phòng 3D (MOB-E8-03). */
export function GuidedTourBar({ controller, embedded = false }: {
  controller: GuidedTourController;
  /** Nằm trong dock kính của phòng 3D: bỏ nền/viền riêng để không thành thẻ lồng thẻ. */
  embedded?: boolean;
}) {
  const theme = useTheme();
  const frame = embedded
    ? { backgroundColor: 'transparent', borderWidth: 0, padding: 0 }
    : {
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.md,
        padding: theme.spacing.sm,
      };
  const { locale, t } = useI18n();
  const messages = useGuidedTourMessages();
  const { tour, phase, ready, canStart, start, pause } = controller;

  if (tour.status === 'idle') {
    return (
      <View
        testID="guided-tour-bar"
        accessibilityLabel={messages.label}
        style={[styles.container, frame]}
      >
        <Stack direction="row" align="center" justify="space-between" gap="sm" wrap>
          <Button
            testID="guided-tour-start"
            label={messages.start}
            accessibilityLabel={messages.start}
            disabled={!ready || !canStart}
            onPress={start}
            variant="secondary"
          />
          {!canStart ? (
            <Text style={{ color: theme.colors.textMuted, fontSize: theme.fontSize.xs, flexShrink: 1 }}>
              {messages.empty}
            </Text>
          ) : null}
        </Stack>
      </View>
    );
  }

  const phaseText = getPhaseLabel(phase, messages);
  const stepLabel = t('ui.mobile.guided.progress', '{current}/{total} {exhibits} · {phase}', {
    current: formatNumber(tour.currentIndex + 1, locale),
    total: formatNumber(tour.total, locale),
    exhibits: messages.exhibits,
    phase: phaseText,
  });
  const isPaused = tour.status === 'paused';

  return (
    <View
      testID="guided-tour-bar"
      accessibilityLabel={messages.label}
      style={[styles.container, frame, { gap: theme.spacing.xs }]}
    >
      <Text
        testID={`guided-tour-${phase}-${tour.currentIndex + 1}`}
        accessibilityLiveRegion="polite"
        accessibilityRole="text"
        style={{ color: theme.colors.text, fontSize: theme.fontSize.xs, fontWeight: '600' }}
      >
        {stepLabel}
      </Text>
      <Stack direction="row" gap="xs" wrap>
        <Button
          testID="guided-tour-previous"
          label={messages.previous}
          accessibilityLabel={messages.previous}
          disabled={!tour.canPrevious}
          onPress={tour.previous}
          variant="secondary"
        />
        {tour.status !== 'completed' ? (
          <Button
            testID={isPaused ? 'guided-tour-resume' : 'guided-tour-pause'}
            label={isPaused ? messages.resume : messages.pause}
            accessibilityLabel={isPaused ? messages.resume : messages.pause}
            onPress={isPaused ? tour.resume : pause}
            variant="primary"
          />
        ) : null}
        <Button
          testID="guided-tour-next"
          label={messages.next}
          accessibilityLabel={messages.next}
          disabled={!tour.canNext}
          onPress={tour.next}
          variant="secondary"
        />
        <Button
          testID="guided-tour-exit"
          label={messages.exit}
          accessibilityLabel={messages.exit}
          onPress={tour.exit}
          variant="ghost"
        />
      </Stack>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
  },
});
