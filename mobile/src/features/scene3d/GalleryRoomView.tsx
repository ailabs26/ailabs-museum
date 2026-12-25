import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Canvas, useThree } from '@react-three/fiber/native';
import { useOptionalToast } from '@/components/feedback/ToastProvider';
import { Stack } from '@/components/ui';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { useT } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { useTheme, VitrineTone } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSelectionFeedback } from '@/hooks/useSelectionFeedback';
import { saveArReturnState } from '@/features/ar/arReturnState';
import { GuidedTourBar } from '@/features/tour/GuidedTourBar';
import { GuidedTourProvider } from '@/features/tour/GuidedTourProvider';
import { useGuidedCameraTour } from '@/features/tour/useGuidedCameraTour';
import { Scene3DErrorBoundary } from './Scene3DErrorBoundary';
import { AdaptiveFpsMonitor } from './AdaptiveFpsMonitor';
import { sharedGlbCache } from './glbCache';
import { configureExpoGlContext } from './glbLoader';
import { GalleryRoomDisplays3D } from './GalleryRoomComponents';
import { GalleryPrintContext, GalleryPrints, useGalleryPrints } from './GalleryPrints';
import { GallerySurfaces } from './GallerySurfaces';
import { getRenderScale } from './performanceTier';
import { RoomDrawnSignal } from './RoomDrawnSignal';
import { MuseumLighting } from './MuseumLighting';
import { MuseumRoom } from './MuseumRoom';
import { getGalleryTheme } from './galleryTheme';
import { presentGallery } from './galleryPresentation';
import { HotspotStoryPanel } from './HotspotStoryPanel';
import { getArtifactFocusBounds, getHotspotWorldTarget } from './artifactHotspots';
import { pickGalleryTarget, type GalleryPickTarget } from './galleryPicking';
import { createGalleryAlphaProbe, GalleryRenderer } from './galleryAlphaProbe';
import { resolveHotspotStory, type HotspotStorySelection, type SelectHotspot } from './hotspotStory';
import type { MuseumDisplay } from './museumTypes';
import { RoomNavigatorSheet } from './RoomNavigatorSheet';
import { useSceneQuality } from './useSceneQuality';
import {
  INITIAL_CAMERA_POSITION,
  INITIAL_CAMERA_TARGET,
  NavigationGestures,
  createNavigationInput,
  type CameraAction,
} from './museumNavigation';
import {
  TouchCameraController,
  type FocusExhibitRequest,
  type FocusHotspotRequest,
} from './TouchCameraController';
import { getFlightColliders, getGalleryColliders, moveWithCollisions } from './museumCollision';
import { VrOverlay } from '@/features/vr/VrOverlay';
import { VrRig } from '@/features/vr/VrRig';
import { VrSession } from '@/features/vr/VrSession';
import { getVrOptics, screenFromDp } from '@/features/vr/vrOptics';
import { isFeatureEnabled } from '@/config/env';
import { TouchNavigationHud } from './TouchNavigationHud';
import {
  getReadyDisplayAsset,
  RoomModelManager,
  type RoomModelManagerOptions,
  type RoomModelState,
} from './roomModelManager';

export interface GalleryRoomViewProps {
  roomId?: string;
  roomSlug?: string;
  roomName: string;
  displays: readonly MuseumDisplay[];
  managerOptions?: RoomModelManagerOptions;
  /** Cho phép mở thẳng danh sách 2D (accessibility fallback). */
  initialMode?: '3d' | '2d';
  /** Khôi phục hiện vật & hotspot đang chọn khi quay lại từ AR hoặc deep link (MOB-E9-04). */
  initialExhibitId?: string | null;
  initialHotspotId?: string;
  /** A native route may blur while this gallery and its Canvas stay mounted. */
  sceneActive?: boolean;
  onSelectExhibit?: (exhibit: MuseumDisplay) => void;
  /** Phát khi visitor chọn một hotspot authored hợp lệ. */
  onHotspotSelected?: (selection: HotspotStorySelection) => void;
  onOpenAr?: (exhibit: MuseumDisplay) => void;
  /** Mở trang chi tiết của hiện vật đang chọn từ dock. */
  onOpenDetail?: (exhibit: MuseumDisplay) => void;
  /** Màn chiếm trọn màn hình (ẩn header Stack): hiện nút Quay lại trên thanh kính. */
  onBack?: () => void;
  /** Các phòng khác để đổi ngay trong màn 3D. */
  rooms?: readonly { slug: string; name: string }[];
  onSwitchRoom?: (slug: string) => void;
}

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
const EMPTY_MODEL_STATES: ReadonlyMap<string, RoomModelState> = new Map();

interface GalleryModelContext {
  roomId?: string;
  displays: readonly MuseumDisplay[];
  managerOptions?: RoomModelManagerOptions;
  maxConcurrent: number;
}

