import { Button, Group, Progress, Text } from '@mantine/core';
import { usePublicLocale } from '@/core/i18n/public-locale';
import type { GuidedTourStatus } from '@/interfaces/guidedTour';
import classes from './GuidedTour2DControls.module.css';

export function GuidedTour2DControls({
  roomName,
  exhibitName,
  status,
  currentIndex,
  total,
  canPrevious,
  onPrevious,
  onPause,
  onResume,
  onNext,
  onExit,
  onRestart,
  onContinue3D,
}: {
  roomName: string;
  exhibitName: string;
  status: Exclude<GuidedTourStatus, 'idle'>;
  currentIndex: number;
  total: number;
  canPrevious: boolean;
  onPrevious: () => void;
  onPause: () => void;
  onResume: () => void;
  onNext: () => void;
  onExit: () => void;
  onRestart: () => void;
  onContinue3D: () => void;
}) {
  const { t } = usePublicLocale();
  // Mỗi trạng thái một key viết thẳng (không ghép key động) để test seed kiểm được câu dự phòng.
  const stateLabel = status === 'running' ? t('ui.guided2d.status.running', 'Đang tham quan')
    : status === 'paused' ? t('ui.guided2d.status.paused', 'Đã tạm dừng') : t('ui.guided2d.status.completed', 'Hoàn thành');
  const progressLabel = t('ui.guided2d.progress', 'Bước {current}/{total}', { current: currentIndex + 1, total });

  return (
    <section className={classes.controls} aria-label={t('ui.guided2d.label', 'Điều khiển tham quan 2D')}>
      <div className={classes.summary} role="status" aria-live="polite" aria-atomic="true">
        <Text size="sm" c="dimmed">{roomName}</Text>
        <Text fw={700}>{exhibitName}</Text>
        <Text size="sm">{progressLabel} · {stateLabel}</Text>
        <Progress className={classes.progress} value={total ? ((currentIndex + 1) / total) * 100 : 0}
          aria-label={t('ui.guided2d.progress-label', 'Tiến độ tham quan')} />
      </div>
      <Group className={classes.actions} gap="xs">
        <Button variant="default" disabled={!canPrevious} onClick={onPrevious}>
          {t('ui.guided.previous', 'Hiện vật trước')}
        </Button>
        {status !== 'completed' && <Button color="teal.9" onClick={status === 'running' ? onPause : onResume}>
          {status === 'running' ? t('ui.guided.pause', 'Tạm dừng') : t('ui.guided.resume', 'Tiếp tục')}
        </Button>}
        {status !== 'completed' && <Button color="teal.9" onClick={onNext}>
          {t('ui.guided.next', 'Hiện vật tiếp theo')}
        </Button>}
        {status === 'completed' && <Button color="teal.9" onClick={onRestart}>
          {t('ui.guided2d.restart', 'Bắt đầu lại')}
        </Button>}
        <Button variant="default" onClick={onContinue3D}>
          {t('ui.guided2d.continue-3d', 'Tiếp tục trong 3D')}
        </Button>
        <Button variant="default" onClick={onExit}>{t('ui.guided.exit', 'Thoát hướng dẫn')}</Button>
      </Group>
    </section>
  );
}
