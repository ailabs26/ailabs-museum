import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Container, Group, NativeSelect, Stack, Text, Title } from '@mantine/core';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { PublicReportModal } from '@/shared/components/feedback/PublicReportModal';
import { MuseumCatalogue } from '@/components/museum/MuseumCatalogue';
import { ExhibitDetailPanel } from '@/components/museum/ExhibitDetailPanel';
import { MuseumLoading } from '@/components/museum/MuseumLoading';
import { TourRoomPicker } from '@/components/museum/TourRoomPicker';
import { useMuseumRooms } from '@/hooks/useMuseumRooms';
import { mapRoomDisplays } from '@/helpers/mapRoomDisplays';
import { EmptyState } from '@/shared/components/data/EmptyState';
import { SceneFallback } from '@/components/museum/SceneFallback';
import { ErrorBoundary } from '@/shared/components/feedback/ErrorBoundary';
import { ImmersiveTour } from '@/components/museum/ImmersiveTour';
import { usePublicErrorText, usePublicLocale } from '@/core/i18n/public-locale';
import { useImmersiveTour } from '@/hooks/useImmersiveTour';
import type { XrSessionController, XrSnapshot } from '@/helpers/xrSession';
import classes from './MuseumPage.module.css';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useGuidedCameraTour } from '@/hooks/useGuidedCameraTour';
import { GuidedTourBar } from '@/components/museum/GuidedTourBar';
import { guidedTour2dDetailPath } from '@/helpers/guidedTour2dNavigation';
import { resolveHotspotStory, type HotspotStorySelection, type SelectHotspot } from '@/helpers/hotspotStory';
import { useExhibitSearchNavigation } from '@/hooks/useExhibitSearchNavigation';

const LazyMuseumScene = lazy(() => import('@/components/MuseumScene').then((module) => ({ default: module.MuseumScene })));
const LazyMuseumAuditPanel = lazy(() => import('@/components/museum/MuseumAuditPanel').then(module => ({ default: module.MuseumAuditPanel })));
const exhibitIdSchema = z.string().uuid();

