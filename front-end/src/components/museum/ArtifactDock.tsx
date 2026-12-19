import { useEffect, useRef } from 'react';
import { IconArrowUp, IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import { usePublicLocale } from '@/core/i18n/public-locale';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { ExhibitImage } from '@/shared/components/media/ExhibitImage';
import classes from './ArtifactDock.module.css';

const DOCK_SCROLL_LABELS: Record<string, { left: string; right: string }> = {
  vi: { left: 'Cuộn danh sách hiện vật sang trái', right: 'Cuộn danh sách hiện vật sang phải' },
  en: { left: 'Scroll exhibit list left', right: 'Scroll exhibit list right' },
  fr: { left: 'Faire défiler la liste des objets vers la gauche', right: 'Faire défiler la liste des objets vers la droite' },
  zh: { left: '向左滚动展品列表', right: '向右滚动展品列表' },
  ko: { left: '전시품 목록을 왼쪽으로 스크롤', right: '전시품 목록을 오른쪽으로 스크롤' },
  ja: { left: '展示物一覧を左にスクロール', right: '展示物一覧を右にスクロール' },
};

/** The selected id belongs to the tour. Scrolling or moving focus never issues a camera command. */
export function ArtifactDock({ displays, selectedId, onSelect, onFocus }: {
  displays: readonly MuseumDisplay[]; selectedId: string | null;
  onSelect: (id: string) => void; onFocus: () => void;
}) {
  const { t, locale } = usePublicLocale();
  const labels = DOCK_SCROLL_LABELS[locale] ?? DOCK_SCROLL_LABELS.vi;
  const list = useRef<HTMLUListElement>(null);
  const items = displays.filter(d => !d.isOutsideRoom);
  useEffect(() => {
    list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [selectedId]);
  if (!items.length) return null;
  const scroll = (direction: number) => {
    const element = list.current;
    if (element) element.scrollBy({ left: direction * (element.firstElementChild?.clientWidth ?? element.clientWidth) });
  };
  return <div className={classes.dockWrap} data-overflow={items.length > 5}>
    <button type="button" className={classes.arrow} aria-label={t('ui.dock.scroll-left', labels.left)}
      onClick={() => scroll(-1)}><IconChevronLeft size={18} /></button>
    <ul ref={list} className={classes.dock} role="group" aria-label={t('ui.dock.aria', 'Chọn nhanh hiện vật')}>
      {items.map((d, i) => <li key={d.id} className={classes.item}>
        <button type="button" className={classes.btn} title={d.title}
          aria-label={t('ui.dock.go-to', 'Lia camera tới {name}', { name: d.title })} aria-pressed={d.id === selectedId}
          onKeyDown={event => {
            const index = event.key === 'ArrowLeft' ? i - 1 : event.key === 'ArrowRight' ? i + 1
              : event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : undefined;
            if (index === undefined) return;
            event.preventDefault();
            list.current?.querySelectorAll('button')[index]?.focus();
          }}
          onClick={() => { onSelect(d.id); if (d.id === selectedId) onFocus(); }}>
          <span className={classes.num}>{String(i + 1).padStart(2, '0')}{d.presentation?.mode === 'suspended' && <IconArrowUp aria-hidden size={13} />}</span>
          <span className={classes.thumb} aria-hidden="true">
            <ExhibitImage image={d.image} sizes="52px" color={d.color} shape={d.shape} />
          </span>
          <span className={classes.name}>{d.title}</span>
        </button>
      </li>)}
    </ul>
    <button type="button" className={classes.arrow} aria-label={t('ui.dock.scroll-right', labels.right)}
      onClick={() => scroll(1)}><IconChevronRight size={18} /></button>
  </div>;
}
