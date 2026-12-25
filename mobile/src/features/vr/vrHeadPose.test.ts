import { Quaternion, Vector3 } from 'three';
import { deviceQuaternion, headingOf, VrHeadPose } from './vrHeadPose';

const HALF_PI = Math.PI / 2;
const forward = (q: Quaternion) => new Vector3(0, 0, -1).applyQuaternion(q);
const right = (q: Quaternion) => new Vector3(1, 0, 0).applyQuaternion(q);

/** Máy nằm ngang, cạnh phải hướng lên trời, mặt lưng nhìn ra phía trước. */
const LANDSCAPE = { alpha: 0, beta: 0, gamma: -HALF_PI };

function expectVector(actual: Vector3, x: number, y: number, z: number) {
  expect(actual.x).toBeCloseTo(x, 5);
  expect(actual.y).toBeCloseTo(y, 5);
  expect(actual.z).toBeCloseTo(z, 5);
}

/** Công thức `SensorManager.getOrientation` của Android, dấu đổi như `DeviceMotionModule.kt`. */
function androidRotation(q: Quaternion) {
  // Three (Y lên) -> Android (Z lên): x = x, y = -z, z = y.
  const column = (axis: Vector3) => {
    const v = axis.applyQuaternion(q);
    return [v.x, -v.z, v.y] as const;
  };
  const x = column(new Vector3(1, 0, 0));
  const y = column(new Vector3(0, 1, 0));
  const z = column(new Vector3(0, 0, 1));
  return { alpha: -Math.atan2(y[0], y[1]), beta: Math.asin(y[2]), gamma: Math.atan2(-x[2], z[2]) };
}

describe('deviceQuaternion', () => {
  it('máy nằm ngửa trên bàn thì nhìn thẳng xuống đất', () => {
    expectVector(forward(deviceQuaternion({ alpha: 0, beta: 0, gamma: 0 })), 0, -1, 0);
  });

  it('máy dựng dọc thì nhìn ngang về phía trước', () => {
    const q = deviceQuaternion({ alpha: 0, beta: HALF_PI, gamma: 0 });
    expectVector(forward(q), 0, 0, -1);
    expectVector(right(q), 1, 0, 0);
  });

  it('máy nằm ngang trong kính thì nhìn ngang, cạnh phải hướng lên trời', () => {
    const q = deviceQuaternion(LANDSCAPE);
    expect(forward(q).y).toBeCloseTo(0, 5);
    expectVector(right(q), 0, 1, 0);
  });

  it('dựng lại đúng tư thế từ góc Euler của Android', () => {
    const axis = new Vector3();
    // i = 0 là máy dựng dọc tuyệt đối: góc Euler của Android suy biến ở đúng tư thế này.
    for (let i = 1; i < 40; i++) {
      axis.set(Math.sin(i * 1.7), Math.cos(i * 2.3), Math.sin(i * 0.9 + 1)).normalize();
      const q = new Quaternion().setFromAxisAngle(axis, i * 0.31);
      const rebuilt = deviceQuaternion(androidRotation(q));
      expect(Math.abs(rebuilt.dot(q))).toBeCloseTo(1, 5);
    }
  });
});

describe('headingOf', () => {
  it('trả null khi nhìn thẳng đứng', () => {
    expect(headingOf(deviceQuaternion({ alpha: 1, beta: 0, gamma: 0 }))).toBeNull();
  });
});

describe('VrHeadPose', () => {
  it('khi chưa có cảm biến thì nhìn về hướng ban đầu với máy nằm ngang', () => {
    const pose = new VrHeadPose(HALF_PI);
    const q = pose.update(0);
    expect(pose.tracking).toBe(false);
    expectVector(forward(q), -1, 0, 0);
    expectVector(right(q), 0, 1, 0);
    expect(pose.holdSide()).toBe(1);
  });

  it('mô phỏng: kéo sang phải quay trái, kéo lên nhìn xuống, không nghiêng đầu', () => {
    const pose = new VrHeadPose(0);
    pose.update(0);
    pose.drag(0.4, 0.3);
    const q = pose.update(10);
    const view = forward(q);
    expect(view.x).toBeLessThan(0);
    expect(view.y).toBeCloseTo(-Math.sin(0.3), 4);
    expect(new Vector3(0, 1, 0).applyQuaternion(q).y).toBeCloseTo(0, 4);
  });

  it('mô phỏng: không ngước quá thẳng đứng', () => {
    const pose = new VrHeadPose(0);
    pose.drag(0, -20);
    expect(forward(pose.update(0)).y).toBeLessThan(1);
    expect(headingOf(pose.update(10))).toBeNull();
    pose.drag(0, 1);
    expect(headingOf(pose.update(10))).toBeCloseTo(0, 4);
  });

  it('lần đầu có cảm biến thì căn hướng người dùng vào hướng nhìn trong phòng', () => {
    const pose = new VrHeadPose(0);
    pose.applySensor({ ...LANDSCAPE, alpha: 2 });
    expect(headingOf(pose.update(0.016))).toBeCloseTo(0, 4);
    pose.applySensor({ ...LANDSCAPE, alpha: 2.5 });
    expect(headingOf(pose.update(10))).toBeCloseTo(0.5, 4);
  });

  it('chờ người dùng ngẩng lên mới căn hướng nếu máy đang úp xuống đất', () => {
    const pose = new VrHeadPose(1);
    pose.applySensor({ alpha: 2, beta: 0, gamma: 0 });
    pose.update(0.016);
    pose.applySensor({ ...LANDSCAPE, alpha: -1 });
    expect(headingOf(pose.update(0.016))).toBeCloseTo(1, 4);
  });

  it('đặt lại hướng nhìn sau khi người dùng xoay ghế', () => {
    const pose = new VrHeadPose(0);
    pose.applySensor(LANDSCAPE);
    pose.update(0.016);
    pose.applySensor({ ...LANDSCAPE, alpha: 1.2 });
    pose.recenter(0);
    expect(headingOf(pose.update(0.016))).toBeCloseTo(0, 4);
  });

  it('có cảm biến thì kéo chỉ xoay ngang', () => {
    const pose = new VrHeadPose(0);
    pose.applySensor(LANDSCAPE);
    pose.update(0.016);
    pose.drag(0.5, 0.5);
    const q = pose.update(10);
    expect(headingOf(q)).toBeCloseTo(0.5, 4);
    expect(forward(q).y).toBeCloseTo(0, 4);
  });

  it('bỏ qua mẫu cảm biến hỏng', () => {
    const pose = new VrHeadPose(0);
    pose.applySensor({ alpha: Number.NaN, beta: 0, gamma: 0 });
    expect(pose.tracking).toBe(false);
  });

  it('nhận ra máy nằm ngang chiều ngược lại và giữ chiều cũ khi dựng dọc', () => {
    const pose = new VrHeadPose(0);
    pose.applySensor({ alpha: 0, beta: 0, gamma: HALF_PI });
    pose.update(0.016);
    expect(pose.holdSide(1)).toBe(-1);
    pose.applySensor({ alpha: 0, beta: HALF_PI - 0.01, gamma: 0 });
    pose.update(10);
    expect(pose.holdSide(-1)).toBe(-1);
  });
});
