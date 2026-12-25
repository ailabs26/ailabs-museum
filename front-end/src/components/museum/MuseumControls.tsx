import { useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Euler, Matrix4, Quaternion, PerspectiveCamera, Vector3 } from 'three';
import { useReducedMotion } from '@mantine/hooks';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { MUSEUM_ROOM_SIZE } from '@/interfaces/museumScene';
import { getMuseumFov, INITIAL_CAMERA_POSITION, INITIAL_CAMERA_TARGET, type ModelFocusBounds, type MuseumCameraView } from '@/helpers/museumCamera';
import { applyLook, blocksHeight, findNavigationPath, findSafeNavigationPoint, isNavigationSegmentSafe, moveToEyeLevel, moveWithCollisions, NAVIGATION, stepMovement, type NavigationCollider, type NavigationInput, type NavigationVector } from '@/helpers/museumNavigation';
import { getFlightColliders, getGalleryColliders } from '@/helpers/gallerySlots';
import { ROTUNDA_CLEARANCE } from '@/helpers/rotundaClearance';
import { attachNavigationInput, type NavigationAction } from '@/helpers/attachNavigationInput';
import type { NavigationGestures } from '@/helpers/navigationGestures';
import type { NavigationMode } from './NavigationHud';
import { cinematicPosition, getCinematicEntrance, type Vec3 } from '@/helpers/cinematicIntro';
import { usePublicT } from '@/core/i18n/public-locale';
import type { HotspotStorySelection } from '@/helpers/hotspotStory';
import type { GuidedCameraBinding, GuidedCameraRequest } from '@/hooks/useGuidedCameraTour';
import type { ExhibitSearchBinding, ExhibitSearchRequest } from '@/hooks/useExhibitSearchNavigation';
import { advanceGuidedTime, buildGuidedPath, getGuidedView, getGuidedDuration, GUIDED_MOTION, sampleGuidedDistance, sampleGuidedPath, type GuidedPath } from '@/helpers/guidedCameraPath';

export type CameraAction = NavigationAction;
const FLIGHT_ROOM = { ...MUSEUM_ROOM_SIZE, height: ROTUNDA_CLEARANCE.wallTrimTopY };

interface RouteEntry {
  start: NavigationVector;
  height: number;
  approach: Vector3 | null;
}

/** Leave a plinth at cruising height, then get below any overhead mounts before following a floor route. */
function planEntry(position: Vector3, ground: readonly NavigationCollider[], flight: readonly NavigationCollider[]): RouteEntry | null {
  const current = { x: position.x, y: position.z };
  const start = findSafeNavigationPoint(current, MUSEUM_ROOM_SIZE, ground);
  if (!start) return null;
  const mustMove = start.x !== current.x || start.y !== current.y;
  if (mustMove && !isNavigationSegmentSafe(current, start, MUSEUM_ROOM_SIZE, flight.filter(box => blocksHeight(box, position.y)))) return null;
  let height = position.y;
  for (const box of flight) {
    if (box.minY && box.minY > NAVIGATION.eyeHeight) height = Math.min(height, box.minY);
  }
  return { start, height, approach: mustMove || height !== position.y ? new Vector3(start.x, height, start.y) : null };
}

interface FocusTransition {
  approach: Vector3 | null;
  fromPosition: Vector3; fromTarget: Vector3; toPosition: Vector3; toTarget: Vector3; startedAt: number;
  path: NavigationVector[]; lengths: number[]; totalLength: number;
}
type RoutedMotion = {
  approach: Vector3 | null;
  path: GuidedPath; elapsed: number; duration: number; fromY: number; toY: number; target: Vector3;
} & ({ request: GuidedCameraRequest; hotspotRequest?: never; searchRequest?: never }
  | { request?: never; hotspotRequest: HotspotStorySelection; searchRequest?: never }
  | { request?: never; hotspotRequest?: never; searchRequest: ExhibitSearchRequest });

