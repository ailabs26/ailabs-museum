import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ActionIcon, Button } from '@mantine/core';
import { IconMinus, IconPlus, IconRotate } from '@tabler/icons-react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Group, MathUtils, PMREMGenerator, PerspectiveCamera, Spherical, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { disposeModel } from '@/helpers/glbAsset';
import { loadMuseumModel } from '@/helpers/loadMuseumModel';
import { orientedNormalization, type ModelNormalization } from '@/helpers/modelNormalization';
import type { PublicModel } from '@/validations/roomSchema';
import { usePublicT } from '@/core/i18n/public-locale';
import classes from './ObjectViewer.module.css';

type StageState = { status: 'loading'; percent: number } | { status: 'error' } | { status: 'ready'; scene: Group; fit: ModelNormalization };
interface StageCommands { zoom: (factor: number) => void; turn: (azimuth: number, polar: number) => void; reset: () => void }

const ZOOM_STEP = 1.3;
const TURN_STEP = Math.PI / 12;

/** Tải mô hình như phòng 3D (kiểm checksum, gỡ mesh bất thường); hủy tải và giải phóng GPU khi rời khung. */
function useObjectModel(model: PublicModel, rotation: MuseumDisplay['rotation'], attempt: number): StageState {
  const [state, setState] = useState<StageState>({ status: 'loading', percent: 0 });
  const latest = useRef({ model, rotation });
  latest.current = { model, rotation };
  useEffect(() => {
    const controller = new AbortController();
    let dispose: (() => void) | undefined;
    setState({ status: 'loading', percent: 0 });
    loadMuseumModel(latest.current.model, controller.signal, (ratio) => {
      if (!controller.signal.aborted) setState({ status: 'loading', percent: Math.round(ratio * 100) });
    }).then((loaded) => {
      dispose = () => disposeModel(loaded.scenes);
      if (controller.signal.aborted) { dispose(); return; }
      const scene = loaded.scene as Group;
      setState({ status: 'ready', scene, fit: orientedNormalization(scene, latest.current.rotation ?? [0, 0, 0]) });
    }).catch(() => { if (!controller.signal.aborted) setState({ status: 'error' }); });
    return () => { controller.abort(); dispose?.(); };
  }, [model.url, attempt]);
  return state;
}

/** Ánh sáng phản chiếu kiểu phòng chụp, để kim loại và men gốm không bị đen. */
function StudioLight() {
  const { gl, scene, invalidate } = useThree();
  useEffect(() => {
    const generator = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const environment = generator.fromScene(room, 0.04);
    scene.environment = environment.texture;
    invalidate();
    return () => { scene.environment = null; environment.dispose(); room.dispose(); generator.dispose(); };
  }, [gl, scene, invalidate]);
  return <directionalLight position={[3, 5, 4]} intensity={1.6} />;
}

function OrbitRig({ fit, onReady }: { fit: ModelNormalization; onReady: (commands: StageCommands | null) => void }) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const aspect = useThree((state) => state.size.width / state.size.height);
  const controlsRef = useRef<OrbitControls | null>(null);
  const distanceRef = useRef<number | null>(null);
  const isNarrow = aspect < 1;

  useEffect(() => {
    // Lùi vừa đủ để cả hiện vật nằm trong khung, kể cả màn hình dọc.
    const vertical = MathUtils.degToRad(camera.fov) / 2;
    const half = isNarrow ? Math.atan(Math.tan(vertical) * camera.aspect) : vertical;
    const distance = fit.radius / Math.sin(half);
    const target = new Vector3(...fit.center);
    camera.position.set(0.5, 0.3, 1).normalize().multiplyScalar(distance).add(target);
    const controls = new OrbitControls(camera, gl.domElement);
    controls.target.copy(target);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minDistance = fit.radius * 0.9;
    controls.maxDistance = distance * 1.6;
    controls.autoRotateSpeed = 1.2;
    const canSpin = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    controls.autoRotate = canSpin;
    // Khách đã tự cầm lấy hiện vật thì thôi tự xoay.
    const handleStart = () => { controls.autoRotate = false; distanceRef.current = null; };
    const handleChange = () => invalidate();
    controls.addEventListener('start', handleStart);
    controls.addEventListener('change', handleChange);
    controls.update();
    controls.saveState();
    controlsRef.current = controls;

    onReady({
      zoom: (factor) => {
        controls.autoRotate = false;
        const current = distanceRef.current ?? controls.getDistance();
        distanceRef.current = MathUtils.clamp(current * factor, controls.minDistance, controls.maxDistance);
        invalidate();
      },
      turn: (azimuth, polar) => {
        controls.autoRotate = false;
        const offset = camera.position.clone().sub(controls.target);
        const angle = new Spherical().setFromVector3(offset);
        angle.theta += azimuth;
        angle.phi = MathUtils.clamp(angle.phi + polar, 0.05, Math.PI - 0.05);
        camera.position.copy(controls.target).add(offset.setFromSpherical(angle));
        invalidate();
      },
      reset: () => { distanceRef.current = null; controls.reset(); controls.autoRotate = canSpin; invalidate(); },
    });
    return () => { onReady(null); controls.removeEventListener('start', handleStart); controls.removeEventListener('change', handleChange); controls.dispose(); controlsRef.current = null; };
  }, [camera, gl, fit, isNarrow, invalidate, onReady]);

  useFrame((_, elapsed) => {
    const delta = Math.min(elapsed, 0.05); // Khung hình đầu sau lúc nghỉ có thể rất dài.
    const controls = controlsRef.current;
    if (!controls) return;
    if (distanceRef.current !== null) {
      const next = MathUtils.damp(controls.getDistance(), distanceRef.current, 9, delta);
      camera.position.sub(controls.target).setLength(next).add(controls.target);
      if (Math.abs(next - distanceRef.current) < 0.005) distanceRef.current = null;
    }
    // Quán tính, tự xoay hoặc đang phóng to thì vẽ tiếp; đứng yên thì nghỉ để đỡ tốn pin.
    if (controls.update(delta) || controls.autoRotate || distanceRef.current !== null) invalidate();
  });
  return null;
}