type GalleryFocusIntent = FocusExhibitRequest | {
  selection: HotspotStorySelection;
  modelContext: GalleryModelContext;
  manualInputVersion: number;
};

type PickAt = (x: number, y: number) => GalleryPickTarget | undefined;

function GalleryTouchPicker({ pickAt, renderScale }: { pickAt: MutableRefObject<PickAt | null>; renderScale: number }) {
  const { camera, gl, scene, size } = useThree();
  useLayoutEffect(() => {
    const alphaProbe =
      gl instanceof GalleryRenderer
        ? createGalleryAlphaProbe(gl, gl.renderOffscreen, camera)
        : undefined;
    pickAt.current = (x, y) => pickGalleryTarget(scene, camera, size, x * renderScale, y * renderScale, alphaProbe?.test);
    return () => {
      pickAt.current = null;
      alphaProbe?.dispose();
    };
  }, [camera, gl, scene, size, pickAt, renderScale]);
  return null;
}

/**
 * Màn hình tham quan phòng 3D với nhiều hiện vật đặt đúng theo Gallery Slots (MOB-E6-04),
 * điều khiển cảm ứng + va chạm (MOB-E6-05/06) và tự điều chỉnh chất lượng theo thiết bị (MOB-E6-08).
 */
export function GalleryRoomView(props: GalleryRoomViewProps) {
  return (
    <VitrineTone>
      <GuidedTourProvider>
        <GalleryRoomContent {...props} />
      </GuidedTourProvider>
    </VitrineTone>
  );
}