function planRoutedMotion(position: Vector3, view: MuseumCameraView, colliders: readonly NavigationCollider[], flight: readonly NavigationCollider[]) {
  const entry = planEntry(position, colliders, flight);
  if (!entry) return null;
  const path = buildGuidedPath(entry.start, { x: view.position[0], y: view.position[2] }, MUSEUM_ROOM_SIZE, colliders);
  if (!path) return null;
  const [, toY] = view.position;
  return { path, elapsed: 0, duration: getGuidedDuration(path.duration, toY - entry.height),
    approach: entry.approach, fromY: entry.height, toY, target: new Vector3(...view.target) };
}

/** Sole transform owner: exploration and focus share one demand-frame pipeline. */
export function MuseumControls({ enabled = true, commandHandler, selectionIssuedAt, selectedDisplay, focusBounds, displays, input, gestures,
  onModeChange, onActiveChange, onReady, guided, guidedBounds, guidedModelFailed, activeHotspotId, hotspotRequest, hotspotTarget, handledHotspotFocus, search, searchBounds }: {
  enabled?: boolean;
  selectedDisplay?: MuseumDisplay; focusBounds?: ModelFocusBounds; selectionIssuedAt: number;
  commandHandler: MutableRefObject<((action: CameraAction) => void) | null>;
  displays: readonly MuseumDisplay[]; input: NavigationInput; gestures: NavigationGestures;
  onModeChange: (mode: NavigationMode) => void; onActiveChange: (isActive: boolean) => void;
  onReady?: (isReady: boolean) => void;
  guided?: GuidedCameraBinding; guidedBounds?: ModelFocusBounds; guidedModelFailed?: boolean;
  activeHotspotId?: string; hotspotRequest?: HotspotStorySelection; hotspotTarget?: MuseumCameraView['target'];
  handledHotspotFocus: MutableRefObject<HotspotStorySelection | null>;
  search?: ExhibitSearchBinding; searchBounds?: ModelFocusBounds;
}) {
  const t = usePublicT();
  const canvasLabel = t('ui.tour.canvas-aria', 'Phòng trưng bày 3D');
  const labelRef = useRef(canvasLabel); labelRef.current = canvasLabel;
  const { camera, gl, invalidate, size } = useThree();
  const prefersReducedMotion = useReducedMotion(false, { getInitialValueInEffect: false });
  const reducedRef = useRef(prefersReducedMotion); reducedRef.current = prefersReducedMotion;
  const colliders = useMemo(() => getGalleryColliders(displays), [displays]);
  const flight = useMemo(() => getFlightColliders(displays), [displays]);
  const flightRef = useRef(flight); flightRef.current = flight;
  const displaysRef = useRef(displays); displaysRef.current = displays;
  const collidersRef = useRef(colliders); collidersRef.current = colliders;
  const selectedRef = useRef(selectedDisplay); selectedRef.current = selectedDisplay;
  const boundsRef = useRef(focusBounds); boundsRef.current = focusBounds;
  const aspectRef = useRef(1); aspectRef.current = size.width / size.height;
  const autoFocusRef = useRef({ id: selectedDisplay?.id, allowed: true });
  const manualInputAt = useRef(-Infinity);
  const transitionRef = useRef<FocusTransition | null>(null);
  const introAttemptedRef = useRef(false);
  const introRef = useRef<{ from: Vec3; to: Vec3; startedAt: number } | null>(null);
  const actionRef = useRef<((action: CameraAction) => void) | null>(null);
  const modeRef = useRef<NavigationMode>('explore');
  const guidedRef = useRef(guided); guidedRef.current = guided;
  const searchRef = useRef(search); searchRef.current = search;
  const routedMotion = useRef<RoutedMotion | null>(null);
  const runtime = useMemo(() => ({
    velocity: new Vector3(), euler: new Euler(0, 0, 0, 'YXZ'),
    look: { yaw: 0, pitch: 0 }, goal: { yaw: 0, pitch: 0 }, movement: { x: 0, y: 0, lift: 0 },
    desired: new Vector3(), target: new Vector3(), direction: new Vector3(),
    matrix: new Matrix4(), rotation: new Quaternion(), desiredEuler: new Euler(0, 0, 0, 'YXZ'),
  }), []);
  const callbacks = useRef({ onModeChange, onActiveChange, onReady }); callbacks.current = { onModeChange, onActiveChange, onReady };
  useEffect(() => { gl.domElement.setAttribute('aria-label', canvasLabel); }, [gl, canvasLabel]);

  useLayoutEffect(() => {
    if (!enabled || !(camera instanceof PerspectiveCamera)) return;
    camera.fov = getMuseumFov(size.width / size.height);
    camera.updateProjectionMatrix(); invalidate();
  }, [enabled, camera, size.width, size.height, invalidate]);

  useEffect(() => {
    if (!enabled) {
      callbacks.current.onReady?.(false);
      input.stop(); transitionRef.current = null; introRef.current = null; autoFocusRef.current = { id: selectedRef.current?.id, allowed: false };
      runtime.velocity.set(0, 0, 0); return;
    }
    const setMode = (mode: NavigationMode) => { modeRef.current = mode; callbacks.current.onModeChange(mode); };
    const syncLook = () => {
      runtime.euler.setFromQuaternion(camera.quaternion, 'YXZ');
      runtime.look.yaw = runtime.goal.yaw = runtime.euler.y;
      runtime.look.pitch = runtime.goal.pitch = runtime.euler.x;
    };
    const stop = () => {
      input.keys.clear(); input.joystick.x = input.joystick.y = input.look.x = input.look.y = 0;
      input.lift = input.liftTap = 0;
      runtime.velocity.set(0, 0, 0); syncLook();
    };
    const explore = () => {
      manualInputAt.current = performance.now();
      searchRef.current?.onCancel();
      routedMotion.current = null;
      if (guidedRef.current?.hasSession) guidedRef.current.onManual();
      if (introRef.current) { introRef.current = null; syncLook(); }
      transitionRef.current = null; autoFocusRef.current = { id: selectedRef.current?.id, allowed: false };
      if (modeRef.current !== 'explore') { syncLook(); setMode('explore'); }
    };
    input.stop = stop; input.invalidate = invalidate;
    input.wake = () => { explore(); callbacks.current.onActiveChange(true); invalidate(); };
    syncLook();
    const action = (action: CameraAction) => {
      // Turning or using the wheel must not release a held movement key.
      explore();
      if (action === 'reset' || action === 'focus') stop();
      autoFocusRef.current.allowed = action === 'focus';
      if (action === 'focus') {
        const view = selectedRef.current && getGuidedView(selectedRef.current, displaysRef.current, boundsRef.current, aspectRef.current,
          camera instanceof PerspectiveCamera ? camera.fov : 60);
        if (!view) { setMode('explore'); return; }
        const destination = new Vector3(...view.position), target = new Vector3(...view.target);
        const entry = planEntry(camera.position, collidersRef.current, flightRef.current);
        if (!entry) { setMode('explore'); return; }
        const path = findNavigationPath(entry.start, { x: destination.x, y: destination.z }, MUSEUM_ROOM_SIZE, collidersRef.current);
        if (!path) { setMode('explore'); return; }
        // Reduced-motion focus is synchronous, as in the previous controller.
        // Closing details immediately must not cancel a not-yet-rendered jump.
        if (reducedRef.current) {
          camera.position.copy(destination); camera.lookAt(target); syncLook();
          setMode('inspect'); invalidate(); return;
        }
        const lengths = [0];
        for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
        camera.getWorldDirection(runtime.direction);
        const fromPosition = entry.approach ?? camera.position.clone();
        transitionRef.current = {
          approach: entry.approach, fromPosition,
          fromTarget: fromPosition.clone().addScaledVector(runtime.direction, fromPosition.distanceTo(target)),
          toPosition: destination, toTarget: target, startedAt: performance.now(),
          path, lengths, totalLength: lengths.at(-1)!,
        };
        setMode('focusing');
      } else if (action === 'reset') {
        const safe = findSafeNavigationPoint({ x: INITIAL_CAMERA_POSITION[0], y: INITIAL_CAMERA_POSITION[2] }, MUSEUM_ROOM_SIZE, collidersRef.current);
        if (safe) { camera.position.x = safe.x; camera.position.z = safe.y; }
        camera.position.y = INITIAL_CAMERA_POSITION[1]; camera.lookAt(...INITIAL_CAMERA_TARGET);
        setMode('explore'); syncLook();
      } else {
        if (action === 'in' || action === 'out') {
          const step = action === 'in' ? 0.55 : -0.55;
          moveWithCollisions(camera.position, -Math.sin(runtime.look.yaw) * step, -Math.cos(runtime.look.yaw) * step, FLIGHT_ROOM, flightRef.current);
        } else if (action === 'eyeLevel') {
          runtime.velocity.y = 0;
          moveToEyeLevel(camera.position, FLIGHT_ROOM, flightRef.current);
        } else if (action === 'raise' || action === 'lower') {
          // Swept like flight, so descending over an exhibit stops on top of it.
          runtime.velocity.y = 0;
          moveWithCollisions(camera.position, 0, 0, FLIGHT_ROOM, flightRef.current, action === 'raise' ? NAVIGATION.liftStep : -NAVIGATION.liftStep);
        } else {
          applyLook(runtime.goal, action === 'left' ? -40 : action === 'right' ? 40 : 0, action === 'up' ? -20 : action === 'down' ? 20 : 0, NAVIGATION.mouseSensitivity);
          // Discrete accessible commands finish in this action. Only continuous
          // mouse/touch look needs inertia and further demand frames.
          runtime.look.yaw = runtime.goal.yaw; runtime.look.pitch = runtime.goal.pitch;
          runtime.euler.set(runtime.look.pitch, runtime.look.yaw, 0, 'YXZ'); camera.quaternion.setFromEuler(runtime.euler);
        }
      }
      invalidate();
    };
    actionRef.current = action;
    const manualAction = (command: CameraAction) => {
      manualInputAt.current = performance.now();
      action(command);
    };
    // DOM commands finish in the user action before later keyboard/touch input.
    commandHandler.current = manualAction;
    const detach = attachNavigationInput(gl.domElement, input, gestures, manualAction, active => callbacks.current.onActiveChange(active), labelRef.current);
    callbacks.current.onReady?.(true);
    return () => {
      callbacks.current.onReady?.(false);
      detach(); transitionRef.current = null; routedMotion.current = null; actionRef.current = null;
      commandHandler.current = null;
      input.wake = input.invalidate = input.stop = () => {};
    };
  }, [enabled, camera, gl, invalidate, input, gestures, runtime, commandHandler]);

  useEffect(() => {
    if (introAttemptedRef.current || !enabled) return;
    introAttemptedRef.current = true;
    const entrance = !prefersReducedMotion && !selectedDisplay && getCinematicEntrance(displays);
    if (!entrance) return;
    introRef.current = { ...entrance, startedAt: performance.now() };
    camera.position.set(...entrance.from); camera.lookAt(...INITIAL_CAMERA_TARGET); invalidate();
  }, [enabled, prefersReducedMotion, selectedDisplay, displays, camera, invalidate]);

  useEffect(() => {
    if (!enabled) return;
    // New published placement can occupy a previous camera position. Recover to
    // the nearest free proxy boundary, never remain trapped inside new geometry.
    const obstacles = flight.filter(box => blocksHeight(box, camera.position.y));
    const safe = findSafeNavigationPoint({ x: camera.position.x, y: camera.position.z }, MUSEUM_ROOM_SIZE, obstacles);
    if (safe && (safe.x !== camera.position.x || safe.y !== camera.position.z)) {
      transitionRef.current = null; introRef.current = null; routedMotion.current = null;
      camera.position.x = safe.x; camera.position.z = safe.y; invalidate();
    }
  }, [enabled, camera, flight, invalidate]);

  useEffect(() => {
    if (guided?.hasSession || activeHotspotId || search?.request || (search?.targetId && search.targetId === selectedDisplay?.id)) { autoFocusRef.current = { id: selectedDisplay?.id, allowed: false }; return; }
    if (!enabled) { autoFocusRef.current = { id: selectedDisplay?.id, allowed: false }; return; }
    if (autoFocusRef.current.id !== selectedDisplay?.id) autoFocusRef.current = { id: selectedDisplay?.id, allowed: selectionIssuedAt > manualInputAt.current };
    if (selectedDisplay && autoFocusRef.current.allowed) actionRef.current?.('focus');
    else if (!selectedDisplay) {
      transitionRef.current = null;
      runtime.euler.setFromQuaternion(camera.quaternion, 'YXZ');
      runtime.look.yaw = runtime.goal.yaw = runtime.euler.y; runtime.look.pitch = runtime.goal.pitch = runtime.euler.x;
      modeRef.current = 'explore'; callbacks.current.onModeChange('explore');
    }
  }, [enabled, selectedDisplay, focusBounds, size.width, size.height, camera, runtime, guided?.hasSession, selectionIssuedAt, activeHotspotId, search?.targetId, search?.request]);

  const guidedRequest = guided?.request;
  useEffect(() => {
    if (routedMotion.current?.request) routedMotion.current = null;
    if (!enabled || gl.xr.isPresenting || !guidedRequest) return;
    routedMotion.current = null; transitionRef.current = null; introRef.current = null;
    input.stop();
    guidedRef.current?.onMoving(guidedRequest);
    const display = displays.find(item => item.id === guidedRequest.exhibitId);
    const view = display && getGuidedView(display, displays, guidedBounds, size.width / size.height, camera instanceof PerspectiveCamera ? camera.fov : 60);
    const motion = view && !guidedModelFailed && planRoutedMotion(camera.position, view, colliders, flight);
    if (!motion) { guidedRef.current?.onResult(guidedRequest, 'blocked'); return; }
    routedMotion.current = { ...motion, request: guidedRequest };
    modeRef.current = 'focusing'; callbacks.current.onModeChange('focusing'); invalidate();
    return () => { if (routedMotion.current?.request === guidedRequest) routedMotion.current = null; };
  }, [guidedRequest, guided?.hasSession, enabled, displays, guidedBounds, guidedModelFailed, size.width, size.height, camera, gl, input, colliders, flight, invalidate]);

  const searchRequest = search?.request;
  useEffect(() => {
    if (!enabled || gl.xr.isPresenting || !searchRequest || !searchRef.current?.isCurrent(searchRequest)) return;
    // A pending route never coexists with entrance, automatic focus or guided motion.
    routedMotion.current = null; transitionRef.current = null; introRef.current = null;
    input.stop(); autoFocusRef.current.allowed = false;
    const display = displays.find(item => item.id === searchRequest.exhibitId);
    const view = display && getGuidedView(display, displays, searchBounds, size.width / size.height,
      camera instanceof PerspectiveCamera ? camera.fov : 60);
    const motion = view && planRoutedMotion(camera.position, view, colliders, flight);
    if (!motion) {
      modeRef.current = 'explore'; callbacks.current.onModeChange('explore');
      searchRef.current?.onResult(searchRequest, 'blocked'); return;
    }
    routedMotion.current = { ...motion, searchRequest };
    modeRef.current = 'focusing'; callbacks.current.onModeChange('focusing'); invalidate();
    return () => {
      if (routedMotion.current?.searchRequest !== searchRequest) return;
      routedMotion.current = null;
      modeRef.current = 'explore'; callbacks.current.onModeChange('explore');
    };
  }, [enabled, searchRequest, displays, searchBounds, size.width, size.height, camera, gl, input, colliders, flight, invalidate]);

  const [targetX, targetY, targetZ] = hotspotTarget ?? [];
  useEffect(() => {
    if (!enabled || gl.xr.isPresenting || guidedRequest || !hotspotRequest || hotspotRequest === handledHotspotFocus.current) return;
    if (hotspotRequest.issuedAt <= manualInputAt.current) { handledHotspotFocus.current = hotspotRequest; return; }

    // Clear other camera work even while the real annotation transform is loading.
    if (introRef.current || transitionRef.current) {
      input.stop(); introRef.current = null; transitionRef.current = null;
    }
    if (modeRef.current === 'focusing' && !routedMotion.current) {
      modeRef.current = 'explore'; callbacks.current.onModeChange('explore');
    }
    if (!selectedRef.current || targetX === undefined || targetY === undefined || targetZ === undefined) return;
    const view = getGuidedView(selectedRef.current, displays, boundsRef.current, aspectRef.current,
      camera instanceof PerspectiveCamera ? camera.fov : 60, [targetX, targetY, targetZ]);
    const motion = view && planRoutedMotion(camera.position, view, colliders, flight);
    if (!motion) { handledHotspotFocus.current = hotspotRequest; return; }
    input.stop();
    routedMotion.current = { ...motion, hotspotRequest };
    modeRef.current = 'focusing'; callbacks.current.onModeChange('focusing'); invalidate();
    return () => {
      if (routedMotion.current?.hotspotRequest !== hotspotRequest) return;
      routedMotion.current = null;
      modeRef.current = 'explore'; callbacks.current.onModeChange('explore');
    };
  }, [enabled, guidedRequest, hotspotRequest, targetX, targetY, targetZ, handledHotspotFocus, displays, colliders, flight, camera, gl, input, invalidate]);
  useEffect(() => { if (routedMotion.current) invalidate(); }, [prefersReducedMotion, invalidate]);

  useFrame((_, rawDelta) => {
    if (!enabled || gl.xr.isPresenting) return;
    const motion = routedMotion.current;
    // DOM pause can cancel the request before R3F receives the next props.
    if ((motion?.request && !guidedRef.current?.isCurrent(motion.request))
      || (motion?.searchRequest && !searchRef.current?.isCurrent(motion.searchRequest))) {
      routedMotion.current = null;
      return;
    }
    const active = motion ?? transitionRef.current;
    if (active?.approach && !reducedRef.current) {
      const destination = active.approach;
      const step = NAVIGATION.walkSpeed * Math.min(rawDelta, NAVIGATION.maxDelta);
      const distance = Math.hypot(destination.x - camera.position.x, destination.z - camera.position.z);
      if (distance > 0) {
        runtime.desired.copy(destination).setY(camera.position.y);
        camera.position.lerp(runtime.desired, Math.min(1, step / distance));
      } else {
        camera.position.y = Math.max(destination.y, camera.position.y - step);
      }
      if (camera.position.distanceToSquared(destination) < 1e-10) active.approach = null;
      if (transitionRef.current) transitionRef.current.startedAt = performance.now();
      invalidate();
      return;
    }
    if (motion) {
      if (motion.hotspotRequest) handledHotspotFocus.current = motion.hotspotRequest;
      motion.elapsed = advanceGuidedTime(motion.elapsed, rawDelta, true);
      const progress = reducedRef.current || motion.duration === 0 ? 1 : Math.min(1, motion.elapsed / motion.duration);
      const sample = sampleGuidedPath(motion.path, motion.path.duration * progress);
      const height = progress * progress * (3 - 2 * progress);
      camera.position.set(sample.x, motion.fromY + (motion.toY - motion.fromY) * height, sample.y);
      const ahead = sampleGuidedDistance(motion.path, sample.distance + 0.7);
      runtime.target.set(ahead.x, camera.position.y, ahead.y);
      const blend = Math.max(0, Math.min(1, 1 - (motion.path.length - sample.distance) / 2));
      runtime.target.lerp(motion.target, blend * blend * (3 - 2 * blend));
      if (progress === 1) runtime.target.copy(motion.target);
      runtime.rotation.setFromRotationMatrix(runtime.matrix.lookAt(camera.position, runtime.target, camera.up));
      runtime.desiredEuler.setFromQuaternion(runtime.rotation, 'YXZ');
      runtime.euler.setFromQuaternion(camera.quaternion, 'YXZ');
      const yaw = Math.atan2(Math.sin(runtime.desiredEuler.y - runtime.euler.y), Math.cos(runtime.desiredEuler.y - runtime.euler.y));
      const pitch = runtime.desiredEuler.x - runtime.euler.x;
      const angle = Math.hypot(yaw, pitch);
      const fraction = reducedRef.current ? 1 : Math.min(1, GUIDED_MOTION.turnSpeed * Math.min(NAVIGATION.maxDelta, rawDelta) / (angle || 1));
      runtime.euler.set(runtime.euler.x + pitch * fraction, runtime.euler.y + yaw * fraction, 0, 'YXZ');
      camera.quaternion.setFromEuler(runtime.euler);
      runtime.look.yaw = runtime.goal.yaw = runtime.euler.y; runtime.look.pitch = runtime.goal.pitch = runtime.euler.x;
      if (progress === 1 && (reducedRef.current || angle < 0.001)) {
        routedMotion.current = null; modeRef.current = 'inspect'; callbacks.current.onModeChange('inspect');
        if (motion.request) guidedRef.current?.onResult(motion.request, 'arrived');
        if (motion.searchRequest) searchRef.current?.onResult(motion.searchRequest, 'arrived');
      } else invalidate();
      return;
    }
    const intro = introRef.current;
    if (intro && !prefersReducedMotion) {
      const next = cinematicPosition(intro.from, intro.to, performance.now() - intro.startedAt);
      camera.position.set(...next.position); camera.lookAt(...INITIAL_CAMERA_TARGET);
      runtime.euler.setFromQuaternion(camera.quaternion, 'YXZ');
      runtime.look.yaw = runtime.goal.yaw = runtime.euler.y; runtime.look.pitch = runtime.goal.pitch = runtime.euler.x;
      if (next.done) introRef.current = null; else invalidate();
      return;
    }
    if (prefersReducedMotion) introRef.current = null;
    const transition = transitionRef.current;
    if (transition) {
      const progress = reducedRef.current ? 1 : Math.min(1, (performance.now() - transition.startedAt) / 550);
      const eased = progress * progress * (3 - 2 * progress);
      runtime.desired.lerpVectors(transition.fromPosition, transition.toPosition, eased);
      const distance = transition.totalLength * eased;
      let segment = 1;
      while (segment < transition.path.length - 1 && transition.lengths[segment] < distance) segment++;
      const from = transition.path[segment - 1], to = transition.path[segment];
      const fraction = Math.min(1, (distance - transition.lengths[segment - 1]) / (transition.lengths[segment] - transition.lengths[segment - 1] || 1));
      camera.position.set(from.x + (to.x - from.x) * fraction, runtime.desired.y, from.y + (to.y - from.y) * fraction);
      runtime.target.lerpVectors(transition.fromTarget, transition.toTarget, eased); camera.lookAt(runtime.target);
      if (progress < 1) invalidate();
      else {
        transitionRef.current = null; modeRef.current = 'inspect'; callbacks.current.onModeChange('inspect');
        runtime.euler.setFromQuaternion(camera.quaternion, 'YXZ');
        runtime.look.yaw = runtime.goal.yaw = runtime.euler.y; runtime.look.pitch = runtime.goal.pitch = runtime.euler.x;
      }
      return;
    }
    const delta = Math.min(NAVIGATION.maxDelta, rawDelta);
    const keys = input.keys;
    runtime.movement.x = Number(keys.has('KeyD')) - Number(keys.has('KeyA')) + input.joystick.x;
    runtime.movement.y = Number(keys.has('KeyW')) - Number(keys.has('KeyS')) + input.joystick.y;
    runtime.movement.lift = Number(keys.has('KeyE') || keys.has('Space') || input.lift > 0)
      - Number(keys.has('KeyQ') || input.lift < 0);
    // A tap or screen-reader activation may finish between two demand frames.
    if (input.liftTap && !input.lift) moveWithCollisions(camera.position, 0, 0, FLIGHT_ROOM, flight, input.liftTap * NAVIGATION.liftStep);
    input.liftTap = 0;
    applyLook(runtime.goal, input.look.x, input.look.y, 1); input.look.x = input.look.y = 0;
    const hasLook = Math.abs(runtime.goal.yaw - runtime.look.yaw) + Math.abs(runtime.goal.pitch - runtime.look.pitch) > 0.00001;
    if (hasLook) {
      const blend = reducedRef.current ? 1 : 1 - Math.exp(-24 * delta);
      runtime.look.yaw += (runtime.goal.yaw - runtime.look.yaw) * blend;
      runtime.look.pitch += (runtime.goal.pitch - runtime.look.pitch) * blend;
      runtime.euler.set(runtime.look.pitch, runtime.look.yaw, 0, 'YXZ'); camera.quaternion.setFromEuler(runtime.euler);
    }
    const hasMovement = stepMovement(camera.position, runtime.velocity, runtime.movement, runtime.look.yaw,
      keys.has('ShiftLeft') || keys.has('ShiftRight'), delta, FLIGHT_ROOM, flight);
    if (hasLook || hasMovement) invalidate();
  });
  return null;
}
