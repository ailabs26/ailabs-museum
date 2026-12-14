import { Canvas } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button, Group, Text } from '@mantine/core';
import { ACESFilmicToneMapping, PCFSoftShadowMap, SRGBColorSpace } from 'three';
import { MuseumRoom } from '@/components/museum/MuseumRoom';
import { ExhibitionDisplay } from '@/components/museum/ExhibitionDisplay';
import { GallerySlots } from '@/components/museum/GallerySlots';
import type { ExhibitRenderProps } from '@/components/museum/GallerySlotView';
import { getGalleryTheme } from '@/helpers/galleryTheme';
import { presentGallery } from '@/helpers/gallerySlots';
import { GALLERY_SLOT_TARGETS } from '@/helpers/galleryLighting';
import { MuseumLighting } from '@/components/museum/MuseumLighting';
import { MuseumControls, type CameraAction } from '@/components/museum/MuseumControls';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { SceneLifecycle } from '@/components/museum/SceneLifecycle';
import { INITIAL_CAMERA_POSITION, INITIAL_CAMERA_TARGET } from '@/helpers/museumCamera';
import classes from './MuseumScene.module.css';
import { createDisplayModels } from '@/helpers/displayModels';
import { useRoomModels } from '@/hooks/useRoomModels';
import { ModelLoadingStatus } from '@/components/museum/ModelLoadingStatus';
import { ArtifactHotspotControls } from '@/components/museum/ArtifactHotspotControls';
import { getArtifactFocusBounds, getHotspotWorldTarget } from '@/helpers/artifactHotspots';
import type { HotspotStorySelection, SelectHotspot } from '@/helpers/hotspotStory';
import type { ArtifactRenderState } from '@/components/museum/ArtifactModelBoundary';
import { reportModelFailure } from '@/helpers/modelDiagnostics';
import { createNavigationInput } from '@/helpers/museumNavigation';
import { NavigationGestures } from '@/helpers/navigationGestures';
import { NavigationHud, type NavigationMode } from '@/components/museum/NavigationHud';
import { SpatialMinimap, VisitorMarker } from '@/components/museum/SpatialMinimap';
import { ArtifactDock } from '@/components/museum/ArtifactDock';
import { PhotoCapture } from '@/components/museum/PhotoCapture';
import { downloadScenePhoto } from '@/helpers/scenePhoto';
import { notify } from '@/shared/components/feedback';
import { IconMapPin, IconCamera, IconFocus2, IconHome, IconAdjustmentsHorizontal, IconChevronDown, IconListSearch } from '@tabler/icons-react';
import { MuseumXr } from '@/components/museum/MuseumXr';
import type { XrSessionController, XrSnapshot } from '@/helpers/xrSession';
import type { WebglStatus } from '@/helpers/webglRecovery';
import { GallerySurfaces } from '@/components/museum/GallerySurfaces';
import { useMuseumQuality } from '@/hooks/useMuseumQuality';
import { usePublicT, type Translator } from '@/core/i18n/public-locale';
import type { GuidedCameraBinding } from '@/hooks/useGuidedCameraTour';
import type { ModelLodSet } from '@/helpers/modelLod';
import type { ExhibitSearchBinding } from '@/hooks/useExhibitSearchNavigation';
import { ExhibitSearchPanel } from '@/components/museum/ExhibitSearchPanel';
import { createExhibitSearchIndex, normalizeExhibitSearch, searchExhibits } from '@/helpers/exhibitSearch';

/** Thông báo VR sinh ở `xrSession` (không có React) bằng tiếng Việt: dịch lúc hiển thị. */
const XR_MESSAGES = [
  { key: 'ui.tour.xr.restarting', label: 'Đang khởi tạo lại phần hiển thị sau lỗi VR.' },
  { key: 'ui.tour.xr.enter-failed', label: 'Không thể vào VR. Bạn vẫn có thể tham quan 3D và thử lại.' },
  { key: 'ui.tour.xr.exit-failed', label: 'Hãy dùng nút thoát VR của thiết bị hoặc thử thoát lại.' },
] as const;

