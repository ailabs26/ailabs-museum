import { IconBook2, IconBuildingBank, IconCube, IconRefresh } from '@tabler/icons-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { ActionIcon, Alert, Button, Container, NativeSelect, Stack, Text } from '@mantine/core';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { PublicReportModal } from '@/shared/components/feedback/PublicReportModal';
import { MuseumCatalogue } from '@/components/museum/MuseumCatalogue';
import { ExhibitDetailPanel } from '@/components/museum/ExhibitDetailPanel';
import { ZoomDialog, type ZoomDialogHandle } from '@/components/museum/ZoomDialog';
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
  const heightHelp = t('ui.hud.height-help', 'Giữ E hoặc Space để lên, Q để xuống. Bạn cũng có thể giữ nút nâng hoặc hạ góc nhìn.');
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
  // Bấm thẻ hay vào bằng đường dẫn (từ trang 2D sang) đều mở khung chi tiết nổi; chỉ nằm trong trang khi 3D của phòng bị lỗi.
  const [isZoomed, setIsZoomed] = useState(true);
  const zoomRef = useRef<ZoomDialogHandle>(null);
  const handleOpenScene = () => {
    setIsZoomed(false);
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
    // 3D của phòng đã lỗi: giữ chi tiết ngay trên trang (không mở khung modal) để lời nhắn và link đọc 2D vẫn dùng được.
    setIsZoomed(!isSceneOpen && failedRoomId !== detail.id);
    guided.tour.exit();
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    selectionTriggerRef.current = active?.closest('details[data-catalogue]')?.querySelector('summary') ?? active;
    containerRef.current?.querySelector('details[data-catalogue]')?.removeAttribute('open');
    const next = new URLSearchParams(searchParams);
    next.set('exhibit', id);
    setSearchParams(next, { replace: true });
  };
  // Chuyển hiện vật ngay trong khung xem riêng: khung vẫn mở, chỗ trả focus khi đóng vẫn là thẻ đã bấm lúc đầu.
  const handleSelectObject = (id: string) => {
    setStorySelection(null);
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
    setIsZoomed(false);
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
      // Khách chủ động thoát 3D: bỏ chọn hiện vật để trang 2D không còn treo khung chi tiết của lần xem trong 3D.
      if (searchParams.has('exhibit')) {
        const next = new URLSearchParams(searchParams);
        next.delete('exhibit');
        setSearchParams(next, { replace: true });
      }
      // The readable detail panel mounts on exit and focuses its title first.
      // Restore the user's opener after those panel effects have completed.
      const frame = requestAnimationFrame(() => startButtonRef.current?.focus({ preventScroll: true }));
      wasSceneOpenRef.current = isSceneOpen;
      return () => cancelAnimationFrame(frame);
    }
    wasSceneOpenRef.current = isSceneOpen;
  }, [isSceneOpen, failedRoomId, currentRoomId, searchParams, setSearchParams]);
  const handleSelectRoom = (slug: string) => {
    searchNavigation.cancel();
    setStorySelection(null);
    setIsZoomed(!isSceneOpen); // Bấm Back về đường dẫn có hiện vật cũng mở khung nổi; đổi phòng trong 3D thì không bật khung lúc thoát.
    guided.tour.exit();
    const next = new URLSearchParams(searchParams);
    next.set('room', slug);
    next.delete('exhibit');
    setSearchParams(next);
  };
  // Ảnh hiện vật đầu tiên (theo thứ tự trưng bày) hiện trong ô cửa của phòng đang chọn.
  const cover = displays.find((display) => display.image)?.image;
  const ordinaryRead2dHref = detail ? selectedDisplay
    ? `/collection/${encodeURIComponent(detail.slug)}/exhibits/${encodeURIComponent(selectedDisplay.id)}`
    : `/collection?${new URLSearchParams({ room: detail.slug })}` : '/collection';
  const read2dHref = guided.tour.status !== 'idle' ? guidedDetailHref ?? ordinaryRead2dHref : ordinaryRead2dHref;
  const sceneFallback = <SceneFallback read2dHref={read2dHref} onUnavailable={handleUnavailable}
    onRead2d={guided.tour.status !== 'idle' ? handleContinue2d : undefined} onRetry={handleRetry3d} retriesRemaining={2 - sceneAttempt} />;
  const isDetailZoomed = isZoomed && !isSceneOpen && !!selectedDisplay;
  const requestCloseDetail = () => { if (isDetailZoomed && zoomRef.current) zoomRef.current.close(); else handleCloseDetail(); };
  const handleRead2d = (event: ReactMouseEvent) => {
    if (guided.tour.status !== 'idle') guided.pause();
    if (!isDetailZoomed || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // Rời khung phóng to để sang trang chi tiết: bỏ hiện vật khỏi địa chỉ cũ, để khi quay lại không còn khung nào mở sẵn.
    const next = new URLSearchParams(searchParams);
    next.delete('exhibit');
    setSearchParams(next, { replace: true });
  };
  const detailPanel = selectedDisplay && detail && <ExhibitDetailPanel display={selectedDisplay} onClose={requestCloseDetail}
    onOpen3d={isDetailZoomed && failedRoomId !== detail.id ? handleOpenScene : undefined}
    objects={isDetailZoomed ? displays.filter((item) => item.model) : undefined} onSelectObject={handleSelectObject}
    story={story} onSelectHotspot={handleSelectHotspot} onCloseStory={handleCloseStory}
    detail2dHref={guidedTour2dDetailPath(detail.slug, selectedDisplay.id)}
    onRead2d={handleRead2d}
    onReport={selectedReportTarget ? () => setReportTarget(selectedReportTarget) : undefined} />;
  const catalogue = <MuseumCatalogue displays={displays} selectedId={selectedDisplay?.id ?? null} onSelect={handleSelectDisplay} />;
  const reportModal = reportTarget && <PublicReportModal key={`${reportTarget.exhibitId}:${reportTarget.reportedRevisionId}`}
    {...reportTarget} opened onClose={() => setReportTarget(null)} portalTarget={(isSceneOpen ? containerRef.current : zoomRef.current?.element) ?? undefined} />;
  return (
    <div className={classes.page} onKeyDown={(event) => {
      if (!isSceneOpen && !reportTarget && event.key === 'Escape' && selectedDisplay) {
        event.preventDefault();
        if (story) handleCloseStory(); else requestCloseDetail();
      }
    }}>
      <TourRoomPicker ref={headingRef} rooms={rooms.data ?? []} selectedSlug={selectedRoom ? selectedSlug ?? null : null}
        cover={cover} activeName={detail?.name} onSelect={(slug) => { if (slug !== selectedSlug) handleSelectRoom(slug); }}>
        {detail && failedRoomId !== detail.id && <Button ref={startButtonRef} className={classes.enter} size="lg"
          leftSection={<IconCube size={22} stroke={1.5} aria-hidden="true" />} onClick={handleOpenScene}>{t('ui.tour.open', 'Mở phòng 3D')}</Button>}
      </TourRoomPicker>
      <Container size={1440} className={classes.content}>
      <Stack gap="lg">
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
        <div className={classes.about} data-motion="reveal">
          <div>
            {detail.description && <Text className={classes.description}>{detail.description}</Text>}
            {/* Có mô hình: chỉ còn số hiện vật như một chú thích nhỏ (lời gợi ý "mở phòng 3D" đã có ở nút phía trên).
                Lấy phần trước dấu "·" của chuỗi đã dịch để mọi ngôn ngữ vẫn đúng. */}
            <Text className={classes.caption}>{displays.some(display => display.model)
              ? t('ui.tour.summary-models', '{count} hiện vật · Mở phòng 3D để khám phá mô hình hiện vật', { count: displays.length }).split(' · ')[0]
              : t('ui.tour.summary-shapes', '{count} hiện vật · Hình khối thay thế cho ảnh hoặc mô hình chưa khả dụng', { count: displays.length })}</Text>
          </div>
          <ActionIcon title={t('ui.collection.refresh', 'Làm mới')} variant="subtle" size={40} radius="xl" className={classes.refresh} aria-label={t('ui.collection.refresh', 'Làm mới')}
              disabled={rooms.isFetching || room.isFetching} onClick={() => void refresh()}>
              <IconRefresh size={18} stroke={1.5} aria-hidden="true" />
            </ActionIcon>
        </div>
        {exhibitLinkMessage && <Text role="status">{exhibitLinkMessage}</Text>}
        {room.isFetching && <Text role="status">{t('ui.tour.updating', 'Đang cập nhật phòng…')}</Text>}
        {failedRoomId === detail.id && <div className={classes.viewport}>{sceneFallback}</div>}
        <div className={`${classes.stage} ${selectedDisplay && !isSceneOpen && !isDetailZoomed ? classes.stageDetails : ''}`}>
          {!isSceneOpen && !isDetailZoomed && detailPanel}
          <div ref={catalogueContainerRef} style={{ height: isSceneOpen ? catalogueHeightRef.current : undefined }}>{!isSceneOpen && catalogue}</div>
        </div>
        <Text id={isSceneOpen ? undefined : 'museum-controls-help'} size="sm" c="dimmed" className={classes.help}>
          {t('ui.tour.controls-help', 'Giữ và kéo chuột hoặc vuốt để nhìn · Joystick trái để đi trên thiết bị cảm ứng. Chọn hiện vật để xem chi tiết. Khi chọn khung 3D: WASD di chuyển, Shift đi nhanh, mũi tên xoay, +/− đến gần/lùi xa, F tập trung hiện vật đã chọn, Home về ban đầu. Escape đóng chi tiết · Tab để rời khung.')}
          {' '}{heightHelp}
        </Text>
        </>}
      </Stack>
      </Container>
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
                <details name="tour-panels" data-catalogue className={classes.immersiveCatalogue}>
                  <summary title={t('ui.tour.catalogue-summary', 'Danh mục hiện vật')}><IconBook2 size={20} aria-hidden="true" />{t('ui.tour.catalogue-summary', 'Danh mục hiện vật')}</summary>
                  <div>
                  <Button m="sm" variant="default" disabled={rooms.isFetching || room.isFetching} onClick={() => void refresh()}>{t('ui.collection.refresh', 'Làm mới')}</Button>{catalogue}</div>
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
          <IconBuildingBank size={20} aria-hidden="true" />
          <NativeSelect title={t('ui.tour.room-select', 'Chọn phòng trưng bày')} aria-label={t('ui.tour.room-select', 'Chọn phòng trưng bày')} value={selectedSlug ?? ''}
            onChange={event => handleSelectRoom(event.currentTarget.value)} data={rooms.data?.map(item => ({ value: item.slug, label: item.name })) ?? []} />
        </div>
        <div className={`${classes.immersiveDetail} ${guided.camera.hasSession ? classes.guidedDetail : ''} ${story ? classes.storyDetail : ''}`}>{detailPanel}</div>
        <p id="museum-controls-help" className={classes.srOnly}>
          {t('ui.tour.controls-help-short', 'WASD di chuyển, kéo chuột hoặc vuốt để nhìn, F tập trung, Home đặt lại. Escape đóng chi tiết rồi thoát tham quan.')}
          {' '}{heightHelp}
        </p>
        {reportModal}
      </ImmersiveTour>}
      {isDetailZoomed && <ZoomDialog ref={zoomRef} label={t('ui.panel.aria', 'Chi tiết hiện vật')} onClosed={handleCloseDetail}
        getOrigin={() => selectionTriggerRef.current?.closest('li')?.querySelector('[data-zoom-origin]') ?? null}>{detailPanel}</ZoomDialog>}
      {!isSceneOpen && reportModal}
      {searchParams.get('museumAudit') === '1' && <Suspense fallback={null}>
        <LazyMuseumAuditPanel isSceneOpen={isSceneOpen} containerRef={containerRef} />
      </Suspense>}
    </div>
  );
}
