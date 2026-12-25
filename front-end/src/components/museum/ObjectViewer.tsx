import { lazy, Suspense, useEffect, useRef } from 'react';
import { ActionIcon, Button } from '@mantine/core';
import { IconArrowLeft, IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { ErrorBoundary } from '@/shared/components/feedback/ErrorBoundary';
import { usePublicT } from '@/core/i18n/public-locale';
import classes from './ObjectViewer.module.css';

const ObjectStage = lazy(() => import('./ObjectStage'));

/** Phòng xem riêng hiện vật: phủ kín khung chi tiết, chỉ còn mô hình 3D và nút chuyển hiện vật. */
export function ObjectViewer({ display, objects, onSelect, onBack }: {
  display: MuseumDisplay;
  /** Các hiện vật có mô hình trong phòng, theo thứ tự trưng bày. */
  objects: readonly MuseumDisplay[];
  onSelect: (id: string) => void;
  onBack: () => void;
}) {
  const t = usePublicT();
  const backRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { backRef.current?.focus({ preventScroll: true }); }, []);
  const index = objects.findIndex((item) => item.id === display.id);
  const step = (delta: number) => onSelect(objects[(index + delta + objects.length) % objects.length].id);
  const failure = <p className={classes.status} role="alert">{t('ui.object.error', 'Không mở được mô hình 3D của hiện vật này.')}</p>;

  return (
    <section className={classes.viewer} tabIndex={-1} aria-label={t('ui.object.view', 'Xem riêng hiện vật')} data-object-viewer
      onKeyDown={(event) => {
        // Escape lùi một bước về phần thông tin, không đóng cả khung.
        if (event.key !== 'Escape') return;
        event.preventDefault(); event.stopPropagation(); onBack();
      }}>
      {display.model && <ErrorBoundary key={display.id} fallback={failure}>
        <Suspense fallback={null}><ObjectStage display={display} model={display.model} /></Suspense>
      </ErrorBoundary>}
      <Button ref={backRef} className={classes.back} variant="default" onClick={onBack}
        leftSection={<IconArrowLeft size={18} stroke={1.6} aria-hidden="true" />}>{t('ui.object.back', 'Về thông tin')}</Button>
      <div className={classes.caption}>
        {objects.length > 1 && <ActionIcon className={classes.round} onClick={() => step(-1)} aria-label={t('ui.guided.previous', 'Hiện vật trước')}><IconChevronLeft size={22} stroke={1.6} aria-hidden="true" /></ActionIcon>}
        <div aria-live="polite">
          <p className={classes.name}>{display.title}</p>
          <p className={classes.hint}>{objects.length > 1 && `${index + 1} / ${objects.length} · `}{t('ui.object.hint', 'Kéo để xoay, cuộn hoặc chụm để phóng to')}</p>
        </div>
        {objects.length > 1 && <ActionIcon className={classes.round} onClick={() => step(1)} aria-label={t('ui.guided.next', 'Hiện vật tiếp theo')}><IconChevronRight size={22} stroke={1.6} aria-hidden="true" /></ActionIcon>}
      </div>
    </section>
  );
}
