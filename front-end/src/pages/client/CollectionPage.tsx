import { ActionIcon, Alert, Button, Checkbox, Container, Text, TextInput, Title, VisuallyHidden } from '@mantine/core';
import { IconArrowRight, IconRefresh, IconSearch, IconX } from '@tabler/icons-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { usePublicErrorText, usePublicLocale } from '@/core/i18n/public-locale';
import { localizeExhibit } from '@/helpers/localizeExhibit';
import { useMuseumRooms } from '@/hooks/useMuseumRooms';
import { ExhibitGrid } from '@/shared/components/data/ExhibitGrid';
import { ExhibitSkeleton } from '@/shared/components/feedback/ExhibitSkeleton';
import { PublicReportModal } from '@/shared/components/feedback/PublicReportModal';
import { favoritesStore, isSameExhibit } from '@/helpers/visitorState';
import { useVisitorStore } from '@/hooks/useVisitorStore';
import { FavoriteButton } from './visitor/FavoriteButton';
import { VisitorStorageStatus } from './visitor/VisitorStorageStatus';
import { GlobalExhibitSearch } from './visitor/GlobalExhibitSearch';
import { RecentlyViewed } from './visitor/RecentlyViewed';
import { useExhibitComparison } from '@/hooks/useExhibitComparison';
import { ExhibitComparison } from './visitor/ExhibitComparison';
import classes from './CollectionPage.module.css';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useGuidedTour2D } from '@/hooks/useGuidedTour2D';
import { GUIDED_TOUR_2D_MESSAGES } from '@/helpers/guidedTour2dMessages';
import { GUIDED_TOUR_MESSAGES } from '@/helpers/guidedTourMessages';
import { guidedTour3dPath } from '@/helpers/guidedTour2dNavigation';

