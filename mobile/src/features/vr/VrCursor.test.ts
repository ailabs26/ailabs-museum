import { PerspectiveCamera, Raycaster, Vector3, type Mesh, type MeshBasicMaterial } from 'three';
import { VrCursor } from './VrCursor';

const camera = new PerspectiveCamera();
const ahead = new Vector3(0, 0, -1);

function parts(cursor: VrCursor) {
  const [pointer, spot] = cursor.group.children;
  const [dot, progress] = pointer!.children as Mesh[];
  return { pointer: pointer!, spot: spot as Mesh, dot: dot!, progress: progress! };
}
const color = (mesh: Mesh) => `#${(mesh.material as MeshBasicMaterial).color.getHexString()}`;

describe('VrCursor', () => {
  it('nằm ngay trước vật đang nhìn và giữ cỡ theo góc nhìn', () => {
    const cursor = new VrCursor();
    const { pointer } = parts(cursor);
    cursor.update(camera, ahead, 4, null, 0);
    expect(pointer.position.z).toBeCloseTo(-3.88, 4);
    const ratio = pointer.scale.x / -pointer.position.z;
    cursor.update(camera, ahead, 2, null, 0);
    expect(pointer.scale.x / -pointer.position.z).toBeCloseTo(ratio, 6);
  });

  it('đổi màu theo loại mục tiêu và đánh dấu điểm sẽ tới trên sàn', () => {
    const cursor = new VrCursor();
    const { dot, spot } = parts(cursor);
    cursor.update(camera, ahead, 3, { kind: 'floor', key: 'floor', x: 2, z: -3 }, 0.5);
    expect(color(dot)).toBe('#33dcc3');
    expect(spot.visible).toBe(true);
    expect([spot.position.x, spot.position.z]).toEqual([2, -3]);
    cursor.update(camera, ahead, 3, { kind: 'blocked-floor', key: null }, 0);
    expect(color(dot)).toBe('#de684f');
    expect(spot.visible).toBe(false);
  });

  it('vòng tiến độ đầy dần', () => {
    const cursor = new VrCursor();
    const { progress } = parts(cursor);
    cursor.update(camera, ahead, 3, null, 0);
    expect(progress.visible).toBe(false);
    cursor.update(camera, ahead, 3, null, 0.5);
    expect(progress.visible).toBe(true);
    expect(progress.geometry.drawRange.count).toBe(progress.geometry.index!.count / 2);
  });

  it('không chặn tia nhìn', () => {
    const cursor = new VrCursor();
    cursor.update(camera, ahead, 3, null, 1);
    cursor.group.updateMatrixWorld(true);
    expect(new Raycaster(new Vector3(), ahead).intersectObject(cursor.group, true)).toEqual([]);
  });
});
