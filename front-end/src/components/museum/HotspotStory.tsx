import { Button, Group, Stack, Text, Title } from '@mantine/core';
import { usePublicLocale } from '@/core/i18n/public-locale';
import type { resolveHotspotStory } from '@/helpers/hotspotStory';
import classes from './ExhibitDetailPanel.module.css';

export function HotspotStory({ story, exhibitTitle, onSelect, onClose }: {
  story: NonNullable<ReturnType<typeof resolveHotspotStory>>;
  exhibitTitle: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const { t } = usePublicLocale();
  const { hotspot, hotspots, index } = story;
  const label = hotspot.label || exhibitTitle;
  const previous = hotspots[index - 1];
  const next = hotspots[index + 1];
  const progress = t('ui.hotspot-story.progress', '{current}/{total} điểm khám phá', { current: index + 1, total: hotspots.length });

  return (
    <section className={classes.story} aria-label={t('ui.hotspot-story.title', 'Khám phá chi tiết hiện vật')}>
      <Stack gap="sm">
        <div role="status" aria-live="polite" aria-atomic="true">
          <Text size="sm" c="teal.9">{progress}</Text>
          <Title order={3} size="h4" className={classes.storyHeading}>{label}</Title>
        </div>
        <Text size="sm" className={classes.body}>{hotspot.body.trim() ? hotspot.body : t('ui.hotspot-story.empty', 'Chưa có nội dung cho điểm này.')}</Text>
        <Group gap={6} grow wrap="nowrap" className={classes.storyNavigation}>
          <Button variant="default" size="compact-sm" aria-disabled={!previous} onClick={() => previous && onSelect(previous.id)}>
            {t('ui.hotspot-story.previous', 'Điểm trước')}
          </Button>
          <Button variant="light" color="teal.9" size="compact-sm" aria-disabled={!next} onClick={() => next && onSelect(next.id)}>
            {t('ui.hotspot-story.next', 'Điểm tiếp theo')}
          </Button>
        </Group>
        <Button variant="subtle" color="teal.9" size="compact-sm" className={classes.storyBack} onClick={onClose}>
          {t('ui.hotspot-story.close', 'Thông tin hiện vật')}
        </Button>
      </Stack>
    </section>
  );
}
