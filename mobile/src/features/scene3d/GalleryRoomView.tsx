import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Canvas, useFrame, useThree } from '@react-three/fiber/native';
import { useOptionalToast } from '@/components/feedback/ToastProvider';
import { Stack } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSelectionFeedback } from '@/hooks/useSelectionFeedback';
import { saveArReturnState } from '@/features/ar/arReturnState';
import { GuidedTourBar } from '@/features/tour/GuidedTourBar';
import { GuidedTourProvider } from '@/features/tour/GuidedTourProvider';
import { useGuidedCameraTour } from '@/features/tour/useGuidedCameraTour';
import { Scene3DErrorBoundary } from './Scene3DErrorBoundary';
import { FpsMeter, type FpsSnapshot } from './fpsMeter';
import { sharedGlbCache } from './glbCache';
import { configureExpoGlContext } from './glbLoader';
import { GalleryRoomDisplays3D, MuseumRoomShell3D } from './GalleryRoomComponents';
import { HotspotStoryPanel } from './HotspotStoryPanel';
import { getArtifactFocusBounds, getHotspotWorldTarget } from './artifactHotspots';
import { isDisplayOutsideRoom, resolveGalleryLayout } from './gallerySlots';
import { pickGalleryTarget, type GalleryPickTarget } from './galleryPicking';
import { createGalleryAlphaProbe, GalleryRenderer } from './galleryAlphaProbe';
import { resolveHotspotStory, type HotspotStorySelection, type SelectHotspot } from './hotspotStory';
import type { MuseumDisplay } from './museumTypes';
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
import { getGalleryColliders, moveWithCollisions } from './museumCollision';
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
}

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

function AdaptiveFpsMonitor({ onSample }: { onSample: (snapshot: FpsSnapshot) => void }) {
  const meterRef = useRef<FpsMeter>(new FpsMeter({ windowSize: 60, maxGapMs: 500 }));
  const elapsedRef = useRef(0);

  useFrame((_state, deltaSec) => {
    const ms = deltaSec * 1000;
    meterRef.current.recordDelta(ms);
    elapsedRef.current += ms;
    if (elapsedRef.current >= 1000) {
      elapsedRef.current = 0;
      onSample(meterRef.current.getSnapshot());
    }
  });
  return null;
}

type PickAt = (x: number, y: number) => GalleryPickTarget | undefined;

function GalleryTouchPicker({ pickAt }: { pickAt: MutableRefObject<PickAt | null> }) {
  const { camera, gl, scene, size } = useThree();
  useLayoutEffect(() => {
    const alphaProbe =
      gl instanceof GalleryRenderer
        ? createGalleryAlphaProbe(gl, gl.renderOffscreen, camera)
        : undefined;
    pickAt.current = (x, y) => pickGalleryTarget(scene, camera, size, x, y, alphaProbe?.test);
    return () => {
      pickAt.current = null;
      alphaProbe?.dispose();
    };
  }, [camera, gl, scene, size, pickAt]);
  return null;
}

/**
 * Màn hình tham quan phòng 3D với nhiều hiện vật đặt đúng theo Gallery Slots (MOB-E6-04),
 * điều khiển cảm ứng + va chạm (MOB-E6-05/06) và tự điều chỉnh chất lượng theo thiết bị (MOB-E6-08).
 */
export function GalleryRoomView(props: GalleryRoomViewProps) {
  return (
    <GuidedTourProvider>
      <GalleryRoomContent {...props} />
    </GuidedTourProvider>
  );
}