export function MuseumPage() {
  const [reportTarget, setReportTarget] = useState<{ exhibitId: string; reportedRevisionId: string } | null>(null);
  const [storySelection, setStorySelection] = useState<HotspotStorySelection | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { rooms, room, selectedRoom, selectedSlug, refresh } = useMuseumRooms(searchParams.get('room'));
  const detail = rooms.isSuccess && selectedRoom && room.isSuccess ? room.data : undefined;
  const { locale, t } = usePublicLocale();
  const errorText = usePublicErrorText();
  usePageTitle(detail?.name ?? t('ui.tour.title', 'Tham quan bảo tàng'));
  const displays = useMemo(() => detail ? mapRoomDisplays(detail, locale) : [], [detail, locale]);
  const currentRoomId = detail?.id;
  const roomExhibits = detail?.exhibits;
  // Keep camera inputs stable while the localized display copy changes.
  const navigationDisplays = useMemo(() => currentRoomId && roomExhibits
    ? mapRoomDisplays({ id: currentRoomId, exhibits: roomExhibits }) : [], [currentRoomId, roomExhibits]);
  const requestedExhibitId = searchParams.get('exhibit');
  const isRequestedExhibitValid = requestedExhibitId !== null && exhibitIdSchema.safeParse(requestedExhibitId).success;
  const { isOpen: isSceneOpen, containerRef, isXrPresentingRef, open: openScene, close: closeScene } = useImmersiveTour();
  const catalogueContainerRef = useRef<HTMLDivElement>(null);
  const catalogueHeightRef = useRef(0);
  const sceneOpenedAt = useRef(Infinity);
  const handleOpenScene = () => {
    sceneOpenedAt.current = performance.now();
    catalogueHeightRef.current = catalogueContainerRef.current?.getBoundingClientRect().height ?? 0;
    openScene();
  };
  const xrOwnerRef = useRef<XrSessionController | null>(null);
  const xrPhaseRef = useRef<XrSnapshot['phase']>('idle');
  const handleXrChange = useCallback((snapshot: XrSnapshot, owner: XrSessionController | null) => {
    if ((xrPhaseRef.current === 'idle' && snapshot.phase !== 'idle')
      || (xrPhaseRef.current === 'active' && snapshot.phase !== 'active')) setStorySelection(null);
    xrPhaseRef.current = snapshot.phase;
    isXrPresentingRef.current = snapshot.phase !== 'idle';
    xrOwnerRef.current = owner;
  }, [isXrPresentingRef]);
  const [failedRoomId, setFailedRoomId] = useState<string | null>(null);
  const [sceneAttempt, setSceneAttempt] = useState(0);
  const handleRetry3d = () => {
    if (sceneAttempt >= 2) return;
    setSceneAttempt(attempt => attempt + 1); setFailedRoomId(null); handleOpenScene();
  };
  const handleUnavailable = useCallback(() => {
    if (currentRoomId) setFailedRoomId(currentRoomId);
    closeScene();
  }, [currentRoomId, closeScene]);
  const selectedDisplay = detail && isRequestedExhibitValid
    ? displays.find((display) => display.id === requestedExhibitId)
    : undefined;
  const story = useMemo(() => resolveHotspotStory(storySelection, selectedDisplay), [storySelection, selectedDisplay]);
  useEffect(() => {
    if (storySelection && (storySelection.exhibitId !== requestedExhibitId
      || (rooms.isSuccess && storySelection.roomId !== selectedRoom?.id) || (detail && !story))) setStorySelection(null);
  }, [storySelection, requestedExhibitId, rooms.isSuccess, selectedRoom?.id, detail, story]);
  const selectGuidedDisplay = (id: string) => {
    setStorySelection(null);
    if (requestedExhibitId === id) return;
    const next = new URLSearchParams(searchParams); next.set('exhibit', id);
    setSearchParams(next, { replace: true });
  };
  const guided = useGuidedCameraTour(detail, isSceneOpen, selectGuidedDisplay);
  const searchNavigation = useExhibitSearchNavigation(currentRoomId, navigationDisplays, isSceneOpen, id => {
    const next = new URLSearchParams(searchParams); next.set('exhibit', id);
    setSearchParams(next, { replace: true });
  });
  const handleSearchNavigate = (id: string) => {
    guided.pause(); setStorySelection(null);
    searchNavigation.navigate(id);
  };
  const cancelSearch = searchNavigation.cancel;
  const guidedRequest = guided.camera.request;
  useEffect(() => { if (guidedRequest) { setStorySelection(null); cancelSearch(); } }, [guidedRequest, cancelSearch]);
  useEffect(() => {
    if (rooms.isSuccess && !selectedRoom && guided.tour.currentStep) guided.tour.invalidateRoom(guided.tour.currentStep.roomId);
  }, [rooms.isSuccess, selectedRoom, guided.tour]);
  const guidedStep = detail && guided.tour.status !== 'idle' && guided.tour.currentStep?.roomId === detail.id
    ? detail.exhibits.find(exhibit => exhibit.id === guided.tour.currentStep?.exhibitId)
    : undefined;
  const guidedDetailHref = detail && guidedStep ? guidedTour2dDetailPath(detail.slug, guidedStep.id) : undefined;
  const handleContinue2d = () => {
    if (!detail || !guidedDetailHref || guided.tour.status === 'idle') return;
    guided.pause();
    navigate(guidedDetailHref);
  };
  const exhibitLinkMessage = detail && requestedExhibitId !== null && !selectedDisplay
    ? isRequestedExhibitValid
      ? t('ui.tour.exhibit-not-in-room', 'Không tìm thấy hiện vật trong phòng này.')
      : t('ui.tour.invalid-exhibit', 'Mã hiện vật trong đường dẫn không hợp lệ.')
    : null;
  const selectedReportTarget = selectedDisplay?.revisionId ? {
    exhibitId: selectedDisplay.id,
    reportedRevisionId: selectedDisplay.revisionId,
  } : null;
  const selectionTriggerRef = useRef<HTMLElement | null>(null);
  const storyTriggerRef = useRef<HTMLElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const handleSelectDisplay = (id: string) => {
    if (!detail || !displays.some((display) => display.id === id)) return;
    searchNavigation.cancel(); setStorySelection(null);
    guided.tour.exit();
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    selectionTriggerRef.current = active?.closest('details[data-catalogue]')?.querySelector('summary') ?? active;
    containerRef.current?.querySelector('details[data-catalogue]')?.removeAttribute('open');
    const next = new URLSearchParams(searchParams);
    next.set('exhibit', id);
    setSearchParams(next, { replace: true });
  };
  const handleSelectHotspot: SelectHotspot = (exhibitId, hotspotId, trigger) => {
    if (!detail) return;
    const candidate = { roomId: detail.id, exhibitId, hotspotId, issuedAt: performance.now() };
    const display = displays.find(item => item.id === exhibitId);
    if (!resolveHotspotStory(candidate, display) || (story?.hotspot.id === hotspotId && selectedDisplay?.id === exhibitId)) return;
    searchNavigation.cancel();
    guided.pause();
    if (trigger || storySelection?.exhibitId !== exhibitId) storyTriggerRef.current = trigger ?? null;
    if (requestedExhibitId !== exhibitId) {
      selectionTriggerRef.current = trigger ?? null;
      const next = new URLSearchParams(searchParams);
      next.set('exhibit', exhibitId);
      setSearchParams(next, { replace: true });
    }
    setStorySelection(candidate);
  };
  const handleCloseStory = () => {
    setStorySelection(null);
    const trigger = storyTriggerRef.current;
    storyTriggerRef.current = null;
    if (trigger?.isConnected && trigger.getClientRects().length) trigger.focus({ preventScroll: true });
    else (isSceneOpen ? containerRef.current : document)?.querySelector<HTMLElement>('[data-exhibit-detail-title]')?.focus({ preventScroll: true });
  };
  const handleCloseDetail = () => {
    searchNavigation.cancel();
    setStorySelection(null);
    guided.pause();
    const next = new URLSearchParams(searchParams);
    next.delete('exhibit');
    setSearchParams(next, { replace: true });
    if (selectionTriggerRef.current?.isConnected) selectionTriggerRef.current.focus();
    else if (isSceneOpen) containerRef.current?.querySelector('canvas')?.focus({ preventScroll: true });
    else (startButtonRef.current ?? headingRef.current)?.focus({ preventScroll: true });
  };
  const startButtonRef = useRef<HTMLButtonElement>(null);
  const wasSceneOpenRef = useRef(false);
  useEffect(() => {
    if (wasSceneOpenRef.current && !isSceneOpen && failedRoomId !== currentRoomId) {
      setStorySelection(null);
      // The readable detail panel mounts on exit and focuses its title first.
      // Restore the user's opener after those panel effects have completed.
      const frame = requestAnimationFrame(() => startButtonRef.current?.focus({ preventScroll: true }));
      wasSceneOpenRef.current = isSceneOpen;
      return () => cancelAnimationFrame(frame);
    }
    wasSceneOpenRef.current = isSceneOpen;
  }, [isSceneOpen, failedRoomId, currentRoomId]);
  const handleSelectRoom = (slug: string) => {
    searchNavigation.cancel();
    setStorySelection(null);
    guided.tour.exit();
    const next = new URLSearchParams(searchParams);
    next.set('room', slug);
    next.delete('exhibit');
    setSearchParams(next);
  };
  // Ảnh hiện vật đầu tiên (theo thứ tự trưng bày) làm ảnh bìa cho thẻ phòng đang chọn.
  const selectedCoverUrl = useMemo(() => detail ? [...detail.exhibits]
    .sort((left, right) => left.displayOrder - right.displayOrder)
    .find((exhibit) => exhibit.image?.url)?.image?.url : undefined, [detail]);
  const ordinaryRead2dHref = detail ? selectedDisplay
    ? `/collection/${encodeURIComponent(detail.slug)}/exhibits/${encodeURIComponent(selectedDisplay.id)}`
    : `/collection?${new URLSearchParams({ room: detail.slug })}` : '/collection';
  const read2dHref = guided.tour.status !== 'idle' ? guidedDetailHref ?? ordinaryRead2dHref : ordinaryRead2dHref;
  const sceneFallback = <SceneFallback read2dHref={read2dHref} onUnavailable={handleUnavailable}
    onRead2d={guided.tour.status !== 'idle' ? handleContinue2d : undefined} onRetry={handleRetry3d} retriesRemaining={2 - sceneAttempt} />;
  const detailPanel = selectedDisplay && detail && <ExhibitDetailPanel display={selectedDisplay} onClose={handleCloseDetail}
    story={story} onSelectHotspot={handleSelectHotspot} onCloseStory={handleCloseStory}
    detail2dHref={guidedTour2dDetailPath(detail.slug, selectedDisplay.id)}
    onRead2d={guided.tour.status !== 'idle' ? guided.pause : undefined}
    onReport={selectedReportTarget ? () => setReportTarget(selectedReportTarget) : undefined} />;
  const catalogue = <MuseumCatalogue displays={displays} selectedId={selectedDisplay?.id ?? null} onSelect={handleSelectDisplay} />;
  const reportModal = reportTarget && <PublicReportModal key={`${reportTarget.exhibitId}:${reportTarget.reportedRevisionId}`}
    {...reportTarget} opened onClose={() => setReportTarget(null)} portalTarget={isSceneOpen ? containerRef.current ?? undefined : undefined} />;
  return (
    <Container size={1440} py="xl" className={classes.page} onKeyDown={(event) => {
      if (!isSceneOpen && !reportTarget && event.key === 'Escape' && selectedDisplay) {
        event.preventDefault();
        if (story) handleCloseStory(); else handleCloseDetail();
      }
    }}>
      <Stack>
        <TourRoomPicker ref={headingRef} rooms={rooms.data ?? []} selectedSlug={selectedRoom ? selectedSlug ?? null : null}
          selectedCoverUrl={selectedCoverUrl} onSelect={(slug) => { if (slug !== selectedSlug) handleSelectRoom(slug); }} />
        <Group justify="space-between" align="flex-end" className={classes.toolbar}>
          <div className={classes.roomInfo}>
            <Text className={classes.lead}>{t('ui.tour.lead', 'Nội dung bảo tàng đã xuất bản')}</Text>
            {detail && <Title order={2} className={classes.roomName} data-motion="enter">{detail.name}</Title>}
          </div>
          <div className={classes.toolbarActions}>
            {rooms.data && rooms.data.length > 0 && (
              <NativeSelect className={classes.roomSelect} label={isSceneOpen ? t('ui.tour.room-select-page', 'Phòng trưng bày (trang)') : t('ui.tour.room-select', 'Chọn phòng trưng bày')} value={selectedSlug ?? ''} onChange={(event) => handleSelectRoom(event.currentTarget.value)}
                data={[
                  ...(!selectedRoom ? [{ value: selectedSlug ?? '', label: t('ui.collection.room-unavailable', 'Phòng không khả dụng'), disabled: true }] : []),
                  ...rooms.data.map((item) => ({ value: item.slug, label: item.name })),
                ]} />
            )}
            <Button variant="default" disabled={rooms.isFetching || room.isFetching} onClick={() => void refresh()}>{t('ui.collection.refresh', 'Làm mới')}</Button>
          </div>
        </Group>
        {rooms.isPending ? <MuseumLoading text={t('ui.rooms.loading', 'Đang tải danh sách phòng…')} />
          : rooms.isError ? <Alert color="red" role="alert" title={t('ui.rooms.load-error', 'Không tải được danh sách phòng')}>
            <Text>{errorText(rooms.error)}</Text><Button mt="sm" onClick={() => void rooms.refetch()}>{t('ui.common.retry', 'Thử lại')}</Button>
          </Alert>
          : rooms.data.length === 0 ? <EmptyState text={t('ui.rooms.empty', 'Chưa có phòng trưng bày công khai.')} />
          : !selectedRoom ? <Alert role="alert" color="red">{t('ui.collection.room-not-listed', 'Phòng được chọn không có trong danh sách công khai. Hãy chọn phòng khác.')}</Alert>
          : room.isPending ? <MuseumLoading text={t('ui.tour.loading-room', 'Đang tải phòng trưng bày…')} />
          : room.isError ? <Alert color="red" role="alert" title={t('ui.tour.room-load-error', 'Không tải được phòng trưng bày')}>
            <Text>{errorText(room.error)}</Text><Button mt="sm" onClick={() => void room.refetch()}>{t('ui.common.retry', 'Thử lại')}</Button>
          </Alert> : null}
        {detail && <>
        {detail.description && <Text>{detail.description}</Text>}
        <Text size="sm" c="dimmed">{displays.some(display => display.model)
          ? t('ui.tour.summary-models', '{count} hiện vật · Mở phòng 3D để khám phá mô hình hiện vật', { count: displays.length })
          : t('ui.tour.summary-shapes', '{count} hiện vật · Hình khối thay thế cho ảnh hoặc mô hình chưa khả dụng', { count: displays.length })}</Text>
        {exhibitLinkMessage && <Text role="status">{exhibitLinkMessage}</Text>}
        {room.isFetching && <Text role="status">{t('ui.tour.updating', 'Đang cập nhật phòng…')}</Text>}
        <div className={`${classes.stage} ${selectedDisplay ? classes.stageDetails : ''}`}>
        <div className={classes.viewport}>
          {failedRoomId === detail.id ? sceneFallback : (
            <Stack className={classes.intro} data-motion-depth align="flex-start" justify="flex-end">
              <div className={classes.introBackdrop} data-motion-depth-layer aria-hidden="true" />
              <Title order={2} className={classes.introTitle} data-motion="reveal">{t('ui.tour.intro-title', 'Bước vào phòng trưng bày')}</Title>
              <Text maw={420}>{t('ui.tour.intro-text', 'Khám phá {room} trong không gian 3D.', { room: detail.name })}</Text>
              <Button ref={startButtonRef} color="aura.8" size="lg" onClick={handleOpenScene}>{t('ui.tour.open', 'Mở phòng 3D')}</Button>
              <Text size="sm">{t('ui.tour.read-below', 'Bạn cũng có thể đọc toàn bộ nội dung ngay bên dưới.')}</Text>
            </Stack>
          )}
        </div>
        {!isSceneOpen && detailPanel}
        </div>
        <Text id={isSceneOpen ? undefined : 'museum-controls-help'} size="sm" c="dimmed">
          {t('ui.tour.controls-help', 'Giữ và kéo chuột hoặc vuốt để nhìn · Joystick trái để đi trên thiết bị cảm ứng. Chọn hiện vật để xem chi tiết. Khi chọn khung 3D: WASD di chuyển, Shift đi nhanh, mũi tên xoay, +/− đến gần/lùi xa, F tập trung hiện vật đã chọn, Home về ban đầu. Escape đóng chi tiết · Tab để rời khung.')}
        </Text>
        <div ref={catalogueContainerRef} style={{ height: isSceneOpen ? catalogueHeightRef.current : undefined }}>{!isSceneOpen && catalogue}</div>
        </>}
      </Stack>
      {isSceneOpen && <ImmersiveTour containerRef={containerRef} roomName={detail?.name ?? selectedRoom?.name ?? t('ui.tour.room-fallback', 'Phòng trưng bày')} hasModal={!!reportTarget}
        onClose={() => { setReportTarget(null); setStorySelection(null); closeScene(); }} onEscape={() => {
          if (isXrPresentingRef.current) { void xrOwnerRef.current?.exit(); return; }
          if (story) handleCloseStory(); else if (selectedDisplay) handleCloseDetail(); else closeScene();
        }}>
        {detail ? <ErrorBoundary key={`${detail.id}:${sceneAttempt}`} fallback={sceneFallback}>
          <Suspense fallback={<MuseumLoading text={t('ui.tour.opening', 'Đang mở phòng 3D…')} />}>
            <LazyMuseumScene displays={displays} navigationDisplays={navigationDisplays} roomName={detail.name} selectedId={selectedDisplay?.id ?? null} onSelect={handleSelectDisplay}
              search={{ ...searchNavigation.binding, onNavigate: handleSearchNavigate }} roomSlug={detail.slug}
              wayfinding={<>
                <GuidedTourBar controller={guided} title={displays.find(display => display.id === guided.tour.currentStep?.exhibitId)?.title} onContinue2D={handleContinue2d} />
                <details data-catalogue className={classes.immersiveCatalogue} open={displays.length === 0 ? true : undefined}><summary>{t('ui.tour.catalogue-summary', 'Danh mục hiện vật')}</summary>
                  <Button m="sm" variant="default" disabled={rooms.isFetching || room.isFetching} onClick={() => void refresh()}>{t('ui.collection.refresh', 'Làm mới')}</Button>{catalogue}
                </details>
              </>}
              activeHotspotId={story?.hotspot.id} onSelectHotspot={handleSelectHotspot}
              hotspotRequest={story && storySelection && storySelection.issuedAt >= sceneOpenedAt.current ? storySelection : undefined}
              onClear={handleCloseDetail} fallback={sceneFallback} immersive onXrChange={handleXrChange} guided={guided.camera} />
          </Suspense>
        </ErrorBoundary> : <div className={classes.immersiveLoading}>
          {rooms.isSuccess && !selectedRoom ? <Alert color="orange" title={t('ui.collection.room-unavailable', 'Phòng không khả dụng')}>
            {t('ui.tour.room-gone', 'Phòng này không còn trong danh sách công khai. Hãy chọn phòng khác hoặc thoát tham quan.')}
          </Alert> : room.isError || rooms.isError ? <Alert color="red" title={t('ui.tour.room-load-error', 'Không tải được phòng trưng bày')}>
            <Text>{(room.error ?? rooms.error) && errorText((room.error ?? rooms.error)!)}</Text><Button onClick={() => void refresh()}>{t('ui.common.retry', 'Thử lại')}</Button>
          </Alert> : <MuseumLoading text={t('ui.tour.loading-room', 'Đang tải phòng trưng bày…')} />}
        </div>}
        <div className={classes.immersiveRoomSelect}>
          <NativeSelect aria-label={t('ui.tour.room-select', 'Chọn phòng trưng bày')} value={selectedSlug ?? ''}
            onChange={event => handleSelectRoom(event.currentTarget.value)} data={rooms.data?.map(item => ({ value: item.slug, label: item.name })) ?? []} />
        </div>
        <div className={`${classes.immersiveDetail} ${guided.camera.hasSession ? classes.guidedDetail : ''} ${story ? classes.storyDetail : ''}`}>{detailPanel}</div>
        <p id="museum-controls-help" className={classes.srOnly}>{t('ui.tour.controls-help-short', 'WASD di chuyển, kéo chuột hoặc vuốt để nhìn, F tập trung, Home đặt lại. Escape đóng chi tiết rồi thoát tham quan.')}</p>
        {reportModal}
      </ImmersiveTour>}
      {!isSceneOpen && reportModal}
      {searchParams.get('museumAudit') === '1' && <Suspense fallback={null}>
        <LazyMuseumAuditPanel isSceneOpen={isSceneOpen} containerRef={containerRef} />
      </Suspense>}
    </Container>
  );
}