function GalleryRoomContent({
  roomId,
  roomSlug,
  roomName,
  displays: source,
  managerOptions,
  initialMode = '3d',
  initialExhibitId,
  initialHotspotId,
  sceneActive = true,
  onSelectExhibit,
  onHotspotSelected,
  onOpenAr,
  onOpenDetail,
  onBack,
  rooms,
  onSwitchRoom,
}: GalleryRoomViewProps) {
  const layout = useMemo(() => presentGallery(source, roomSlug), [source, roomSlug]);
  const { displays } = layout;
  const galleryTheme = getGalleryTheme(roomSlug);
  const { prints, publish } = useGalleryPrints();
  const [roomDrawn, setRoomDrawn] = useState(false);
  const theme = useTheme();
  const catalogue = useCatalogueTheme();
  const t = useT();
  const insets = useContext(SafeAreaInsetsContext) ?? NO_INSETS;
  const { width, height } = useWindowDimensions();
  const dockBottom = insets.bottom + DOCK_GAP;
  const [dockHeight, setDockHeight] = useState(0);
  const [stageHeight, setStageHeight] = useState(0);
  const [topHeight, setTopHeight] = useState(0);
  const toast = useOptionalToast();
  const reducedMotion = useReducedMotion();
  const selectionFeedback = useSelectionFeedback();
  const quality = useSceneQuality(reducedMotion);
  const renderScale = getRenderScale(quality.profile);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>(initialMode);
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [vrSession, setVrSession] = useState<VrSession | null>(null);
  const [vrHoldSide, setVrHoldSide] = useState<1 | -1>(1);
  const [vrCardVisible, setVrCardVisible] = useState(false);
  const [glFallbackNotice, setGlFallbackNotice] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (initialExhibitId === null) return null;
    return initialExhibitId && displays.some((item) => item.id === initialExhibitId)
      ? initialExhibitId
      : (displays[0]?.id ?? null);
  });
  const [hotspotSelection, setHotspotSelection] = useState<HotspotStorySelection | null>(() => {
    if (!roomId || !initialExhibitId || !initialHotspotId) return null;
    const display = displays.find((item) => item.id === initialExhibitId);
    if (!display) return null;
    const candidate: HotspotStorySelection = {
      roomId,
      exhibitId: initialExhibitId,
      hotspotId: initialHotspotId,
      issuedAt: 0,
    };
    return resolveHotspotStory(candidate, display) ? candidate : null;
  });
  useEffect(() => {
    if (sceneActive) sharedGlbCache.setMaxBytes(quality.profile.maxCacheBytes);
  }, [sceneActive, quality.profile.maxCacheBytes]);

  const maxConcurrent = quality.profile.maxConcurrentGlbLoads;
  const modelContext = useMemo<GalleryModelContext>(
    () => ({ roomId, displays, managerOptions, maxConcurrent }),
    [roomId, displays, managerOptions, maxConcurrent],
  );
  const [modelSnapshot, setModelSnapshot] = useState<{
    context: GalleryModelContext;
    states: ReadonlyMap<string, RoomModelState>;
  }>();
  // A refetch can render a new revision before its model manager effect starts.
  const modelStates =
    modelSnapshot?.context === modelContext ? modelSnapshot.states : EMPTY_MODEL_STATES;

  useEffect(() => {
    setSelectedId((current) => {
      if (current === null && initialExhibitId === null) return null;
      return displays.some((item) => item.id === current) ? current : displays[0]?.id ?? null;
    });
  }, [displays, initialExhibitId]);

  const navInput = useMemo(() => createNavigationInput(), []);
  const navGestures = useMemo(() => new NavigationGestures(), []);
  const commandHandlerRef = useRef<((action: CameraAction) => void) | null>(null);
  const pickAt = useRef<PickAt | null>(null);

  const handleCameraAction = useCallback((action: CameraAction) => {
    commandHandlerRef.current?.(action);
  }, []);

  const colliders = useMemo(() => getFlightColliders(displays), [displays]);
  const modelBounds = useMemo(() => {
    const bounds = new Map<string, ReturnType<typeof getArtifactFocusBounds>>();
    for (const display of displays) {
      const asset = getReadyDisplayAsset(display, modelStates.get(display.id));
      if (asset) bounds.set(display.id, getArtifactFocusBounds(display, asset.normalization));
    }
    return bounds;
  }, [displays, modelStates]);
  const [focusIntent, setFocusIntent] = useState<GalleryFocusIntent | null>(null);
  const selectedDisplay = useMemo(
    () => displays.find((item) => item.id === selectedId) ?? null,
    [displays, selectedId],
  );
  const story =
    hotspotSelection?.roomId === roomId
      ? resolveHotspotStory(hotspotSelection, selectedDisplay ?? undefined)
      : null;
  const activeHotspotSelection = story ? hotspotSelection : null;
  const requestedHotspot =
    focusIntent && 'selection' in focusIntent &&
    focusIntent.modelContext === modelContext && focusIntent.selection === activeHotspotSelection
      ? focusIntent
      : null;
  const modelState = requestedHotspot ? modelStates.get(requestedHotspot.selection.exhibitId) : undefined;
  const modelStatus = modelState?.status;
  const normalization = selectedDisplay
    ? getReadyDisplayAsset(selectedDisplay, modelState)?.normalization
    : undefined;
  const authoredPosition = story?.hotspot.position;
  const hotspotRequest = useMemo<FocusHotspotRequest | null>(() => {
    if (!sceneActive || viewMode !== '3d' || !requestedHotspot || !selectedDisplay) return null;

    const { selection, manualInputVersion } = requestedHotspot;
    const request = { kind: 'hotspot' as const, selection, manualInputVersion };
    if (!authoredPosition || selectedDisplay.isOutsideRoom) {
      return { ...request, geometry: 'unavailable' };
    }
    if (selectedDisplay.model && !normalization) {
      return { ...request, geometry: !modelStatus || modelStatus === 'loading' ? null : 'unavailable' };
    }

    const exhibit = selectedDisplay;
    const target = getHotspotWorldTarget(exhibit, selection.hotspotId, normalization);
    return {
      ...request,
      geometry: target ? {
        exhibit,
        displays,
        target,
        bounds: normalization ? getArtifactFocusBounds(exhibit, normalization) : undefined,
      } : 'unavailable',
    };
  }, [sceneActive, viewMode, requestedHotspot, selectedDisplay, authoredPosition, modelStatus, normalization, displays]);
  const focusRequest = sceneActive && viewMode === '3d'
    ? hotspotRequest ?? (focusIntent && !('selection' in focusIntent) ? focusIntent : null)
    : null;

  const clearHotspotFocus = useCallback(() => {
    setFocusIntent((current) => current && 'selection' in current ? null : current);
  }, []);

  useEffect(() => {
    if (hotspotSelection && !activeHotspotSelection) {
      setHotspotSelection((current) => (current === hotspotSelection ? null : current));
    }
    if (focusIntent && 'selection' in focusIntent && !requestedHotspot) {
      setFocusIntent((current) => (current === focusIntent ? null : current));
    }
  }, [hotspotSelection, activeHotspotSelection, focusIntent, requestedHotspot]);

  useLayoutEffect(() => {
    if (!sceneActive) {
      navInput.stop();
      setFocusIntent(null);
    }
  }, [navInput, sceneActive]);

  useEffect(() => {
    const manager = new RoomModelManager({
      maxConcurrent: modelContext.maxConcurrent,
      ...modelContext.managerOptions,
    });
    void manager.loadRoomDisplays(modelContext.displays, (nextStates) => {
      setModelSnapshot({ context: modelContext, states: nextStates });
    });
    return () => {
      manager.dispose();
    };
  }, [modelContext]);

  const commitSelection = useCallback(
    (display: MuseumDisplay, hotspot: HotspotStorySelection | null, options?: { silent?: boolean }) => {
      setSelectedId(display.id);
      setHotspotSelection(hotspot);
      // Detail and AR routes keep the source coordinates supplied by the CMS.
      onSelectExhibit?.(source.find(item => item.id === display.id)!);
      if (hotspot) {
        if (!options?.silent) selectionFeedback();
        onHotspotSelected?.(hotspot);
      }
    },
    [onHotspotSelected, onSelectExhibit, selectionFeedback, source],
  );

  const tourRoom = useMemo(
    () =>
      roomId
        ? {
            id: roomId,
            slug: roomSlug ?? roomId,
            exhibits: displays.map((item) => ({
              id: item.id,
              displayOrder: item.displayOrder,
            })),
          }
        : undefined,
    [roomId, roomSlug, displays],
  );

  const handleTourSelect = useCallback(
    (exhibitId: string) => {
      const display = displays.find((item) => item.id === exhibitId);
      if (display) {
        clearHotspotFocus();
        commitSelection(display, null, { silent: true });
      }
    },
    [clearHotspotFocus, commitSelection, displays],
  );

  const guidedTour = useGuidedCameraTour(tourRoom, sceneActive && viewMode === '3d', handleTourSelect);

  const handleSelectById = (exhibitId: string) => {
    const display = displays.find((item) => item.id === exhibitId);
    if (display) {
      if (guidedTour.tour.status === 'running') guidedTour.pause();
      clearHotspotFocus();
      commitSelection(display, null);
    }
  };

  // Chọn từ sơ đồ hoặc ô tìm: chọn hiện vật rồi đưa camera tới gần.
  const handleNavigateTo = (exhibitId: string) => {
    const exhibit = displays.find((item) => item.id === exhibitId);
    if (!exhibit) return;
    handleSelectById(exhibitId);
    if (sceneActive && viewMode === '3d') setFocusIntent({ exhibit, displays, issuedAt: Date.now() });
  };

  const handleSelectHotspot: SelectHotspot = (exhibitId, hotspotId) => {
    const display = displays.find((item) => item.id === exhibitId);
    if (!roomId || !display) {
      clearHotspotFocus();
      return;
    }
    const selection = { roomId, exhibitId, hotspotId, issuedAt: Date.now() };
    if (!resolveHotspotStory(selection, display)) {
      clearHotspotFocus();
      return;
    }

    if (guidedTour.tour.status === 'running') guidedTour.pause();
    const sameHotspot = activeHotspotSelection?.exhibitId === exhibitId && story?.hotspot.id === hotspotId;
    if (sceneActive && viewMode === '3d') {
      setFocusIntent({ selection, modelContext, manualInputVersion: navInput.manualInputVersion });
      // An explicit reselect can resume focus after manual cancellation without repeating analytics.
      if (sameHotspot) {
        setHotspotSelection(selection);
        selectionFeedback();
      }
    }
    if (!sameHotspot) commitSelection(display, selection);
  };

  const handleCloseStory = () => {
    clearHotspotFocus();
    setHotspotSelection(null);
  };

  const switchTo2D = useCallback(() => {
    setFocusIntent(null);
    setViewMode('2d');
  }, []);

  const handleGlError = useCallback(() => {
    clearHotspotFocus();
    setGlFallbackNotice(true);
    switchTo2D();
    toast?.show(t('ui.mobile.room.gl-unsupported', 'Thiết bị không hỗ trợ 3D, đang hiển thị danh sách'), 'info');
  }, [clearHotspotFocus, switchTo2D, t, toast]);

  const modelDisplays = useMemo(() => displays.filter((item) => Boolean(item.model)), [displays]);
  const allGlbFailed =
    modelDisplays.length > 0 &&
    modelDisplays.every((item) => modelStates.get(item.id)?.status === 'error');

  const handleViewportTap = (x: number, y: number) => {
    const target = pickAt.current?.(x, y);
    if (!target) return;
    if (target.hotspotId === undefined) handleSelectById(target.exhibitId);
    else handleSelectHotspot(target.exhibitId, target.hotspotId);
  };

  const qualityName = quality.mode === 'auto'
    ? t('ui.mobile.settings.quality-auto', 'Tự động')
    : quality.mode === 'high' ? t('ui.mobile.settings.quality-high', 'Cao')
      : quality.mode === 'balanced' ? t('ui.mobile.settings.quality-balanced', 'Trung bình')
        : t('ui.mobile.settings.quality-low', 'Thấp');
  const immersive = viewMode === '3d';

  // Rời màn hình hoặc chuyển sang 2D thì phiên VR kết thúc, quay lại phải bấm vào lại.
  const vrActive = vrSession !== null && immersive && sceneActive;
  if (vrSession && !vrActive) setVrSession(null);
  const vrOptics = useMemo(() => getVrOptics(screenFromDp(width, height)), [width, height]);
  const walkColliders = useMemo(() => getGalleryColliders(displays), [displays]);
  const hideVrCard = useCallback(() => setVrCardVisible(false), []);
  const exitVr = useCallback(() => setVrSession(null), []);
  const enterVr = () => {
    guidedTour.pause();
    navInput.stop();
    setFocusIntent(null);
    setNavigatorOpen(false);
    setVrHoldSide(1);
    setVrCardVisible(false);
    setVrSession(new VrSession());
  };
  // Trong VR chỉ hiện nội dung, không bay camera: chuyển động không do đầu người xem gây chóng mặt.
  const handleVrSelect = (exhibitId: string, hotspotId?: string) => {
    const display = displays.find((item) => item.id === exhibitId);
    if (!display) return;
    const selection = roomId && hotspotId ? { roomId, exhibitId, hotspotId, issuedAt: Date.now() } : null;
    commitSelection(display, selection && resolveHotspotStory(selection, display) ? selection : null);
    setVrCardVisible(true);
  };
  const ink = immersive ? catalogue.ink : theme.colors.text;
  const muted = immersive ? catalogue.muted : theme.colors.textMuted;

  const pillButton = (primary: boolean) => [
    styles.pillBtn,
    primary
      ? { backgroundColor: catalogue.action, borderColor: catalogue.action }
      : { backgroundColor: 'transparent', borderColor: catalogue.hairline },
  ];
  const pillText = (primary: boolean) => [catalogue.type.label, styles.pillText, { color: primary ? catalogue.onAction : catalogue.ink }];

  const selectedSource = source.find(item => item.id === selectedId);
  const exhibitActions = selectedSource && selectedDisplay && (onOpenDetail || onOpenAr || viewMode === '3d') ? (
    <>
      {onOpenDetail ? (
        <Pressable
          testID="gallery-open-detail"
          accessibilityRole="button"
          accessibilityLabel={t('ui.mobile.room.details-label', 'Xem chi tiết {name}', { name: selectedDisplay.title })}
          onPress={() => onOpenDetail(selectedSource)}
          style={pillButton(false)}
        >
          <Text style={pillText(false)}>{t('ui.mobile.room.details', 'Chi tiết')}</Text>
        </Pressable>
      ) : null}
      {onOpenAr ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('ui.mobile.room.ar-label', 'Xem {name} trong AR', { name: selectedDisplay.title })}
          onPress={() => {
            if (roomSlug) {
              saveArReturnState({
                roomSlug,
                exhibitId: selectedDisplay.id,
                hotspotId: activeHotspotSelection?.hotspotId,
                viewMode,
              });
            }
            onOpenAr(selectedSource);
          }}
          style={pillButton(viewMode !== '3d')}
        >
          <Text style={pillText(viewMode !== '3d')}>{t('ui.mobile.room.ar', 'Xem AR')}</Text>
        </Pressable>
      ) : null}
      {viewMode === '3d' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('ui.mobile.room.approach-label', 'Di chuyển camera tới gần {name}', { name: selectedDisplay.title })}
          onPress={() => {
            if (guidedTour.tour.status === 'running') guidedTour.pause();
            setFocusIntent({ exhibit: selectedDisplay, displays, issuedAt: Date.now() });
          }}
          style={pillButton(true)}
        >
          <Text style={pillText(true)}>{t('ui.mobile.room.approach', 'Đến gần')}</Text>
        </Pressable>
      ) : null}
    </>
  ) : null;

  // Thanh kính nổi: Quay lại · tên phòng + số hiện vật · chất lượng 3D · chuyển 2D/3D.
  const topBar = (
    <View
      testID="gallery-top-bar"
      style={[styles.topBar, catalogue.cardShadow, { backgroundColor: catalogue.glass, borderColor: catalogue.hairline }]}
    >
      {onBack ? (
        <Pressable
          testID="gallery-back"
          accessibilityRole="button"
          accessibilityLabel={t('ui.mobile.room.back', 'Quay lại')}
          onPress={onBack}
          style={[styles.iconBtn, { borderColor: catalogue.hairline }]}
        >
          <VisitorIcon name="arrow-back" color={catalogue.ink} size={20} />
        </Pressable>
      ) : null}
      <View style={styles.headerText}>
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" numberOfLines={1} style={[catalogue.type.title, styles.roomTitle, { color: catalogue.ink }]}>
            {roomName}
          </Text>
          <View testID="gallery-count-badge" style={[styles.countBadge, { backgroundColor: catalogue.bronzeSoft }]}>
            <Text style={[catalogue.type.label, styles.countText, { color: catalogue.bronzeText }]}>
              {t('ui.mobile.room.exhibit-count', '{count} hiện vật', { count: String(displays.length) })}
            </Text>
          </View>
        </View>
      </View>
      <View style={styles.headerActions}>
        <Pressable
          testID="gallery-navigator"
          accessibilityRole="button"
          accessibilityLabel={t('ui.minimap.caption', 'Sơ đồ phòng')}
          onPress={() => setNavigatorOpen(true)}
          style={[styles.iconBtn, { borderColor: catalogue.hairline }]}
        >
          <VisitorIcon name="map-outline" color={catalogue.ink} size={20} />
        </Pressable>
        <Pressable
          testID="gallery-quality-toggle"
          accessibilityRole="button"
          accessibilityLabel={t('ui.mobile.room.quality-label', 'Đổi chất lượng 3D, hiện tại {quality}', { quality: qualityName })}
          onPress={quality.cycleMode}
          style={pillButton(false)}
        >
          <VisitorIcon name="speedometer-outline" color={catalogue.ink} size={16} />
          <Text style={pillText(false)}>
            {t('ui.mobile.room.quality', 'Chất lượng: {quality}', { quality: qualityName })}
          </Text>
        </Pressable>
        {immersive && isFeatureEnabled('vr') && width < height ? (
          <Pressable
            testID="gallery-enter-vr"
            accessibilityRole="button"
            accessibilityLabel={t('ui.mobile.vr.enter-label', 'Xem phòng bằng kính VR')}
            accessibilityState={{ disabled: !roomDrawn }}
            disabled={!roomDrawn}
            onPress={enterVr}
            style={pillButton(false)}
          >
            <Text style={pillText(false)}>{t('ui.mobile.vr.enter', 'Xem VR')}</Text>
          </Pressable>
        ) : null}
        <Pressable
          testID={viewMode === '3d' ? 'gallery-show-list' : 'gallery-show-scene'}
          accessibilityRole="button"
          accessibilityLabel={
            viewMode === '3d' ? t('ui.mobile.room.show-list', 'Chuyển sang danh sách hiện vật 2D') : t('ui.mobile.room.show-scene', 'Quay lại phòng trưng bày 3D')
          }
          onPress={viewMode === '3d' ? switchTo2D : () => setViewMode('3d')}
          style={pillButton(true)}
        >
          <VisitorIcon name={viewMode === '3d' ? 'list-outline' : 'cube-outline'} color={catalogue.onAction} size={16} />
          <Text style={pillText(true)}>{viewMode === '3d' ? 'Danh sách 2D' : 'Xem 3D'}</Text>
        </Pressable>
      </View>
    </View>
  );

  const navigator = (
    <RoomNavigatorSheet visible={navigatorOpen} onClose={() => setNavigatorOpen(false)} displays={displays}
      selectedId={selectedId} onSelect={handleNavigateTo} rooms={rooms} currentSlug={roomSlug} onSwitchRoom={onSwitchRoom} />
  );

  const selectionPanel = selectedDisplay && story ? (
    <HotspotStoryPanel
      key={selectedDisplay.id}
      story={story}
      exhibitTitle={selectedDisplay.title}
      onSelect={(hotspotId) => handleSelectHotspot(selectedDisplay.id, hotspotId)}
      onClose={handleCloseStory}
    >
      {exhibitActions && <Stack direction="row" gap="xs" wrap>{exhibitActions}</Stack>}
    </HotspotStoryPanel>
  ) : selectedDisplay ? (
    <View
      testID="gallery-selected-card"
      style={immersive ? styles.selectedInDock : [
        styles.selectedCard,
        catalogue.cardShadow,
        { backgroundColor: catalogue.paper, borderColor: catalogue.hairline },
      ]}
    >
      <Text style={[catalogue.type.label, styles.eyebrow, { color: catalogue.bronzeText }]}>
        {t('ui.mobile.room.selected', 'Đang chọn')}
      </Text>
      <Text testID={`gallery-selected-${selectedDisplay.id}`} numberOfLines={1} style={[catalogue.type.heading, styles.selectedTitle, { color: ink }]}>
        {selectedDisplay.title}
      </Text>
      <Text numberOfLines={2} style={[catalogue.type.body, styles.selectedBody, { color: muted }]}>
        {selectedDisplay.description}
      </Text>
      {exhibitActions ? <View style={styles.actionRow}>{exhibitActions}</View> : null}
    </View>
  ) : null;

  if (viewMode === '3d') {
    // Màn hình thấp: dock (cuộn được) co lại để không đè lên nút ở thanh trên và cảnh báo lỗi GLB.
    const dockShare = height < 500 ? 0.32 : 0.58;
    const dockMaxHeight = stageHeight && topHeight
      ? Math.min(stageHeight * dockShare, Math.max(DOCK_MIN_HEIGHT, stageHeight - topHeight - dockBottom - DOCK_GAP))
      : `${dockShare * 100}%` as const;
    return (
      <View style={styles.stage} testID={reducedMotion ? 'gallery-motion-reduced' : 'gallery-motion-full'}
        onLayout={(event) => setStageHeight(event.nativeEvent.layout.height)}>
        <View style={styles.viewport} testID="gallery-3d-viewport">
          <Scene3DErrorBoundary onError={handleGlError} onFallback2D={switchTo2D}>
            <GalleryPrints displays={displays} selectedId={selectedId} publish={publish}
              theme={galleryTheme} low={quality.profile.tier === 'low'} />
            {/* Khung GL nhỏ hơn rồi phóng lên: cách duy nhất giảm số điểm ảnh, vì GLView bỏ qua dpr. */}
            <View testID="gallery-render-surface" pointerEvents="none" style={[styles.renderSurface, {
              width: `${renderScale * 100}%`, height: `${renderScale * 100}%`, transform: [{ scale: 1 / renderScale }],
            }]}>
            <Canvas
              frameloop="demand"
              pointerEvents="none"
              camera={{ position: INITIAL_CAMERA_POSITION, fov: 60, near: .1, far: 56 }}
              shadows={quality.profile.enableShadows}
              gl={(canvas) =>
                new GalleryRenderer({
                  canvas,
                  alpha: true,
                  antialias: quality.profile.antialias,
                  powerPreference: 'high-performance',
                })
              }
              onCreated={(state) => {
                // R3F Native uses the physical Expo GL framebuffer size for the viewport.
                configureExpoGlContext(state.gl.getContext());
                state.camera.lookAt(...INITIAL_CAMERA_TARGET);
              }}
            >
              <AdaptiveFpsMonitor onSample={quality.reportFpsSample} />
              <color attach="background" args={[galleryTheme.panel]} />
              <GalleryTouchPicker pickAt={pickAt} renderScale={renderScale} />
              {vrActive ? (
                <VrRig session={vrSession} optics={vrOptics} colliders={walkColliders}
                  onSelect={handleVrSelect} onMove={hideVrCard} onHoldSide={setVrHoldSide} />
              ) : (
              <TouchCameraController
                input={navInput}
                commandHandler={commandHandlerRef}
                reducedMotion={reducedMotion}
                colliders={colliders}
                moveHandler={moveWithCollisions}
                focusRequest={focusRequest}
                guidedCamera={guidedTour.camera}
                displays={displays}
                modelBounds={modelBounds}
                roomReady={roomDrawn}
              />
              )}
              <GalleryPrintContext.Provider value={prints}>
                <GallerySurfaces theme={galleryTheme} slug={roomSlug} anisotropy={quality.profile.anisotropy}>
                  <MuseumLighting quality={quality.profile} layout={layout} />
                  <MuseumRoom hasHeroHalo={layout.mode === 'slotted'} />
                  <GalleryRoomDisplays3D
                    layout={layout}
                    modelStates={modelStates}
                    selectedExhibitId={selectedId}
                    activeHotspotSelection={activeHotspotSelection}
                    quality={quality.profile}
                  />
                  <RoomDrawnSignal onChange={setRoomDrawn} />
                </GallerySurfaces>
              </GalleryPrintContext.Provider>
            </Canvas>
            </View>
            {sceneActive && !vrActive && (
              <TouchNavigationHud
                input={navInput}
                gestures={navGestures}
                onAction={handleCameraAction}
                onTap={handleViewportTap}
                insetBottom={dockHeight + dockBottom}
                insetLeft={insets.left}
                insetRight={insets.right}
              />
            )}
          </Scene3DErrorBoundary>
        </View>

        {vrActive ? (
          <VrOverlay
            session={vrSession}
            holdSide={vrHoldSide}
            card={vrCardVisible && selectedDisplay ? {
              title: story?.hotspot.label || selectedDisplay.title,
              body: story?.hotspot.body || selectedDisplay.description,
            } : null}
            onCardTimeout={hideVrCard}
            onExit={exitVr}
          />
        ) : <>
        <View
          testID="gallery-top-overlay"
          onLayout={(event) => setTopHeight(event.nativeEvent.layout.height)}
          style={[styles.topOverlay, { paddingTop: insets.top + DOCK_GAP }]}
          pointerEvents="box-none"
        >
          {topBar}
          {allGlbFailed ? (
            <View
              testID="gallery-glb-error-banner"
              style={[styles.banner, { backgroundColor: catalogue.glass, borderColor: catalogue.hairline }]}
            >
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
                style={[catalogue.type.body, styles.bannerText, { color: catalogue.ink }]}>
                {t('ui.mobile.room.glb-failed', 'Không tải được mô hình 3D. Đang hiển thị hình khối mẫu hoặc bạn có thể xem danh sách 2D.')}
              </Text>
              <Pressable
                testID="gallery-glb-fallback"
                accessibilityRole="button"
                onPress={switchTo2D}
                style={pillButton(true)}
              >
                <Text style={pillText(true)}>{t('ui.mobile.room.glb-failed-action', 'Xem 2D')}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {/* Dock kính nổi: tham quan có hướng dẫn + hiện vật đang chọn (Chi tiết / AR / Đến gần). */}
        <View
          testID="gallery-dock"
          onLayout={(event) => setDockHeight(Math.round(event.nativeEvent.layout.height))}
          style={[
            styles.dock,
            catalogue.cardShadow,
            {
              bottom: dockBottom,
              maxHeight: dockMaxHeight,
              backgroundColor: catalogue.glass,
              borderColor: catalogue.hairline,
            },
          ]}
        >
          <ScrollView style={styles.dockScroll} contentContainerStyle={styles.dockContent} bounces={false}>
            <GuidedTourBar controller={guidedTour} embedded />
            {selectionPanel}
          </ScrollView>
        </View>
        {navigator}
        </>}
      </View>
    );
  }

  return (
    <View style={[styles.column, { paddingTop: insets.top }]}>
      {topBar}
      {glFallbackNotice ? (
        <View
          testID="gallery-gl-fallback-notice"
          style={[styles.banner, { backgroundColor: catalogue.paper, borderColor: catalogue.hairline }]}
        >
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
            style={[catalogue.type.body, styles.bannerText, { color: catalogue.ink }]}>
            {t('ui.mobile.room.gl-unsupported', 'Thiết bị không hỗ trợ 3D, đang hiển thị danh sách')}
          </Text>
        </View>
      ) : null}
      <ScrollView
        testID="gallery-2d-list"
        style={styles.listScroll}
        contentContainerStyle={styles.listContent}
      >
        {displays.map((item) => {
          const active = item.id === selectedId;
          const hotspots = roomId && item.roomId === roomId ? item.hotspots : undefined;
          return (
            <View key={item.id} style={styles.listItem}>
              <Pressable
                testID={`gallery-exhibit-${item.id}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => handleSelectById(item.id)}
                style={[
                  styles.listCard,
                  {
                    backgroundColor: catalogue.paper,
                    borderColor: active ? catalogue.bronze : catalogue.hairline,
                    borderWidth: active ? 1.5 : 1,
                  },
                ]}
              >
                <Text style={[catalogue.type.heading, styles.listTitle, { color: catalogue.ink }]}>
                  {item.title}
                </Text>
                <Text style={[catalogue.type.body, styles.listBody, { color: catalogue.muted }]}>
                  {item.description}
                </Text>
              </Pressable>
              {hotspots?.map((hotspot) => {
                const selected = active && activeHotspotSelection?.hotspotId === hotspot.id;
                const label = hotspot.label || item.title;
                return (
                  <Pressable
                    key={hotspot.id}
                    testID={`gallery-hotspot-${hotspot.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={t('ui.mobile.room.hotspot-label', 'Điểm tương tác {name}, {label}', { name: item.title, label })}
                    accessibilityState={{ selected }}
                    onPress={() => handleSelectHotspot(item.id, hotspot.id)}
                    style={[
                      styles.hotspotButton,
                      {
                        backgroundColor: selected ? catalogue.action : catalogue.paper,
                        borderColor: selected ? catalogue.action : catalogue.hairline,
                      },
                    ]}
                  >
                    <Text style={[catalogue.type.medium, { color: selected ? catalogue.onAction : catalogue.ink }]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          );
        })}
      </ScrollView>
      {selectionPanel}
      {navigator}
    </View>
  );
}

const DOCK_GAP = 12;
/** Đủ một hàng nút 48dp cộng lề của dock. */
const DOCK_MIN_HEIGHT = 72;

const styles = StyleSheet.create({
  stage: { flex: 1, backgroundColor: '#0B0907' },
  viewport: { ...StyleSheet.absoluteFillObject, overflow: 'hidden', backgroundColor: '#0B0907' },
  renderSurface: { position: 'absolute', top: 0, left: 0, transformOrigin: 'top left' },
  topOverlay: { position: 'absolute', top: 0, left: DOCK_GAP, right: DOCK_GAP, gap: 8 },
  column: { flex: 1, gap: 12, paddingHorizontal: 16 },
  topBar: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flexBasis: '40%', flexGrow: 1, flexShrink: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  roomTitle: { fontSize: 18, flexShrink: 1 },
  countBadge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  countText: { fontSize: 11, letterSpacing: 0.4 },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', maxWidth: '100%', alignItems: 'center', gap: 6 },
  pillBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pillText: { fontSize: 13 },
  banner: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bannerText: { flex: 1, fontSize: 13 },
  dock: {
    position: 'absolute',
    left: DOCK_GAP,
    right: DOCK_GAP,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  dockScroll: { flexGrow: 0 },
  dockContent: { padding: 12, gap: 10 },
  listScroll: { flex: 1 },
  listContent: { gap: 12, paddingBottom: 16 },
  listItem: { gap: 6 },
  listCard: { borderRadius: 18, padding: 16, gap: 4 },
  listTitle: { fontSize: 18 },
  listBody: { fontSize: 14, lineHeight: 20 },
  hotspotButton: { borderWidth: 1, borderRadius: 24, justifyContent: 'center', minHeight: 48, paddingHorizontal: 16 },
  selectedCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, padding: 14, gap: 4 },
  selectedInDock: { gap: 4 },
  eyebrow: { fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  selectedTitle: { fontSize: 18 },
  selectedBody: { fontSize: 13, lineHeight: 19 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
});
