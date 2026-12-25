import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber/native';
import { Vector3, type PerspectiveCamera } from 'three';
import { pickGallerySurface } from '../scene3d/galleryPicking';
import { findSafeNavigationPoint } from '../scene3d/museumCollision';
import { NAVIGATION, type NavigationCollider } from '../scene3d/museumNavigation';
import { MUSEUM_ROOM_SIZE } from '../scene3d/museumTypes';
import { VrCursor } from './VrCursor';
import { DwellTimer, resolveGazeTarget, type VrGazeTarget } from './vrGaze';
import { headingOf } from './vrHeadPose';
import type { VrOptics } from './vrOptics';
import type { VrSession } from './VrSession';
import { VrStereoRenderer, type VrRenderer } from './VrStereoRenderer';

/** Dò tia qua cả phòng tốn CPU, và mắt không đổi mục tiêu nhanh hơn mức này. */
const PICK_INTERVAL = 0.1;
/** Tối màn hình khi đổi chỗ để người xem không bị chóng mặt. */
const FADE_SECONDS = 0.16;
const IDLE_DISTANCE = 3;

export interface VrRigProps {
  session: VrSession;
  optics: VrOptics;
  /** Mặt bằng đi bộ, cùng loại vật cản với chế độ VR trên web. */
  colliders: readonly NavigationCollider[];
  onSelect: (exhibitId: string, hotspotId?: string) => void;
  onMove?: () => void;
  onHoldSide?: (side: 1 | -1) => void;
}

/** Thay bộ điều khiển camera cảm ứng khi xem bằng kính: đầu quyết định hướng nhìn, ánh nhìn để chọn và đi. */
export function VrRig({ session, optics, colliders, onSelect, onMove, onHoldSide }: VrRigProps) {
  const { gl, scene, size, invalidate, camera: defaultCamera } = useThree();
  const camera = defaultCamera as PerspectiveCamera;
  const cursor = useMemo(() => new VrCursor(), []);
  const stereo = useRef<VrStereoRenderer | null>(null);
  const state = useRef({
    dwell: new DwellTimer(),
    gaze: new Vector3(),
    target: null as VrGazeTarget | null,
    distance: IDLE_DISTANCE,
    sincePick: PICK_INTERVAL,
    fade: 0,
    destination: null as { x: number; z: number } | null,
    side: 1 as 1 | -1,
  });

  useLayoutEffect(() => {
    const safe = findSafeNavigationPoint({ x: camera.position.x, y: camera.position.z }, MUSEUM_ROOM_SIZE, colliders);
    camera.position.set(safe?.x ?? camera.position.x, NAVIGATION.eyeHeight, safe?.y ?? camera.position.z);
  }, [camera, colliders]);

  useLayoutEffect(() => {
    session.start(headingOf(camera.quaternion) ?? 0);
    invalidate();
    return () => {
      // Trả camera về tư thế đứng thẳng cho bộ điều khiển cảm ứng.
      camera.rotation.set(0, headingOf(camera.quaternion) ?? 0, 0, 'YXZ');
      invalidate();
    };
  }, [camera, invalidate, session]);

  useLayoutEffect(() => {
    const renderer = new VrStereoRenderer(gl as VrRenderer, optics);
    stereo.current = renderer;
    return () => {
      stereo.current = null;
      renderer.dispose();
    };
  }, [gl, optics]);

  useEffect(() => () => cursor.dispose(), [cursor]);

  // Mức ưu tiên lớn hơn 0: Fiber ngừng tự vẽ, khung hình do VrStereoRenderer vẽ.
  useFrame((_state, rawDelta) => {
    const delta = Number.isFinite(rawDelta) ? Math.max(0, Math.min(0.1, rawDelta)) : 0;
    const current = state.current;
    const { dwell, gaze } = current;

    if (current.destination && current.fade <= 0) {
      camera.position.set(current.destination.x, NAVIGATION.eyeHeight, current.destination.z);
      current.destination = null;
      current.sincePick = PICK_INTERVAL;
      dwell.reset();
      onMove?.();
    }
    const step = delta / FADE_SECONDS;
    current.fade = current.destination ? Math.max(0, current.fade - step) : Math.min(1, current.fade + step);

    camera.quaternion.copy(session.pose.update(delta));
    gaze.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const side = session.pose.holdSide(current.side);
    if (side !== current.side) {
      current.side = side;
      onHoldSide?.(side);
    }

    current.sincePick += delta;
    if (current.sincePick >= PICK_INTERVAL) {
      current.sincePick = 0;
      const hit = pickGallerySurface(scene, camera, size, size.width / 2, size.height / 2);
      current.target = resolveGazeTarget(hit, camera.position, colliders);
      current.distance = hit?.distance ?? IDLE_DISTANCE;
    }

    const reached = dwell.update(current.target, delta);
    const fired = (session.consumeTap() && dwell.confirm()) || reached;
    const { target } = current;
    if (fired && !current.destination) {
      if (target?.kind === 'exhibit') onSelect(target.exhibitId, target.hotspotId);
      else if (target?.kind === 'floor') current.destination = { x: target.x, z: target.z };
    }

    cursor.update(camera, gaze, current.distance, target, dwell.progress);
    stereo.current?.render(scene, camera, current.fade);
    invalidate();
  }, 1);

  return <primitive object={cursor.group} />;
}