export function CollectionPage() {
  const { locale, t } = usePublicLocale();
  const tourMessages = GUIDED_TOUR_2D_MESSAGES[locale as keyof typeof GUIDED_TOUR_2D_MESSAGES]
    ?? GUIDED_TOUR_2D_MESSAGES.vi;
  const guidedMessages = GUIDED_TOUR_MESSAGES[locale] ?? GUIDED_TOUR_MESSAGES.vi;
  const errorText = usePublicErrorText();
  usePageTitle(t('ui.collection.title', 'Bộ sưu tập'));
  const [reportTarget, setReportTarget] = useState<{ exhibitId: string; reportedRevisionId: string } | null>(null);
  const [query, setQuery] = useState('');
  const [isFavoritesOnly, setIsFavoritesOnly] = useState(false);
  const favorites = useVisitorStore(favoritesStore);
  const comparison = useExhibitComparison();
  const [loadingAnnouncement, setLoadingAnnouncement] = useState('');
  const location = useLocation();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const roomChipsRef = useRef<HTMLDivElement>(null);
  const emptyRoomRef = useRef<HTMLParagraphElement>(null);
  const focusedLocation = useRef<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const { rooms, room, selectedRoom, selectedSlug, refresh } = useMuseumRooms(searchParams.get('room'));
  const loadingMessage = rooms.isPending
    ? t('ui.collection.loading-rooms', 'Đang tải danh sách phòng trưng bày…')
    : selectedRoom && room.isPending
      ? t('ui.collection.loading-room', 'Đang tải hiện vật của phòng {room}…', { room: selectedRoom.name })
      : '';
  useEffect(() => {
    setLoadingAnnouncement(loadingMessage);
  }, [loadingMessage]);
  const detail = rooms.isSuccess && selectedRoom && room.isSuccess ? room.data : undefined;
  const isEmptyRoom = detail?.exhibits.length === 0;
  const tour2d = useGuidedTour2D({
    room: detail && !room.isError ? detail : undefined,
    publicRooms: rooms.isSuccess && !rooms.isError && !rooms.isFetching ? rooms.data : undefined,
  });
  const canContinueTour = tour2d.isSameRoom && !isEmptyRoom;
  const exhibits = useMemo(() => detail ? [...detail.exhibits].sort((left, right) =>
    left.displayOrder - right.displayOrder || left.id.localeCompare(right.id))
    .map((exhibit) => localizeExhibit(exhibit, locale)) : [], [detail, locale]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exhibits.filter((e) => (!q || `${e.name} ${e.description}`.toLowerCase().includes(q))
      && (!isFavoritesOnly || favorites.value.some(ref => isSameExhibit(ref, { roomId: e.roomId, exhibitId: e.id }))));
  }, [exhibits, query, isFavoritesOnly, favorites.value]);
  const destinationReady = !rooms.isPending && (!selectedRoom || !room.isPending);
  const fromTourFallback = location.state?.fromTourFallback === true;
  useEffect(() => {
    if (fromTourFallback && destinationReady && focusedLocation.current !== location.key) {
      titleRef.current?.focus();
      focusedLocation.current = location.key;
    }
  }, [fromTourFallback, destinationReady, location.key]);
  const handleSelectRoom = (slug: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('room', slug);
    setSearchParams(next);
    setQuery('');
  };

  useEffect(() => {
    const rail = roomChipsRef.current;
    const active = rail?.querySelector('[aria-pressed="true"]');
    if (!rail || !active) return;
    const revealActiveRoom = () => {
      const bounds = rail.getBoundingClientRect();
      const chip = active.getBoundingClientRect();
      if (chip.left < bounds.left) rail.scrollLeft += Math.floor(chip.left - bounds.left);
      else if (chip.right > bounds.right) rail.scrollLeft += Math.ceil(chip.right - bounds.right);
    };
    revealActiveRoom();
    // Web fonts can change chip widths after the selected room first renders.
    let cancelled = false;
    void document.fonts.ready.then(() => { if (!cancelled) revealActiveRoom(); });
    return () => { cancelled = true; };
  }, [rooms.data, selectedSlug]);

  const globalSearch = rooms.isSuccess
    ? <GlobalExhibitSearch key="cross-room-search" query={query} currentRoomId={selectedRoom?.id} rooms={rooms.data} /> : null;
  // Phòng đang xem không có kết quả: đưa kết quả phòng khác lên trước để khách không tưởng là không tìm thấy.
  const noLocalMatch = Boolean(detail) && query.trim().length >= 2 && filtered.length === 0;
  const galleryTitle = t('ui.collection.grid-aria', 'Hiện vật trong bộ sưu tập');

  return (
    <div className={classes.page}>
      <VisuallyHidden role="status" aria-live="polite" aria-atomic="true" aria-label={t('ui.collection.status-aria', 'Trạng thái tải bộ sưu tập')}>
        {loadingAnnouncement}
      </VisuallyHidden>
      <header className={classes.intro}>
        <Container size={1360} className={classes.bannerInner}>
          <p className={classes.eyebrow}>{t('ui.collection.eyebrow', 'Aura Museum / Khám phá hiện vật')}</p>
          <Title ref={titleRef} tabIndex={-1} order={1} className={classes.title} data-motion="enter">{t('ui.collection.title', 'Bộ sưu tập')}</Title>
          <p className={classes.description} data-motion="enter" data-motion-delay="1">{t('ui.collection.intro', 'Dành một chút thời gian cho mỗi câu chuyện. Khám phá nội dung hiện vật trong giao diện 2D, không cần mở không gian 3D.')}</p>
        </Container>
      </header>

      <Container size={1360} className={classes.content}>
        {rooms.data && rooms.data.length > 0 && (
          <div className={classes.toolbar}>
            <div ref={roomChipsRef} className={classes.pills} role="group" aria-label={t('ui.collection.pick-room-aria', 'Chọn phòng trưng bày')}>
              {!selectedRoom && selectedSlug && (
                <span className={`${classes.pill} ${classes.pillActive}`}>{t('ui.collection.room-unavailable', 'Phòng không khả dụng')}</span>
              )}
              {rooms.data.map((item) => (
                <button key={item.slug} type="button"
                  className={`${classes.pill} ${item.slug === selectedSlug ? classes.pillActive : ''}`}
                  aria-pressed={item.slug === selectedSlug}
                  onClick={() => handleSelectRoom(item.slug)}>{item.name}</button>
              ))}
            </div>
            <div className={classes.toolbarRight}>
              <TextInput ref={searchRef} className={classes.search} classNames={{ input: classes.searchInput }}
                value={query} onChange={(e) => setQuery(e.currentTarget.value)}
                placeholder={t('ui.collection.search', 'Tìm hiện vật theo tên hoặc từ khóa…')} aria-label={t('ui.collection.search-aria', 'Tìm kiếm hiện vật')}
                leftSection={<IconSearch size={18} aria-hidden="true" />}
                rightSectionWidth={query ? 46 : undefined}
                rightSection={query && (
                  <ActionIcon type="button" variant="subtle" className={classes.clearSearch}
                    aria-label={t('ui.collection.search-clear', 'Xóa tìm kiếm')}
                    onClick={() => { setQuery(''); searchRef.current?.focus(); }}>
                    <IconX size={18} aria-hidden="true" />
                  </ActionIcon>
                )} />
              <ActionIcon variant="default" size={46} radius="xl" className={classes.refresh}
                disabled={rooms.isFetching || room.isFetching} title={t('ui.collection.refresh', 'Làm mới')}
                aria-label={t('ui.collection.refresh', 'Làm mới')} onClick={() => void refresh()}>
                <IconRefresh size={18} aria-hidden="true" />
              </ActionIcon>
            </div>
          </div>
        )}

        {noLocalMatch && globalSearch}
        <div key="room-gallery" className={detail ? classes.roomLayout : undefined}>
          {detail && (
            <section className={classes.roomPanel} data-motion="reveal" aria-labelledby="collection-room-title">
              <div className={classes.roomCopy}>
                <p id="collection-room-count" className={classes.roomCount}>
                  {t('ui.collection.count', '{total} hiện vật đã xuất bản', { total: exhibits.length })}
                </p>
                <Title order={2} id="collection-room-title" className={classes.roomTitle}>{detail.name}</Title>
                {detail.description && <p className={classes.roomDescription}>{detail.description}</p>}
              </div>
              <div className={classes.roomActions}>
                {canContinueTour ? <>
                  <Button variant="filled" className={classes.roomAction} onClick={tour2d.resume}>
                    {t('ui.guided2d.continue', tourMessages.continue)}
                  </Button>
                  <Button variant="default" className={classes.roomAction} onClick={tour2d.exit}>{t('ui.guided.exit', guidedMessages.exit)}</Button>
                </> : <Button variant="filled" className={classes.roomAction} disabled={isEmptyRoom}
                  aria-describedby={isEmptyRoom ? 'collection-room-empty' : undefined}
                  onClick={() => tour2d.startFromRoom(detail)}>
                  {t('ui.guided2d.start', tourMessages.start)}
                </Button>}
                <Link to={canContinueTour && tour2d.currentStep
                  ? guidedTour3dPath(detail.slug, tour2d.currentStep.exhibitId)
                  : `/tour?${new URLSearchParams({ room: detail.slug })}`}
                  onClick={canContinueTour ? tour2d.pause : undefined} className={classes.tourLink}>
                  {canContinueTour ? t('ui.guided2d.continue-3d', tourMessages.continue3d)
                    : t('ui.collection.tour-link', 'Tham quan phòng này trong 3D')} <IconArrowRight size={18} aria-hidden="true" />
                </Link>
              </div>
            </section>
          )}
          <section className={classes.gallery} aria-labelledby={detail ? 'collection-gallery-title' : undefined}
            aria-describedby={detail ? 'collection-room-count' : undefined}>
            {detail && (
              <div className={classes.galleryHeader}>
                <div>
                  <Title order={2} id="collection-gallery-title" className={classes.galleryTitle}>{galleryTitle}</Title>
                  {!isEmptyRoom && query.trim() && <p className={classes.count}>
                    {t('ui.collection.count-matched', '{shown}/{total} hiện vật khớp tìm kiếm', { shown: filtered.length, total: exhibits.length })}
                  </p>}
                </div>
                {!isEmptyRoom && <Checkbox className={classes.favoritesFilter} label={t('ui.collection.favorites-only', 'Chỉ hiện vật yêu thích trong phòng này')}
                  checked={isFavoritesOnly} onChange={event => setIsFavoritesOnly(event.currentTarget.checked)} />}
              </div>
            )}
            {isEmptyRoom && (
              <p ref={emptyRoomRef} id="collection-room-empty" role="status" tabIndex={-1} className={`${classes.empty} ${classes.roomEmpty}`}>
                {t('ui.rooms.no-exhibits', 'Phòng này chưa có hiện vật được xuất bản.')}
              </p>
            )}
            <VisitorStorageStatus error={favorites.error} />
            {(!isEmptyRoom || comparison.selection.length > 0) && (
              <div className={classes.visitorPanel}>
                <ExhibitComparison selection={comparison.selection} message={comparison.message} rooms={rooms.isSuccess ? rooms.data : []}
                  onRemove={(target) => {
                    if (comparison.selection.length === 1) emptyRoomRef.current?.focus();
                    comparison.toggle(target);
                  }}
                  onClear={() => {
                    emptyRoomRef.current?.focus();
                    comparison.clear();
                  }} />
              </div>
            )}

            {rooms.isPending ? <ExhibitSkeleton />
              : rooms.isError ? <Alert color="red" role="alert" title={t('ui.rooms.load-error', 'Không tải được danh sách phòng')}>
                <Text>{errorText(rooms.error)}</Text>
                <Button mt="sm" onClick={() => void rooms.refetch()}>{t('ui.common.retry', 'Thử lại')}</Button>
              </Alert>
              : rooms.data.length === 0 ? <p role="status" className={classes.empty}>{t('ui.rooms.empty', 'Chưa có phòng trưng bày công khai.')}</p>
              : !selectedRoom ? <Alert color="red" role="alert">{t('ui.collection.room-not-listed', 'Phòng được chọn không có trong danh sách công khai. Hãy chọn phòng khác.')}</Alert>
              : room.isPending ? <ExhibitSkeleton />
              : room.isError ? <Alert color="red" role="alert" title={t('ui.collection.exhibits-load-error', 'Không tải được hiện vật')}>
                <Text>{errorText(room.error)}</Text>
                <Button mt="sm" onClick={() => void room.refetch()}>{t('ui.common.retry', 'Thử lại')}</Button>
              </Alert> : null}

            {detail && <>
              {room.isFetching && <p role="status">{t('ui.collection.updating', 'Đang cập nhật hiện vật…')}</p>}
              {!isEmptyRoom && (filtered.length === 0 ? <p role="status" className={classes.empty}>{isFavoritesOnly
                  ? t('ui.collection.no-favorites', 'Không có hiện vật yêu thích khớp trong phòng này. Hãy đánh dấu yêu thích hoặc thay đổi tìm kiếm.')
                  : t('ui.collection.no-match', 'Không có hiện vật nào khớp với “{query}”.', { query })}</p> : (
                <ExhibitGrid exhibits={filtered} roomSlug={detail.slug} onReport={(exhibit) =>
                  setReportTarget({ exhibitId: exhibit.id, reportedRevisionId: exhibit.revisionId })}
                  renderActions={exhibit => <>
                    <FavoriteButton target={{ roomId: detail.id, exhibitId: exhibit.id }} name={exhibit.name}
                      onRemove={isFavoritesOnly ? () => titleRef.current?.focus() : undefined} />
                    <Button variant="default" size="sm" aria-label={t('ui.collection.compare-aria', 'So sánh {name}', { name: exhibit.name })}
                      aria-pressed={comparison.selection.some(ref => isSameExhibit(ref, { roomId: detail.id, exhibitId: exhibit.id }))}
                      onClick={() => comparison.toggle({ roomId: detail.id, exhibitId: exhibit.id })}>{t('ui.collection.compare', 'So sánh')}</Button>
                  </>} />
              ))}
            </>}
          </section>
        </div>
        {!noLocalMatch && globalSearch}
        <div className={classes.visitorPanel}>
          <RecentlyViewed rooms={rooms.data ?? []} isRoomsReady={rooms.isSuccess} />
        </div>
        {reportTarget && <PublicReportModal key={`${reportTarget.exhibitId}:${reportTarget.reportedRevisionId}`}
          {...reportTarget} opened onClose={() => setReportTarget(null)} />}
      </Container>
    </div>
  );
}
