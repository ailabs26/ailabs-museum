import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber/native';
import { Euler, PerspectiveCamera, Vector3 } from 'three';
import type { GuidedCameraBinding, GuidedCameraRequest } from '../tour/useGuidedCameraTour';
import { getGuidedView, type ModelFocusBounds } from './guidedCameraView';
import type { HotspotStorySelection } from './hotspotStory';
import { MUSEUM_ROOM_SIZE, type MuseumDisplay } from './museumTypes';
import {
  INITIAL_CAMERA_POSITION,
  INITIAL_CAMERA_TARGET,
  NAVIGATION,
  applyLook,
  getMuseumFov,
  stepMovement,
  type CameraAction,
  type MovePositionHandler,
  type NavigationCollider,
  type NavigationInput,
  type NavigationVector,
  type Vec3Tuple,
} from './museumNavigation';
import {
  blocksHeight,
  findSafeNavigationPoint,
  moveWithCollisions,
  planExhibitFocusRoute,
  planHotspotFocusRoute,
  sampleFocusRoute,
  type PlannedFocusRoute,
} from './museumCollision';

export interface FocusExhibitRequest {
  exhibit: MuseumDisplay;
  displays: readonly MuseumDisplay[];
  issuedAt: number;
}

export interface FocusHotspotRequest {
  kind: 'hotspot';
  selection: HotspotStorySelection;
  manualInputVersion: number;
  /** null while the selected model loads, unavailable when no authored target can be resolved. */
  geometry: null | 'unavailable' | {
    exhibit: MuseumDisplay;
    displays: readonly MuseumDisplay[];
    target: Vec3Tuple;
    bounds?: ModelFocusBounds;
  };
}

export interface TouchCameraControllerProps {
  input: NavigationInput;
  commandHandler: MutableRefObject<((action: CameraAction) => void) | null>;
  reducedMotion?: boolean;
  colliders?: readonly NavigationCollider[];
  moveHandler?: MovePositionHandler;
  focusRequest?: FocusExhibitRequest | FocusHotspotRequest | null;
  guidedCamera?: GuidedCameraBinding;
  displays?: readonly MuseumDisplay[];
  modelBounds?: ReadonlyMap<string, ModelFocusBounds>;
  /** Phòng đã vẽ khung đầu; trước đó JS thread còn bận biên dịch shader nên chưa nhận tour. */
  roomReady?: boolean;
}

interface ActiveFocusTransition {
  route: PlannedFocusRoute;
  fromY: number;
  orientation:
    | { kind: 'exhibit'; fromTarget: Vector3; toTarget: Vector3 }
    | {
      kind: 'hotspot';
      yaw: number;
      pitch: number;
      yawDelta: number;
      pitchDelta: number;
      nextWaypoint: number;
      canReframeReducedFocus: boolean;
    };
  elapsed: number;
  durationSec: number;
  guidedRequest?: GuidedCameraRequest;
}

const NO_COLLIDERS: readonly NavigationCollider[] = [];

function hasManualInput(input: NavigationInput): boolean {
  return input.look.x !== 0 || input.look.y !== 0 || input.joystick.x !== 0 ||
    input.joystick.y !== 0 || input.dolly !== 0 || input.lift !== 0;
}

function focusDuration(route: PlannedFocusRoute): number {
  return Math.max(0.55, Math.min(2.2, route.totalLength / 3.2));
}

/**
 * Bộ điều khiển camera cảm ứng + va chạm + lộ trình di chuyển an toàn trong phòng 3D
 * (MOB-E6-05, MOB-E6-06, MOB-E7-04).
 */