function GalleryRoomContent({
  roomId,
  roomSlug,
  roomName,
  displays,
  managerOptions,
  initialMode = '3d',
  initialExhibitId,
  initialHotspotId,
  sceneActive = true,
  onSelectExhibit,
  onHotspotSelected,
  onOpenAr,
}: GalleryRoomViewProps) {
  const theme = useTheme();
  const toast = useOptionalToast();
  const reducedMotion = useReducedMotion();
  const selectionFeedback = useSelectionFeedback();
  const quality = useSceneQuality(reducedMotion);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>(initialMode);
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

  const layout = useMemo(() => resolveGalleryLayout(displays), [displays]);
  const slottedDisplays = useMemo(
    () =>
      layout.mode === 'slotted'
        ? displays.map((item) => {
            const slot = layout.slots.find(({ exhibit }) => exhibit?.id === item.id)?.slot;
            return slot ? { ...item, position: [...slot.position] as [number, number, number] } : item;
          })
        : displays,
    [displays, layout],
  );
  const colliders = useMemo(() => getGalleryColliders(displays), [displays]);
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
    if (!authoredPosition || (selectedDisplay.isOutsideRoom ?? isDisplayOutsideRoom(selectedDisplay))) {
      return { ...request, geometry: 'unavailable' };
    }
    if (selectedDisplay.model && !normalization) {
      return { ...request, geometry: !modelStatus || modelStatus === 'loading' ? null : 'unavailable' };
    }

    const slot = layout.mode === 'slotted'
      ? layout.slots.find(({ exhibit }) => exhibit?.id === selectedDisplay.id)?.slot
      : undefined;
    const exhibit: MuseumDisplay = slot
      ? { ...selectedDisplay, position: [...slot.position] }
      : selectedDisplay;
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
  }, [sceneActive, viewMode, requestedHotspot, selectedDisplay, authoredPosition, modelStatus, normalization, layout, displays]);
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
      onSelectExhibit?.(display);
      if (hotspot) {
        if (!options?.silent) selectionFeedback();
        onHotspotSelected?.(hotspot);
      }
    },
    [onHotspotSelected, onSelectExhibit, selectionFeedback],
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
    toast?.show('Thiết bị không hỗ trợ 3D, đang hiển thị danh sách', 'info');
  }, [clearHotspotFocus, switchTo2D, toast]);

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

  const layoutLabel =
    layout.mode === 'slotted'
      ? `Bố cục chuẩn 5 bục (${displays.length}/5 hiện vật)`
      : `Bố cục tự do (${displays.length} hiện vật · ${layout.reason})`;

  const exhibitActions = selectedDisplay && (onOpenAr || viewMode === '3d') ? (
    <>
      {onOpenAr ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Xem ${selectedDisplay.title} trong AR`}
          onPress={() => {
            if (roomSlug) {
              saveArReturnState({
                roomSlug,
                exhibitId: selectedDisplay.id,
                hotspotId: activeHotspotSelection?.hotspotId,
                viewMode,
              });
            }
            onOpenAr(selectedDisplay);
          }}
          style={[styles.focusBtn, { backgroundColor: theme.colors.primary, borderRadius: theme.radius.sm }]}
        >
          <Text style={{ color: theme.colors.primaryText, fontSize: theme.fontSize.xs, fontWeight: '600' }}>
            Xem AR
          </Text>
        </Pressable>
      ) : null}
      {viewMode === '3d' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Di chuyển camera tới gần ${selectedDisplay.title}`}
          onPress={() => {
            if (guidedTour.tour.status === 'running') guidedTour.pause();
            setFocusIntent({ exhibit: selectedDisplay, displays, issuedAt: Date.now() });
          }}
          style={[styles.focusBtn, { backgroundColor: theme.colors.primary, borderRadius: theme.radius.sm }]}
        >
          <Text style={{ color: theme.colors.primaryText, fontSize: theme.fontSize.xs, fontWeight: '600' }}>
            Đến gần
          </Text>
        </Pressable>
      ) : null}
    </>
  ) : null;

  return (
    <View style={styles.column}>
      <View
        style={[
          styles.headerBar,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            borderRadius: theme.radius.md,
            padding: theme.spacing.sm,
          },
        ]}
      >
        <View style={styles.headerText}>
          <Text
            accessibilityRole="header"
            style={[styles.roomTitle, { color: theme.colors.text, fontSize: theme.fontSize.md }]}
          >
            {roomName}
          </Text>
          <Text
            testID="gallery-layout-badge"
            style={{ color: theme.colors.textMuted, fontSize: theme.fontSize.xs }}
          >
            {layoutLabel}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            testID="gallery-quality-toggle"
            accessibilityRole="button"
            accessibilityLabel={`Đổi chất lượng 3D, hiện tại ${quality.profile.label}`}
            onPress={quality.cycleMode}
            style={[
              styles.qualityPill,
              {
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.background,
                borderRadius: theme.radius.md,
              },
            ]}
          >
            <Text style={{ color: theme.colors.text, fontSize: theme.fontSize.xs, fontWeight: '600' }}>
              {quality.mode === 'auto' ? `Auto: ${quality.profile.tier}` : quality.profile.label}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              viewMode === '3d' ? 'Chuyển sang danh sách hiện vật 2D' : 'Quay lại phòng trưng bày 3D'
            }
            onPress={viewMode === '3d' ? switchTo2D : () => setViewMode('3d')}
            style={[
              styles.modeToggle,
              { backgroundColor: theme.colors.primary, borderRadius: theme.radius.md },
            ]}
          >
            <Text style={{ color: theme.colors.primaryText, fontSize: theme.fontSize.xs, fontWeight: '600' }}>
              {viewMode === '3d' ? 'Danh sách 2D' : 'Xem 3D'}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.column}>
        {viewMode === '3d' && allGlbFailed ? (
          <View
            testID="gallery-glb-error-banner"
            accessibilityRole="alert"
            style={[
              styles.fallbackBanner,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                borderRadius: theme.radius.md,
                padding: theme.spacing.sm,
              },
            ]}
          >
            <Text style={{ flex: 1, color: theme.colors.text, fontSize: theme.fontSize.xs }}>
              Không tải được mô hình 3D. Đang hiển thị hình khối mẫu hoặc bạn có thể xem danh sách 2D.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Chuyển sang danh sách 2D từ cảnh báo lỗi GLB"
              onPress={switchTo2D}
              style={[styles.focusBtn, { backgroundColor: theme.colors.primary, borderRadius: theme.radius.sm }]}
            >
              <Text style={{ color: theme.colors.primaryText, fontSize: theme.fontSize.xs, fontWeight: '600' }}>
                Xem 2D
              </Text>
            </Pressable>
          </View>
        ) : null}
        {viewMode === '2d' && glFallbackNotice ? (
          <View
            testID="gallery-gl-fallback-notice"
            accessibilityRole="alert"
            style={[
              styles.fallbackBanner,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                borderRadius: theme.radius.md,
                padding: theme.spacing.sm,
              },
            ]}
          >
            <Text style={{ color: theme.colors.text, fontSize: theme.fontSize.xs }}>
              Thiết bị không hỗ trợ 3D, đang hiển thị danh sách
            </Text>
          </View>
        ) : null}
        {viewMode === '3d' ? (
          <View
            style={[styles.viewport, { borderRadius: theme.radius.lg }]}
            testID="gallery-3d-viewport"
          >
            <Scene3DErrorBoundary onError={handleGlError} onFallback2D={switchTo2D}>
              <Canvas
                pointerEvents="none"
                camera={{ position: INITIAL_CAMERA_POSITION, fov: 60 }}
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
                <MuseumRoomShell3D quality={quality.profile} />
                <GalleryTouchPicker pickAt={pickAt} />
                <TouchCameraController
                  input={navInput}
                  commandHandler={commandHandlerRef}
                  reducedMotion={reducedMotion}
                  colliders={colliders}
                  moveHandler={moveWithCollisions}
                  focusRequest={focusRequest}
                  guidedCamera={guidedTour.camera}
                  displays={slottedDisplays}
                />
                <GalleryRoomDisplays3D
                  displays={displays}
                  modelStates={modelStates}
                  selectedExhibitId={selectedId}
                  activeHotspotSelection={activeHotspotSelection}
                  quality={quality.profile}
                />
              </Canvas>
              <TouchNavigationHud
                input={navInput}
                gestures={navGestures}
                onAction={handleCameraAction}
                onTap={handleViewportTap}
              />
            </Scene3DErrorBoundary>
          </View>
        ) : (
          <ScrollView
            testID="gallery-2d-list"
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
          >
            {displays.map((item) => {
              const state = modelStates.get(item.id);
              const active = item.id === selectedId;
              const hotspots = roomId && item.roomId === roomId ? item.hotspots : undefined;
              return (
                <View key={item.id} style={styles.listItem}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => handleSelectById(item.id)}
                    style={[
                      styles.listCard,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: active ? theme.colors.primary : theme.colors.border,
                        borderRadius: theme.radius.md,
                        padding: theme.spacing.md,
                      },
                    ]}
                  >
                    <Text style={{ color: theme.colors.text, fontSize: theme.fontSize.md, fontWeight: '700' }}>
                      {item.title}
                    </Text>
                    <Text style={{ color: theme.colors.textMuted, fontSize: theme.fontSize.sm }}>
                      {item.description}
                    </Text>
                    <Text style={{ color: theme.colors.primary, fontSize: theme.fontSize.xs }}>
                      Tọa độ: ({item.position[0]}, {item.position[1]}, {item.position[2]}) m
                      {state ? ` · GLB: ${state.status}` : ' · Hình khối mẫu'}
                    </Text>
                  </Pressable>
                  {hotspots?.map((hotspot) => {
                    const selected = active && activeHotspotSelection?.hotspotId === hotspot.id;
                    const label = hotspot.label || item.title;
                    return (
                      <Pressable
                        key={hotspot.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Điểm tương tác ${item.title}, ${label}`}
                        accessibilityState={{ selected }}
                        onPress={() => handleSelectHotspot(item.id, hotspot.id)}
                        style={[
                          styles.hotspotButton,
                          {
                            backgroundColor: selected ? theme.colors.primary : theme.colors.surface,
                            borderColor: selected ? theme.colors.primary : theme.colors.border,
                            borderRadius: theme.radius.md,
                            paddingHorizontal: theme.spacing.md,
                          },
                        ]}
                      >
                        <Text style={{ color: selected ? theme.colors.primaryText : theme.colors.text }}>
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}
          </ScrollView>
        )}

        {viewMode === '3d' ? <GuidedTourBar controller={guidedTour} /> : null}

        {selectedDisplay && story ? (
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
            style={[
              styles.selectedCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                borderRadius: theme.radius.md,
                padding: theme.spacing.sm,
              },
            ]}
          >
            <View style={styles.selectedHeaderRow}>
              <Text
                style={{
                  flexBasis: '45%',
                  flexGrow: 1,
                  color: theme.colors.text,
                  fontSize: theme.fontSize.sm,
                  fontWeight: '700',
                }}
              >
                Đang chọn: {selectedDisplay.title}
              </Text>
              {exhibitActions}
            </View>
            <Text
              numberOfLines={2}
              style={{ color: theme.colors.textMuted, fontSize: theme.fontSize.xs }}
            >
              {selectedDisplay.description}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, gap: 10 },
  headerBar: {
    borderWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerText: { flexBasis: '45%', flexGrow: 1, gap: 2 },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', maxWidth: '100%', alignItems: 'center', gap: 6 },
  qualityPill: {
    minHeight: 40,
    paddingHorizontal: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomTitle: { fontWeight: '700' },
  modeToggle: {
    minHeight: 40,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewport: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#14181D',
  },
  listScroll: { flex: 1 },
  listContent: { gap: 10, paddingBottom: 12 },
  listItem: { gap: 6 },
  listCard: { borderWidth: 1.5, gap: 4 },
  hotspotButton: { borderWidth: 1, justifyContent: 'center', minHeight: 44 },
  selectedCard: { borderWidth: 1, gap: 4 },
  selectedHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  focusBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 32,
    justifyContent: 'center',
  },
  fallbackBanner: {
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
});