function xrMessage(message: string, t: Translator): string {
  const known = XR_MESSAGES.find((item) => item.label === message);
  return known ? t(known.key, known.label) : message;
}

export function MuseumScene({ displays: source, navigationDisplays: navigationSource = source, roomName, selectedId, onSelect, onClear, activeHotspotId, onSelectHotspot, hotspotRequest,
  fallback, immersive = false, onXrChange, guided, modelLodSets = [], search, roomSlug, wayfinding }: {
  displays: readonly MuseumDisplay[]; selectedId: string | null; onSelect: (id: string) => void; onClear: () => void;
  activeHotspotId?: string; onSelectHotspot?: SelectHotspot; hotspotRequest?: HotspotStorySelection;
  navigationDisplays?: readonly MuseumDisplay[];
  /** Tên phòng (đã theo ngôn ngữ của khách) cho biển trên vách trung tâm của Gallery Template. */
  roomName?: string;
  fallback: ReactNode;
  immersive?: boolean;
  onXrChange?: (snapshot: XrSnapshot, owner: XrSessionController | null) => void;
  guided?: GuidedCameraBinding;
  /** Test adapter until the reviewed backend source/variant publication relation exists. */
  modelLodSets?: readonly ModelLodSet[];
  search?: ExhibitSearchBinding; roomSlug?: string; wayfinding?: ReactNode;
}) {
  const t = usePublicT();
  const quality = useMuseumQuality();
  const theme = getGalleryTheme(roomSlug);
  const layout = useMemo(() => presentGallery(source, roomSlug), [source, roomSlug]);
  const { displays } = layout;
  // Localising titles must not restart camera motion.
  const navigationDisplays = useMemo(() => presentGallery(navigationSource, roomSlug).displays, [navigationSource, roomSlug]);
  const marker = useRef<SVGGElement>(null);
  const commandHandler = useRef<((action: CameraAction) => void) | null>(null);
  const [webglStatus, setWebglStatus] = useState<WebglStatus>('ready');
  const [xrOwner, setXrOwner] = useState<XrSessionController | null>(null);
  const [xrStatus, setXrStatus] = useState<XrSnapshot>({ capability: 'checking', phase: 'idle', message: '' });
  useEffect(() => { onXrChange?.(xrStatus, xrOwner); }, [onXrChange, xrStatus, xrOwner]);
  useEffect(() => () => {
    onXrChange?.({ capability: 'unavailable', phase: 'idle', message: '' }, null);
  }, [onXrChange]);
  const [xrHover, setXrHover] = useState<{ artifactId: string; hotspotId?: string } | null>(null);
  const handleXrHover = useCallback((artifactId: string | null, hotspotId?: string) => {
    setXrHover(artifactId ? { artifactId, hotspotId } : null);
  }, []);
  const [isRendererRestarting, setIsRendererRestarting] = useState(false);
  const [canvasEpoch, setCanvasEpoch] = useState(0);
  const rendererResets = useRef(0);
  const isWebInputEnabled = !isRendererRestarting && webglStatus === 'ready' && xrStatus.phase === 'idle';
  const [isCameraReady, setIsCameraReady] = useState(false);
  const isSearchAvailable = isWebInputEnabled && isCameraReady;
  const [isSearchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchIndex = useMemo(() => createExhibitSearchIndex(displays), [displays]);
  const searchResults = useMemo(() => searchExhibits(searchIndex, query), [searchIndex, query]);
  const searchMatchIds = useMemo(() => new Set(normalizeExhibitSearch(query) ? searchResults.map(display => display.id) : []), [query, searchResults]);
  const onSearchReady = search?.onReady;
  useEffect(() => {
    onSearchReady?.(isSearchAvailable);
    return () => onSearchReady?.(false);
  }, [onSearchReady, isSearchAvailable]);
  const handledHotspotFocus = useRef<HotspotStorySelection | null>(null);
  useEffect(() => {
    if (!isWebInputEnabled && hotspotRequest) handledHotspotFocus.current = hotspotRequest;
  }, [isWebInputEnabled, hotspotRequest]);
  const handleRendererReset = useCallback(() => {
    if (++rendererResets.current > 2) { setWebglStatus('failed'); return; }
    setIsRendererRestarting(true); setXrOwner(null);
    setXrStatus({ capability: 'checking', phase: 'idle', message: XR_MESSAGES[0].label });
  }, []);
  useEffect(() => {
    if (!isRendererRestarting) return;
    // R3F 8 disposes an unmounted root after 500 ms. Retire that renderer before
    // creating another; the room model owner above Canvas remains mounted.
    const timer = window.setTimeout(() => {
      setCanvasEpoch(epoch => epoch + 1); setWebglStatus('ready'); setIsRendererRestarting(false);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [isRendererRestarting]);
  const [renderStates, setRenderStates] = useState<Record<string, ArtifactRenderState>>({});
  const input = useMemo(createNavigationInput, []);
  const gestures = useMemo(() => new NavigationGestures(), []);
  const [mode, setMode] = useState<NavigationMode>('explore');
  const [isActive, setIsActive] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [hasTouch, setHasTouch] = useState(false);
  useEffect(() => { setHasTouch(navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches); }, []);
  const handleSceneSelect = (id: string) => { if (isWebInputEnabled && gestures.canSelect) onSelect(id); };
  const handleMarkerSelect = onSelectHotspot && ((exhibitId: string, hotspotId: string) => {
    if (isWebInputEnabled && gestures.canSelect) onSelectHotspot(exhibitId, hotspotId);
  });
  const { models, retry, selectLod, retainModel } = useRoomModels(displays, modelLodSets);
  // Two consumers of the same checksum may carry different authored orientations.
  const resolveModels = useMemo(createDisplayModels, []);
  const displayModels = useMemo(() => resolveModels(displays, models), [resolveModels, displays, models]);
  // Phòng legacy: đèn chiếu vào vị trí hiện vật thật thay vì 5 bục của template.
  const lightTargets = useMemo(() => layout.mode === 'slotted' ? GALLERY_SLOT_TARGETS
    : displays.filter(display => !display.isOutsideRoom).map(display => ({ id: display.id, position: display.position,
      targetY: display.presentation?.size ? display.presentation.baseY + display.presentation.size[1] / 2 : undefined,
      isHero: display.presentation?.mode ? !!display.presentation.isFocal : !!display.model || display.shape === 'torus' })), [layout, displays]);
  const selectedDisplay = displays.find((display) => display.id === selectedId);
  const navigationDisplay = navigationDisplays.find(display => display.id === selectedId);
  const selection = useMemo(() => ({ id: selectedId, issuedAt: performance.now() }), [selectedId]);
  const selectedModel = selectedDisplay?.model ? displayModels.get(selectedDisplay.id) : undefined;
  const selectedRenderState = renderStates[selectedDisplay?.id ?? ''];
  const selectedAsset = selectedModel?.status === 'ready' && !(selectedRenderState?.checksum === selectedDisplay?.model?.checksumSha256 && selectedRenderState?.failed) ? selectedModel.asset : undefined;
  const focusBounds = useMemo(() => navigationDisplay?.model ? getArtifactFocusBounds(navigationDisplay, selectedAsset?.normalization)
    : undefined, [navigationDisplay, selectedAsset]);
  const hotspotTarget = navigationDisplay && hotspotRequest
    ? getHotspotWorldTarget(navigationDisplay, hotspotRequest.hotspotId, selectedAsset?.normalization) ?? undefined
    : undefined;
  const guidedDisplay = navigationDisplays.find(display => display.id === guided?.request?.exhibitId);
  const searchDisplay = navigationDisplays.find(display => display.id === search?.request?.exhibitId);
  const searchModel = searchDisplay?.model ? displayModels.get(searchDisplay.id) : undefined;
  const searchRenderState = renderStates[searchDisplay?.id ?? ''];
  const searchAsset = searchModel?.status === 'ready' && !(searchRenderState?.checksum === searchDisplay?.model?.checksumSha256 && searchRenderState?.failed)
    ? searchModel.asset : undefined;
  const searchBounds = useMemo(() => searchDisplay?.model ? getArtifactFocusBounds(searchDisplay,
    searchAsset?.normalization) : undefined, [searchDisplay, searchAsset]);
  const guidedModel = guidedDisplay?.model ? displayModels.get(guidedDisplay.id) : undefined;
  const guidedBounds = useMemo(() => guidedDisplay?.model ? getArtifactFocusBounds(guidedDisplay,
    guidedModel?.status === 'ready' ? guidedModel.asset.normalization : undefined) : undefined, [guidedDisplay, guidedModel]);
  const onGuidedReady = guided?.onReady;
  const guidedRenderState = renderStates[guidedDisplay?.id ?? ''];
  const guidedModelFailed = guidedModel?.status === 'error'
    || !!(guidedDisplay?.model && guidedRenderState?.checksum === guidedDisplay.model.checksumSha256 && guidedRenderState.failed);
  useEffect(() => {
    onGuidedReady?.(isWebInputEnabled);
    return () => onGuidedReady?.(false);
  }, [onGuidedReady, isWebInputEnabled]);
  const handleWebglStatus = useCallback((status: WebglStatus) => setWebglStatus(status), []);
  const handleRenderError = (display: MuseumDisplay) => {
    const previous = renderStates[display.id];
    const attempts = previous?.checksum === display.model?.checksumSha256 ? previous.attempts : 0;
    setRenderStates(states => ({ ...states, [display.id]: { checksum: display.model!.checksumSha256, attempts, failed: true } }));
    reportModelFailure({ artifactId: display.id, roomId: display.roomId, attempt: attempts + 1, stage: 'render', category: 'render' });
  };
  const handleRetryRender = (id: string) => setRenderStates(states => {
    const state = states[id];
    return !state || !state.failed || state.attempts >= 3 ? states : { ...states, [id]: { ...state, failed: false, attempts: state.attempts + 1 } };
  });
  const getExhibitProps = (display: MuseumDisplay): ExhibitRenderProps => ({
    isSearchMatch: searchMatchIds.has(display.id), isSearchTarget: search?.targetId === display.id,
    lodSet: modelLodSets.find(set => set.sourceChecksumSha256 === display.model?.checksumSha256),
    isFocused: display.id === guided?.request?.exhibitId || display.id === search?.targetId, onLodChange: selectLod, onRetainModel: retainModel,
    isSelected: display.id === selectedId, onSelect: handleSceneSelect,
    activeHotspotId, onSelectHotspot: handleMarkerSelect,
    modelState: display.model ? displayModels.get(display.id) : undefined, renderAttempt: renderStates[display.id]?.attempts,
    hasRenderError: renderStates[display.id]?.checksum === display.model?.checksumSha256 && renderStates[display.id]?.failed,
    isXrHovered: xrHover?.artifactId === display.id, xrHoveredHotspotId: xrHover?.artifactId === display.id ? xrHover.hotspotId : undefined,
    onRenderError: () => handleRenderError(display),
  });
  const handleCommand = (action: CameraAction) => commandHandler.current?.(action);
  const captureRef = useRef<(() => string | null) | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const handlePhoto = async () => {
    setIsCapturing(true);
    try {
      // `<html lang>` theo ngôn ngữ khách (PublicLocaleProvider); ở trang xem trước admin là `vi`.
      const ok = await downloadScenePhoto(captureRef.current?.() ?? null, {
        caption: t('ui.tour.photo-caption', 'Ảnh kỷ niệm không gian 3D'), locale: document.documentElement.lang || 'vi',
      });
      if (ok) notify.success(t('ui.tour.photo-saved', 'Đã lưu ảnh kỷ niệm không gian 3D'), t('ui.notify.success', 'Thành công'));
      else notify.error(t('ui.tour.photo-failed', 'Chưa chụp được ảnh. Hãy thử lại sau khi khung 3D hiển thị xong.'), t('ui.notify.error', 'Lỗi'));
    } finally {
      setIsCapturing(false);
    }
  };
  if (webglStatus === 'failed') return fallback;
  return (
    <div className={`${classes.scene} ${immersive ? classes.immersive : ''}`} data-guided-session={guided?.hasSession || undefined} data-gallery-theme={theme.motif} data-gallery-layout={layout.mode} data-quality-tier={quality.tier} data-webgl-status={webglStatus} data-xr-phase={xrStatus.phase}>
    <div className={classes.canvasFrame}
      onPointerDownCapture={event => { gestures.start(event.pointerId, event.clientX, event.clientY); if (event.pointerType === 'touch') setHasTouch(true); }}
      onPointerMoveCapture={event => gestures.move(event.pointerId, event.clientX, event.clientY)}
      onPointerUpCapture={event => gestures.end(event.pointerId)}
      onPointerCancelCapture={() => gestures.cancel()}>
    {!isRendererRestarting && <Canvas key={canvasEpoch}
      frameloop="demand"
      dpr={[1, quality.dpr]}
      shadows={quality.shadowSize ? { type: PCFSoftShadowMap } : false}
      camera={{ position: INITIAL_CAMERA_POSITION, fov: 60, near: 0.1, far: 56 }}
      gl={{ antialias: true, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: true, outputColorSpace: SRGBColorSpace, toneMapping: ACESFilmicToneMapping, toneMappingExposure: .96 }}
      // R3F mounts this inside <canvas> even when WebGL works; no failure callbacks here.
      fallback={t('ui.tour.canvas-fallback', 'Trình duyệt không hiển thị được canvas. Nội dung hiện vật vẫn có trong danh mục bên dưới.')}
      onPointerMissed={(event) => { if (isWebInputEnabled && event.type === 'click' && gestures.canSelect) onClear(); }}
      onCreated={({ camera }) => camera.lookAt(...INITIAL_CAMERA_TARGET)}
    >
      <color attach="background" args={['#eee9df']} />
      <MuseumLighting theme={theme} shadowSize={quality.shadowSize} isRecovering={webglStatus === 'recovering'} tier={quality.tier} targets={lightTargets} />
      <SceneLifecycle onStatus={handleWebglStatus} auditWorkload={new URLSearchParams(window.location.search).get('museumAudit') === '1' ? { roomId: displays[0]?.roomId ?? 'empty', exhibits: displays.length,
        visibleExhibits: displays.filter(display => !display.isOutsideRoom).length,
        expectedGlb: displays.filter(display => display.model && !display.isOutsideRoom).length,
        expectedGlbAssets: new Set(displays.flatMap(display => display.model && !display.isOutsideRoom ? [display.model.checksumSha256] : [])).size,
        readyGlbAssets: Object.values(models).filter(model => model.status === 'ready').length,
        failedGlbAssets: Object.values(models).filter(model => model.status === 'error').length,
        failedGlbRenders: displays.filter(display => display.model && renderStates[display.id]?.checksum === display.model.checksumSha256 && renderStates[display.id]?.failed).length,
        tier: quality.tier, dprCap: quality.dpr, shadowSize: quality.shadowSize, anisotropy: quality.anisotropy } : undefined} />
      <MuseumXr available={webglStatus === 'ready'} displays={displays} selectedId={selectedId} onSelect={onSelect}
        activeHotspotId={activeHotspotId} onSelectHotspot={onSelectHotspot} onController={setXrOwner} onStatus={setXrStatus}
        onHover={handleXrHover} onRendererReset={handleRendererReset} />
      <PhotoCapture bind={(fn) => { captureRef.current = fn; }} />
      <MuseumControls enabled={isWebInputEnabled} commandHandler={commandHandler} selectionIssuedAt={selection.issuedAt} selectedDisplay={navigationDisplay} focusBounds={focusBounds}
        search={search} searchBounds={searchBounds} onReady={setIsCameraReady}
        activeHotspotId={activeHotspotId} hotspotRequest={hotspotRequest} hotspotTarget={hotspotTarget} handledHotspotFocus={handledHotspotFocus}
        displays={navigationDisplays} input={input} gestures={gestures} onModeChange={setMode} onActiveChange={setIsActive} guided={guided} guidedBounds={guidedBounds} guidedModelFailed={guidedModelFailed} />
      <VisitorMarker marker={marker} />
      <GallerySurfaces theme={theme} anisotropy={quality.anisotropy}>
      <MuseumRoom roomName={roomName} displays={displays} low={quality.tier === 'low'} hasHeroHalo={layout.mode === 'slotted'} />
      {layout.mode === 'slotted' ? <GallerySlots slots={layout.slots} getExhibitProps={getExhibitProps} />
        : displays.filter((display) => !display.isOutsideRoom).map((display) => <ExhibitionDisplay key={display.id} display={display} {...getExhibitProps(display)} />)}
      </GallerySurfaces>
    </Canvas>}
    {isRendererRestarting && <div className={classes.recovering} role="status">{t('ui.tour.xr.restarting', 'Đang khởi tạo lại phần hiển thị sau lỗi VR.')}</div>}
    {webglStatus !== 'ready' && <div className={classes.recovering} role="status">{t('ui.tour.recovering', 'Đang khôi phục không gian 3D. Bạn có thể tiếp tục đọc danh mục.')}</div>}
    {isWebInputEnabled && <NavigationHud input={input} mode={mode} isActive={isActive} hasTouch={hasTouch} immersive={immersive} onCommand={handleCommand} />}
    {isWebInputEnabled && <SpatialMinimap marker={marker} slots={layout.mode === 'slotted' ? layout.slots : []} displays={displays} selectedId={selectedId} onSelect={onSelect} searchMatchIds={searchMatchIds} searchTargetId={search?.targetId} />}
    {isWebInputEnabled && <ArtifactDock displays={displays} selectedId={selectedId} onSelect={onSelect} onFocus={() => handleCommand('focus')} />}
    </div>
    <Group className={classes.toolbar} gap="xs" aria-label={t('ui.tour.view-controls', 'Điều khiển góc nhìn')}>
      <Button variant="default" aria-label={t('ui.tour.reset-view', 'Góc nhìn ban đầu')} title={t('ui.tour.reset-view-title', 'Góc nhìn ban đầu (Home)')} disabled={!isWebInputEnabled} onClick={() => handleCommand('reset')}>
        <IconHome size={18} aria-hidden="true" />{!immersive && t('ui.tour.reset-view', 'Góc nhìn ban đầu')}
      </Button>
      <Button variant="default" aria-label={t('ui.tour.focus', 'Tập trung hiện vật')} title={t('ui.tour.focus-title', 'Tập trung hiện vật (F)')} disabled={!isWebInputEnabled || !selectedDisplay || selectedDisplay.isOutsideRoom} onClick={() => handleCommand('focus')}>
        <IconFocus2 size={18} aria-hidden="true" />{!immersive && t('ui.tour.focus', 'Tập trung hiện vật')}
      </Button>
      <Button variant="default" aria-label={t('ui.tour.photo', 'Chụp ảnh')} title={t('ui.tour.photo', 'Chụp ảnh')} disabled={!isWebInputEnabled || isCapturing}
        loading={isCapturing} onClick={() => void handlePhoto()}><IconCamera size={18} aria-hidden="true" />{!immersive && t('ui.tour.photo', 'Chụp ảnh')}</Button>
      <details className={classes.moreControls}><summary aria-label={t('ui.tour.more-controls', 'Thêm điều khiển')} title={t('ui.tour.more-controls', 'Thêm điều khiển')}><IconAdjustmentsHorizontal size={18} aria-hidden="true" /></summary>
        <div>
          <Button variant="default" disabled={!isWebInputEnabled} onClick={() => handleCommand('in')}>{t('ui.tour.closer', 'Đến gần')}</Button>
          <Button variant="default" disabled={!isWebInputEnabled} onClick={() => handleCommand('out')}>{t('ui.tour.back', 'Lùi xa')}</Button>
          <Button variant="default" disabled={!isWebInputEnabled} onClick={() => handleCommand('elevateUp')}>{t('ui.tour.elevate-up', 'Lên cao')}</Button>
          <Button variant="default" disabled={!isWebInputEnabled} onClick={() => handleCommand('elevateDown')}>{t('ui.tour.elevate-down', 'Hạ thấp')}</Button>
          <Button variant="default" disabled={!isWebInputEnabled} onClick={() => handleCommand('resetHeight')}>{t('ui.tour.reset-height', 'Về tầm mắt')}</Button>
          <Text size="xs">{xrStatus.capability === 'checking' ? t('ui.tour.xr.checking', 'Đang kiểm tra VR…')
            : xrStatus.capability === 'unavailable' ? t('ui.tour.xr.unavailable', 'VR không khả dụng trong trình duyệt hoặc thiết bị này. Bạn vẫn có thể tham quan 3D.') : ''}</Text>
        </div>
      </details>
      {xrStatus.capability === 'ready' && xrStatus.phase === 'idle' && <Button disabled={webglStatus !== 'ready' || !xrOwner} onClick={() => {
        guided?.onManual(); input.stop();
        onXrChange?.({ ...xrStatus, phase: 'requesting' }, xrOwner); void xrOwner?.enter();
      }}>Enter VR</Button>}
      {xrStatus.phase === 'requesting' && <Button disabled>{t('ui.tour.xr.entering', 'Đang vào VR…')}</Button>}
      {(xrStatus.phase === 'active' || xrStatus.phase === 'ending') && <Button disabled={xrStatus.phase === 'ending'} onClick={() => { void xrOwner?.exit(); }}>Exit VR</Button>}
    </Group>
    {xrStatus.message && <Text className={classes.xrFeedback} size="xs" role="status">{xrMessage(xrStatus.message, t)}</Text>}
    {displays.some(display => !display.model) && <p className={classes.illustrationNote}>{t('ui.tour.shapes-note', 'Hình khối minh họa cho hiện vật chưa có mô hình')}</p>}
    <div className={immersive ? classes.wayfinding : undefined} data-tools-open={toolsOpen} id="museum-wayfinding-tools" onClickCapture={event => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest('summary, [data-status="idle"] button')) setSearchOpen(false);
      if (event.target.closest('[data-exhibit-search] > button, [data-status="idle"] button')) {
        event.currentTarget.querySelectorAll('details[open]').forEach(menu => menu.removeAttribute('open'));
      }
    }}>
    {/* Mobile only (CSS): the tool panels would cover the scene, so they start collapsed. */}
    {immersive && <button type="button" className={classes.toolsToggle} aria-expanded={toolsOpen} aria-controls="museum-wayfinding-tools"
      aria-label={t('ui.tour.tools-toggle', 'Công cụ tham quan')} title={t('ui.tour.tools-toggle', 'Công cụ tham quan')}
      onClick={() => setToolsOpen(open => !open)}>
      <IconListSearch size={18} aria-hidden="true" />
      <IconChevronDown size={16} aria-hidden="true" className={classes.toolsChevron} />
    </button>}
    {isSearchAvailable && search && roomSlug && <ExhibitSearchPanel isOpen={isSearchOpen} setIsOpen={setSearchOpen} query={query} onQueryChange={value => {
      setQuery(value); if (!normalizeExhibitSearch(value)) search.onCancel();
    }} results={searchResults} roomSlug={roomSlug} navigation={search} activeHotspotId={activeHotspotId} />}
    {wayfinding}
    <details name="tour-panels" data-hotspots className={classes.hotspotMenu}>
      <summary title={t('ui.tour.hotspots-summary', 'Điểm tương tác')}><IconMapPin size={20} aria-hidden="true" />{t('ui.tour.hotspots-summary', 'Điểm tương tác')}</summary>
      <ArtifactHotspotControls displays={displays} selectedId={selectedId} onSelect={onSelect}
        activeHotspotId={activeHotspotId} onSelectHotspot={onSelectHotspot} />
    </details>
    </div>
    <div data-model-status className={classes.modelStatus}><ModelLoadingStatus displays={displays} models={displayModels} onRetry={retry} renderStates={renderStates} onRetryRender={handleRetryRender} /></div>
    </div>
  );
}