/** Sân khấu chỉ có mô hình 3D của một hiện vật: xoay, phóng to bằng chuột, cảm ứng, bàn phím hoặc nút. */
export default function ObjectStage({ display, model }: { display: MuseumDisplay; model: PublicModel }) {
  const t = usePublicT();
  const [attempt, setAttempt] = useState(0);
  const state = useObjectModel(model, display.rotation, attempt);
  const commandsRef = useRef<StageCommands | null>(null);
  const handleReady = useCallback((commands: StageCommands | null) => { commandsRef.current = commands; }, []);

  const handleKeyDown = (event: KeyboardEvent) => {
    const commands = commandsRef.current;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => commands?.turn(-TURN_STEP, 0), ArrowRight: () => commands?.turn(TURN_STEP, 0),
      ArrowUp: () => commands?.turn(0, -TURN_STEP), ArrowDown: () => commands?.turn(0, TURN_STEP),
      '+': () => commands?.zoom(1 / ZOOM_STEP), '=': () => commands?.zoom(1 / ZOOM_STEP), '-': () => commands?.zoom(ZOOM_STEP),
      Home: () => commands?.reset(),
    };
    const action = actions[event.key];
    if (!action || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    action();
  };

  if (state.status === 'loading') {
    return <p className={classes.status} role="status">{t('ui.object.loading', 'Đang tải mô hình… {percent}%', { percent: state.percent })}</p>;
  }
  if (state.status === 'error') {
    return <div className={classes.status} role="alert">
      <p>{t('ui.object.error', 'Không mở được mô hình 3D của hiện vật này.')}</p>
      <Button variant="default" onClick={() => setAttempt((value) => value + 1)}>{t('ui.common.retry', 'Thử lại')}</Button>
    </div>;
  }
  const { fit, scene } = state;
  return <>
    <div className={classes.canvas} tabIndex={0} role="application" onKeyDown={handleKeyDown}
      aria-label={t('ui.object.canvas', 'Mô hình 3D: {title}. Phím mũi tên để xoay, cộng và trừ để phóng to thu nhỏ.', { title: display.title })}>
      <Canvas frameloop="demand" camera={{ fov: 35, near: 0.01, far: 100 }} dpr={[1, 2]}>
        <StudioLight />
        <group scale={fit.scale}><group position={fit.offset}><group rotation={fit.rotation}><primitive object={scene} /></group></group></group>
        <OrbitRig fit={fit} onReady={handleReady} />
      </Canvas>
    </div>
    <div className={classes.tools}>
      <ActionIcon className={classes.round} onClick={() => commandsRef.current?.zoom(ZOOM_STEP)} aria-label={t('ui.object.zoom-out', 'Thu nhỏ')}><IconMinus size={20} stroke={1.6} aria-hidden="true" /></ActionIcon>
      <ActionIcon className={classes.round} onClick={() => commandsRef.current?.reset()} aria-label={t('ui.object.reset', 'Về góc nhìn ban đầu')}><IconRotate size={20} stroke={1.6} aria-hidden="true" /></ActionIcon>
      <ActionIcon className={classes.round} onClick={() => commandsRef.current?.zoom(1 / ZOOM_STEP)} aria-label={t('ui.object.zoom-in', 'Phóng to')}><IconPlus size={20} stroke={1.6} aria-hidden="true" /></ActionIcon>
    </div>
  </>;
}