export function TouchCameraController({
  input,
  commandHandler,
  reducedMotion = false,
  colliders = NO_COLLIDERS,
  moveHandler = moveWithCollisions,
  focusRequest = null,
  guidedCamera,
  displays = [],
  modelBounds,
  roomReady = true,
}: TouchCameraControllerProps) {
  const { camera, size, invalidate } = useThree();
  const transitionRef = useRef<ActiveFocusTransition | null>(null);
  const lastHandledExhibitRef = useRef<number>(-1);
  const lastGuidedRequestRef = useRef<GuidedCameraRequest | null>(null);
  const guidedCameraRef = useRef(guidedCamera);
  guidedCameraRef.current = guidedCamera;
  const hasGuidedCamera = Boolean(guidedCamera);
  const currentHotspotRef = useRef<HotspotStorySelection | null>(null);
  const settledHotspotsRef = useRef(new WeakSet<HotspotStorySelection>());
  const reducedFocusRef = useRef<{ selection: HotspotStorySelection; aspect: number } | null>(null);
  const hotspotRequest = focusRequest && 'kind' in focusRequest ? focusRequest : null;
  const hotspot = hotspotRequest?.selection ?? null;
  const hotspotGeometry = hotspotRequest?.geometry;
  const manualInputVersion = hotspotRequest?.manualInputVersion;
  const exhibitFocus = focusRequest && !('kind' in focusRequest) ? focusRequest : null;
  const aspect = size.width > 0 && size.height > 0 ? size.width / size.height : 0;

  const runtime = useMemo(
    () => ({
      velocity: new Vector3(),
      euler: new Euler(0, 0, 0, 'YXZ'),
      look: { yaw: 0, pitch: 0 },
      goal: { yaw: 0, pitch: 0 },
      direction: new Vector3(),
      lerpTarget: new Vector3(),
    }),
    [],
  );

  const syncLookFromCamera = useCallback(() => {
    runtime.euler.setFromQuaternion(camera.quaternion, 'YXZ');
    runtime.look.yaw = runtime.goal.yaw = runtime.euler.y;
    runtime.look.pitch = runtime.goal.pitch = runtime.euler.x;
  }, [camera, runtime]);

  const clearTransition = useCallback(() => {
    if (!transitionRef.current) return;
    transitionRef.current = null;
    syncLookFromCamera();
  }, [syncLookFromCamera]);

  const cancelFocus = useCallback(() => {
    input.manualInputVersion += 1;
    reducedFocusRef.current = null;
    const selection = currentHotspotRef.current;
    if (selection) settledHotspotsRef.current.add(selection);
    if (guidedCamera?.hasSession) guidedCamera.onManual();
    clearTransition();
  }, [clearTransition, guidedCamera, input]);

  // Điều chỉnh FOV tự động theo tỷ lệ màn hình dọc/ngang mobile.
  useLayoutEffect(() => {
    if (camera instanceof PerspectiveCamera && aspect > 0) {
      camera.fov = getMuseumFov(aspect);
      camera.updateProjectionMatrix();
      invalidate();
    }
  }, [camera, aspect, invalidate]);

  // Nếu dữ liệu phòng/bục cập nhật và camera bị kẹt bên trong bục -> tự đẩy ra biên an toàn gần nhất.
  useLayoutEffect(() => {
    const safe = findSafeNavigationPoint(
      { x: camera.position.x, y: camera.position.z },
      MUSEUM_ROOM_SIZE,
      colliders.filter(box => blocksHeight(box, camera.position.y)),
    );
    if (safe && (safe.x !== camera.position.x || safe.y !== camera.position.z)) {
      clearTransition();
      camera.position.x = safe.x;
      camera.position.z = safe.y;
      invalidate();
    }
  }, [camera, clearTransition, colliders, invalidate]);

  useEffect(() => {
    const { stop: previousStop, wake: previousWake } = input;
    const stop = () => {
      cancelFocus();
      input.joystick.x = 0;
      input.joystick.y = 0;
      input.look.x = 0;
      input.look.y = 0;
      input.dolly = 0;
      input.lift = 0;
      runtime.velocity.set(0, 0, 0);
      syncLookFromCamera();
    };

    input.stop = stop;
    input.wake = () => {
      cancelFocus();
      invalidate();
    };
    // Canvas applies its initial look direction in onCreated before this effect runs.
    syncLookFromCamera();

    commandHandler.current = (action: CameraAction) => {
      invalidate();
      if (action === 'reset') {
        stop();
        const safe = findSafeNavigationPoint(
          { x: INITIAL_CAMERA_POSITION[0], y: INITIAL_CAMERA_POSITION[2] },
          MUSEUM_ROOM_SIZE,
          colliders,
        );
        camera.position.set(
          safe?.x ?? INITIAL_CAMERA_POSITION[0],
          INITIAL_CAMERA_POSITION[1],
          safe?.y ?? INITIAL_CAMERA_POSITION[2],
        );
        camera.lookAt(...INITIAL_CAMERA_TARGET);
        syncLookFromCamera();
        return;
      }

      cancelFocus();
      if (action === 'raise' || action === 'lower') {
        moveHandler(camera.position, 0, 0, MUSEUM_ROOM_SIZE, colliders, action === 'raise' ? 0.45 : -0.45);
        return;
      }
      if (action === 'forward' || action === 'back') {
        const step = action === 'forward' ? 0.6 : -0.6;
        moveHandler(
          camera.position,
          -Math.sin(runtime.look.yaw) * step,
          -Math.cos(runtime.look.yaw) * step,
          MUSEUM_ROOM_SIZE,
          colliders,
        );
        return;
      }

      applyLook(
        runtime.goal,
        action === 'left' ? -45 : action === 'right' ? 45 : 0,
        action === 'up' ? -24 : action === 'down' ? 24 : 0,
        NAVIGATION.touchSensitivity,
      );
      runtime.look.yaw = runtime.goal.yaw;
      runtime.look.pitch = runtime.goal.pitch;
      runtime.euler.set(runtime.look.pitch, runtime.look.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(runtime.euler);
    };

    return () => {
      commandHandler.current = null;
      input.stop = previousStop;
      input.wake = previousWake;
    };
  }, [camera, cancelFocus, colliders, commandHandler, input, invalidate, moveHandler, runtime, syncLookFromCamera]);

  useLayoutEffect(() => () => {
    transitionRef.current = null;
  }, []);

  useEffect(() => {
    if (!hasGuidedCamera || !roomReady) return;
    guidedCameraRef.current?.onReady(true);
    return () => {
      guidedCameraRef.current?.onReady(false);
    };
  }, [hasGuidedCamera, roomReady]);

  useLayoutEffect(() => {
    const request = guidedCamera?.request ?? null;
    if (!request) {
      lastGuidedRequestRef.current = null;
      return;
    }
    if (request === lastGuidedRequestRef.current || !guidedCamera?.isCurrent(request)) return;
    lastGuidedRequestRef.current = request;

    const exhibit = displays.find((item) => item.id === request.exhibitId);
    if (!exhibit || !(camera instanceof PerspectiveCamera) || aspect <= 0) {
      guidedCamera.onResult(request, 'blocked');
      return;
    }

    const view = getGuidedView(exhibit, displays, modelBounds?.get(exhibit.id), aspect, camera.fov);
    const route = view && planHotspotFocusRoute(
      [camera.position.x, camera.position.y, camera.position.z],
      view,
      colliders,
      MUSEUM_ROOM_SIZE,
    );
    if (!view || !route) {
      guidedCamera.onResult(request, 'blocked');
      return;
    }

    guidedCamera.onMoving(request);
    invalidate();
    runtime.velocity.set(0, 0, 0);
    const toTarget = new Vector3(...view.target);

    if (reducedMotion) {
      camera.position.set(...view.position);
      camera.lookAt(toTarget);
      transitionRef.current = null;
      syncLookFromCamera();
      guidedCamera.onResult(request, 'arrived');
      return;
    }

    camera.getWorldDirection(runtime.direction);
    const fromTarget = camera.position
      .clone()
      .addScaledVector(runtime.direction, Math.max(1, camera.position.distanceTo(toTarget)));

    transitionRef.current = {
      route,
      fromY: camera.position.y,
      orientation: { kind: 'exhibit', fromTarget, toTarget },
      elapsed: 0,
      durationSec: focusDuration(route),
      guidedRequest: request,
    };
  }, [aspect, camera, colliders, displays, guidedCamera, invalidate, modelBounds, reducedMotion, runtime, syncLookFromCamera]);

  // Native layout can deliver the story panel's aspect after the first reduced-motion frame.
  // Recheck that attempt once. Normal completion and manual cancellation stay settled.
  useLayoutEffect(() => {
    if (!reducedMotion) reducedFocusRef.current = null;
    const previous = currentHotspotRef.current;
    if (previous && previous !== hotspot) {
      reducedFocusRef.current = null;
      settledHotspotsRef.current.add(previous);
      if (transitionRef.current?.orientation.kind === 'hotspot') clearTransition();
    }
    currentHotspotRef.current = hotspot;
    const reducedFocus = reducedFocusRef.current;
    const reframe = reducedFocus?.selection === hotspot && aspect > 0 && reducedFocus.aspect !== aspect;
    if (!hotspot || (settledHotspotsRef.current.has(hotspot) && !reframe)) return;
    if (reframe) reducedFocusRef.current = null;

    clearTransition();
    if (
      hotspotGeometry === 'unavailable' ||
      hasManualInput(input) ||
      manualInputVersion !== input.manualInputVersion
    ) {
      settledHotspotsRef.current.add(hotspot);
      return;
    }
    if (!hotspotGeometry || !(camera instanceof PerspectiveCamera) || aspect <= 0) return;

    const { exhibit, displays, bounds, target } = hotspotGeometry;
    const view = getGuidedView(exhibit, displays, bounds, aspect, camera.fov, target);
    const route = view && planHotspotFocusRoute(
      [camera.position.x, camera.position.y, camera.position.z],
      view,
      colliders,
      MUSEUM_ROOM_SIZE,
    );
    if (!view || !route) {
      settledHotspotsRef.current.add(hotspot);
      if (reducedMotion && !reframe) reducedFocusRef.current = { selection: hotspot, aspect };
      return;
    }

    invalidate();
    runtime.velocity.set(0, 0, 0);
    syncLookFromCamera();
    const [destX, destY, destZ] = view.position;
    const dx = target[0] - destX;
    const dy = target[1] - destY;
    const dz = target[2] - destZ;
    const horizontal = Math.hypot(dx, dz);
    const yaw = runtime.look.yaw;
    const pitch = runtime.look.pitch;
    const turn = horizontal > 0 ? Math.atan2(-dx, -dz) - yaw : 0;
    transitionRef.current = {
      route,
      fromY: camera.position.y,
      orientation: {
        kind: 'hotspot',
        yaw,
        pitch,
        yawDelta: Math.atan2(Math.sin(turn), Math.cos(turn)),
        pitchDelta: Math.atan2(dy, horizontal) - pitch,
        nextWaypoint: 1,
        canReframeReducedFocus: !reframe,
      },
      elapsed: 0,
      durationSec: focusDuration(route),
    };
  }, [aspect, camera, clearTransition, colliders, hotspot, hotspotGeometry, input, invalidate, manualInputVersion, reducedMotion, runtime, syncLookFromCamera]);

  // Lập lộ trình không va chạm khi người dùng chọn "Đến gần hiện vật".
  useLayoutEffect(() => {
    if (!exhibitFocus || exhibitFocus.issuedAt === lastHandledExhibitRef.current) return;
    lastHandledExhibitRef.current = exhibitFocus.issuedAt;

    const { exhibit, displays: roomDisplays } = exhibitFocus;
    const from: Vec3Tuple = [camera.position.x, camera.position.y, camera.position.z];
    const view = exhibit.presentation && camera instanceof PerspectiveCamera
      ? getGuidedView(exhibit, roomDisplays, modelBounds?.get(exhibit.id), aspect, camera.fov)
      : null;
    const route = exhibit.presentation
      ? view && planHotspotFocusRoute(from, view, colliders)
      : planExhibitFocusRoute(from, exhibit, roomDisplays);
    if (!route) return;

    invalidate();
    runtime.velocity.set(0, 0, 0);
    const toTarget = new Vector3(...route.target);

    if (reducedMotion) {
      const dest = sampleFocusRoute(route, 1);
      camera.position.set(dest.x, route.destinationY, dest.y);
      camera.lookAt(toTarget);
      transitionRef.current = null;
      syncLookFromCamera();
      return;
    }

    camera.getWorldDirection(runtime.direction);
    const fromTarget = camera.position
      .clone()
      .addScaledVector(runtime.direction, Math.max(1, camera.position.distanceTo(toTarget)));

    transitionRef.current = {
      route,
      fromY: camera.position.y,
      orientation: { kind: 'exhibit', fromTarget, toTarget },
      elapsed: 0,
      durationSec: focusDuration(route),
    };
  }, [aspect, camera, colliders, exhibitFocus, invalidate, modelBounds, reducedMotion, runtime, syncLookFromCamera]);

  useFrame((_state, rawDelta) => {
    const delta = Number.isFinite(rawDelta) ? Math.max(0, Math.min(NAVIGATION.maxDelta, rawDelta)) : 0;

    if (hasManualInput(input)) cancelFocus();

    const activeTransition = transitionRef.current;
    if (activeTransition) {
      // When hovering over an exhibit, clear its footprint before descending.
      const entry = activeTransition.route.path[0]!;
      if (!reducedMotion && activeTransition.elapsed === 0) {
        const dx = entry.x - camera.position.x;
        const dz = entry.y - camera.position.z;
        const distance = Math.hypot(dx, dz);
        if (distance > 1e-6) {
          const fraction = Math.min(1, NAVIGATION.walkSpeed * delta / distance);
          camera.position.x += dx * fraction;
          camera.position.z += dz * fraction;
          invalidate();
          return;
        }
      }
      // The planned route is collision-free, so slow devices may take larger steps and still arrive on time.
      // The first delta can cover idle time before the flight, so it keeps the normal cap.
      activeTransition.elapsed += activeTransition.elapsed > 0 && Number.isFinite(rawDelta)
        ? Math.max(0, Math.min(NAVIGATION.maxFlightDelta, rawDelta))
        : delta;
      const { orientation, route } = activeTransition;
      const progress = reducedMotion && orientation.kind === 'hotspot'
        ? 1
        : Math.min(1, activeTransition.elapsed / activeTransition.durationSec);
      let eased = progress * progress * (3 - 2 * progress);
      let waypoint: NavigationVector | undefined;
      // Render every intermediate waypoint before sampling the next segment so a frame cannot cut a corner.
      if (orientation.kind === 'hotspot' && !reducedMotion && orientation.nextWaypoint < route.path.length - 1) {
        const index = orientation.nextWaypoint;
        const distance = route.lengths[index]!;
        if (distance <= eased * route.totalLength) {
          waypoint = route.path[index];
          eased = distance / route.totalLength;
          orientation.nextWaypoint += 1;
        }
      }

      const finished = progress === 1 && !waypoint;
      const pos = waypoint ?? sampleFocusRoute(route, eased);
      const y = finished
        ? route.destinationY
        : activeTransition.fromY + (route.destinationY - activeTransition.fromY) * eased;
      camera.position.set(pos.x, y, pos.y);
      if (orientation.kind === 'hotspot') {
        // Blend the shortest yaw arc and pitch directly, keeping roll zero throughout the route.
        runtime.euler.set(
          orientation.pitch + orientation.pitchDelta * eased,
          orientation.yaw + orientation.yawDelta * eased,
          0,
          'YXZ',
        );
        camera.quaternion.setFromEuler(runtime.euler);
      } else {
        runtime.lerpTarget.lerpVectors(orientation.fromTarget, orientation.toTarget, eased);
        camera.lookAt(runtime.lerpTarget);
      }

      if (!finished) invalidate();
      else {
        const selection = currentHotspotRef.current;
        if (orientation.kind === 'hotspot' && selection) {
          settledHotspotsRef.current.add(selection);
          if (reducedMotion && orientation.canReframeReducedFocus) {
            reducedFocusRef.current = { selection, aspect };
          }
        }
        const completedGuided = activeTransition.guidedRequest;
        clearTransition();
        if (completedGuided && guidedCamera?.isCurrent(completedGuided)) {
          guidedCamera.onResult(completedGuided, 'arrived');
        }
      }
      return;
    }

    if (input.look.x !== 0 || input.look.y !== 0) {
      applyLook(runtime.goal, input.look.x, input.look.y, 1);
      input.look.x = 0;
      input.look.y = 0;
    }

    const lookDelta =
      Math.abs(runtime.goal.yaw - runtime.look.yaw) +
      Math.abs(runtime.goal.pitch - runtime.look.pitch);
    if (lookDelta > 1e-5) {
      const blend = reducedMotion ? 1 : 1 - Math.exp(-24 * delta);
      runtime.look.yaw += (runtime.goal.yaw - runtime.look.yaw) * blend;
      runtime.look.pitch += (runtime.goal.pitch - runtime.look.pitch) * blend;
      runtime.euler.set(runtime.look.pitch, runtime.look.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(runtime.euler);
    }

    if (input.dolly !== 0) {
      const step = input.dolly;
      input.dolly = 0;
      moveHandler(
        camera.position,
        -Math.sin(runtime.look.yaw) * step,
        -Math.cos(runtime.look.yaw) * step,
        MUSEUM_ROOM_SIZE,
        colliders,
      );
    }

    const moving = stepMovement(
      camera.position,
      runtime.velocity,
      input.joystick,
      runtime.look.yaw,
      input.sprint,
      delta,
      MUSEUM_ROOM_SIZE,
      colliders,
      moveHandler,
      input.lift,
    );
    // Keep drawing through inertia, then let the native controls run without idle GL work.
    if (moving || (!reducedMotion && lookDelta > 1e-5)) invalidate();
  });

  return null;
}
