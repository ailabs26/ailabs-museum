import { DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry, type Camera, type Vector3 } from 'three';
import type { VrGazeTarget } from './vrGaze';

/** Cùng bộ màu với chế độ VR trên web. */
const COLORS = { select: '#33dcc3', blocked: '#de684f', idle: '#f6dc8f' } as const;
const SEGMENTS = 40;
const INDICES_PER_SEGMENT = 6;
const MIN_DISTANCE = 0.6;
const MAX_DISTANCE = 10;

function ring(inner: number, outer: number) {
  const mesh = new Mesh(
    new RingGeometry(inner, outer, SEGMENTS, 1, Math.PI / 2),
    new MeshBasicMaterial({ color: COLORS.idle, side: DoubleSide, toneMapped: false, depthTest: false, depthWrite: false, transparent: true }),
  );
  mesh.renderOrder = 1000;
  // Con trỏ không được tự chặn tia nhìn của chính nó.
  mesh.raycast = () => {};
  return mesh;
}

/** Con trỏ nằm đúng độ sâu của vật đang nhìn, vòng ngoài đầy dần trước khi chọn. */
export class VrCursor {
  readonly group = new Group();
  private readonly dot = ring(0, 0.22);
  private readonly progress = ring(0.62, 0.95);
  private readonly spot = ring(0.24, 0.32);
  private readonly pointer = new Group();

  constructor() {
    this.pointer.add(this.dot, this.progress);
    this.spot.rotation.x = -Math.PI / 2;
    this.spot.position.y = 0.02;
    this.group.add(this.pointer, this.spot);
    this.group.name = 'vr-cursor';
  }

  update(camera: Camera, gaze: Vector3, distance: number, target: VrGazeTarget | null, progress: number): void {
    const depth = Math.max(MIN_DISTANCE, Math.min(MAX_DISTANCE, distance * 0.97));
    this.pointer.position.copy(camera.position).addScaledVector(gaze, depth);
    this.pointer.quaternion.copy(camera.quaternion);
    this.pointer.scale.setScalar(depth * 0.022);

    const color = !target ? COLORS.idle : target.kind === 'blocked-floor' ? COLORS.blocked : COLORS.select;
    for (const mesh of [this.dot, this.progress, this.spot]) mesh.material.color.set(color);
    this.progress.visible = progress > 0;
    this.progress.geometry.setDrawRange(0, Math.ceil(progress * SEGMENTS) * INDICES_PER_SEGMENT);
    this.spot.visible = target?.kind === 'floor';
    if (target?.kind === 'floor') {
      this.spot.position.x = target.x;
      this.spot.position.z = target.z;
    }
  }

  dispose(): void {
    for (const mesh of [this.dot, this.progress, this.spot]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
