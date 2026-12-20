import { useEffect, useId, useRef, useState } from 'react';
import { ActionIcon, Button, TextInput } from '@mantine/core';
import { IconSearch, IconX } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import { usePublicLocale } from '@/core/i18n/public-locale';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import type { ExhibitSearchBinding } from '@/hooks/useExhibitSearchNavigation';
import classes from './ExhibitSearchPanel.module.css';

/** Normal list/buttons deliberately avoid incomplete combobox keyboard semantics. */
export function ExhibitSearchPanel({ isOpen, setIsOpen, query, onQueryChange, results, roomSlug, navigation, activeHotspotId }: {
  isOpen: boolean; setIsOpen: (open: boolean) => void;
  query: string; onQueryChange: (query: string) => void; results: readonly MuseumDisplay[];
  roomSlug: string; navigation: ExhibitSearchBinding;
  activeHotspotId?: string;
}) {
  const { t } = usePublicLocale();
  const [limit, setLimit] = useState(6);
  const opener = useRef<HTMLButtonElement>(null), input = useRef<HTMLInputElement>(null);
  const id = useId();
  const close = () => { setIsOpen(false); opener.current?.focus(); };
  useEffect(() => { setLimit(6); }, [query, results]);
  useEffect(() => { if (isOpen) input.current?.focus({ preventScroll: true }); }, [isOpen]);
  useEffect(() => { if (activeHotspotId) setIsOpen(false); }, [activeHotspotId, setIsOpen]);
  useEffect(() => {
    if (!isOpen) return;
    const host = opener.current?.closest<HTMLElement>('[data-immersive-tour]');
    if (!host) return;
    // Handle Escape anywhere in the room before ImmersiveTour's document listener,
    // while preserving the original event path of a closing report modal.
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.composedPath().some(node =>
        node instanceof HTMLElement && node !== host && node.getAttribute('role') === 'dialog' && node.getAttribute('aria-modal') === 'true')) return;
      event.preventDefault(); event.stopPropagation(); setIsOpen(false); opener.current?.focus();
    };
    host.addEventListener('keydown', escape);
    return () => host.removeEventListener('keydown', escape);
  }, [isOpen, setIsOpen]);
  useEffect(() => {
    if (navigation.phase === 'arrived') {
      setIsOpen(false);
      opener.current?.focus();
    }
  }, [navigation.phase, setIsOpen]);
  const phaseText = navigation.phase === 'moving' ? t('ui.room-search.moving', 'Đang đi tới hiện vật…')
    : navigation.phase === 'arrived' ? t('ui.room-search.arrived', 'Đã đến hiện vật.')
      : navigation.phase === 'blocked' ? t('ui.room-search.blocked', 'Không có đường đi an toàn. Bạn có thể đọc chi tiết 2D.')
        : navigation.phase === 'cancelled' ? t('ui.room-search.cancelled', 'Đã dừng điều hướng.') : '';
  return <section className={classes.panel} aria-label={t('ui.room-search.title', 'Tìm trong phòng')}
    data-exhibit-search data-search-open={isOpen} data-search-phase={navigation.phase}>
    <Button ref={opener} variant="default" title={t('ui.room-search.title', 'Tìm trong phòng')} aria-label={t('ui.room-search.title', 'Tìm trong phòng')}
      aria-expanded={isOpen} aria-controls={id} onClick={() => {
        if (isOpen) close(); else setIsOpen(true);
      }}><IconSearch size={20} aria-hidden="true" /></Button>
    {isOpen && <div id={id} className={classes.content}>
      <TextInput ref={input} label={t('ui.room-search.input', 'Tìm hiện vật trong phòng')}
        placeholder={t('ui.room-search.placeholder', 'Tên hoặc từ khóa…')} value={query}
        leftSection={<IconSearch size={16} aria-hidden="true" />} onChange={event => onQueryChange(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault();
            const first = results.find(display => !display.isOutsideRoom);
            if (first) navigation.onNavigate(first.id);
          }
        }} rightSection={query ? <ActionIcon variant="subtle" color="dark" aria-label={t('ui.room-search.clear', 'Xóa tìm kiếm')}
          onClick={() => { onQueryChange(''); input.current?.focus(); }}><IconX size={16} aria-hidden="true" /></ActionIcon> : undefined} />
      <p className={classes.count} role="status">{query.trim()
        ? results.length ? t('ui.room-search.count', '{count} hiện vật khớp', { count: results.length })
          : t('ui.room-search.empty', 'Không tìm thấy hiện vật. Hãy thử từ khóa khác.')
        : t('ui.room-search.all', '{count} hiện vật trong phòng', { count: results.length })}</p>
      <ul className={classes.results} aria-label={t('ui.room-search.results', 'Kết quả tìm kiếm')}>
        {results.slice(0, limit).map(display => <li key={display.id}>
          <h3>{display.title}</h3>
          {display.description && <p className={classes.description}>{display.description}</p>}
          <span className={classes.availability}>{display.isOutsideRoom
            ? t('ui.room-search.outside', 'Chỉ xem chi tiết 2D') : t('ui.room-search.available', 'Có trong phòng 3D')}</span>
          <Button fullWidth size="sm" color="teal.9" disabled={display.isOutsideRoom} onClick={() => navigation.onNavigate(display.id)}>
            {t('ui.room-search.go', 'Đi tới hiện vật')}</Button>
          <Link to={`/collection/${encodeURIComponent(roomSlug)}/exhibits/${encodeURIComponent(display.id)}`}>
            {t('ui.room-search.read', 'Đọc chi tiết 2D')}</Link>
        </li>)}
      </ul>
      {results.length > limit && <Button fullWidth variant="default" onClick={() => setLimit(value => value + 6)}>{t('ui.room-search.more', 'Xem thêm kết quả')}</Button>}
    </div>}
    {phaseText && <p className={classes.status} role="status">{phaseText}</p>}
    {navigation.phase === 'moving' && <Button variant="subtle" color="dark" onClick={navigation.onCancel}>{t('ui.room-search.stop', 'Dừng điều hướng')}</Button>}
  </section>;
}
