import { Euler, Quaternion, Vector3 } from 'three';

/** Góc xoay của máy (radian) theo quy ước của `DeviceMotion.rotation`, trục Z hướng lên trời. */
export interface DeviceRotation {
  alpha: number;
  beta: number;
  gamma: number;
}

const HALF_PI = Math.PI / 2;
const PITCH_LIMIT = HALF_PI - 0.01;
/** Bù độ rung của cảm biến mà không làm hình trễ thấy được (hằng số thời gian ~17 ms). */
const SMOOTHING = 60;
/** Nhìn gần như thẳng đứng thì không còn hướng ngang đáng tin. */
const MIN_HORIZONTAL = 0.15;

const Z_UP_TO_Y_UP = new Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
const UP = new Vector3(0, 1, 0);
const SIMULATED_ROLL = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), HALF_PI);
const euler = new Euler();
const vector = new Vector3();
const twist = new Quaternion();

/** Tư thế của máy trong hệ trục Three (Y hướng lên); máy là camera nhìn ra từ mặt sau. */
export function deviceQuaternion({ alpha, beta, gamma }: DeviceRotation, out = new Quaternion()): Quaternion {
  return out.setFromEuler(euler.set(beta, alpha, -gamma, 'YXZ')).multiply(Z_UP_TO_Y_UP);
}

/** Hướng nhìn ngang (0 = nhìn về -Z), hoặc `null` khi đang nhìn thẳng lên/xuống. */
export function headingOf(quaternion: Quaternion): number | null {
  vector.set(0, 0, -1).applyQuaternion(quaternion);
  if (Math.hypot(vector.x, vector.z) < MIN_HORIZONTAL) return null;
  return Math.atan2(-vector.x, -vector.z);
}

/**
 * Tư thế đầu trong hệ trục vật lý của máy. App khóa màn hình dọc nên camera nghiêng đúng 90° khi máy nằm
 * ngang trong kính; nhờ vậy cầm máy ngang bên nào cũng đúng mà không phải xoay giao diện.
 */
export class VrHeadPose {
  readonly quaternion = new Quaternion();
  private readonly sensor = new Quaternion();
  private readonly goal = new Quaternion();
  private hasSensor = false;
  private snap = true;
  private yawOffset = 0;
  private pendingHeading: number | null;
  private yaw: number;
  private pitch = 0;

  constructor(initialHeading = 0) {
    this.yaw = initialHeading;
    this.pendingHeading = initialHeading;
  }

  get tracking(): boolean {
    return this.hasSensor;
  }

  applySensor(rotation: DeviceRotation): void {
    if (![rotation.alpha, rotation.beta, rotation.gamma].every(Number.isFinite)) return;
    deviceQuaternion(rotation, this.sensor);
    this.hasSensor = true;
  }

  /** Đưa hướng nhìn hiện tại của người dùng về `heading` trong phòng. */
  recenter(heading: number): void {
    this.pendingHeading = heading;
    this.yaw = heading;
    this.pitch = 0;
    this.snap = true;
  }

  /** Kéo để nhìn quanh. `right`/`up` theo mắt người xem (radian); cảnh đi theo ngón tay. */
  drag(right: number, up: number): void {
    if (!Number.isFinite(right) || !Number.isFinite(up)) return;
    if (this.hasSensor) {
      // Đầu đang quyết định góc ngước, nên kéo chỉ xoay cả phòng quanh người xem.
      this.yawOffset += right;
      return;
    }
    this.yaw += right;
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch - up));
  }

  update(delta: number): Quaternion {
    if (this.hasSensor) {
      if (this.pendingHeading !== null) {
        const heading = headingOf(this.sensor);
        if (heading !== null) {
          this.yawOffset = this.pendingHeading - heading;
          this.pendingHeading = null;
          this.snap = true;
        }
      }
      this.goal.copy(this.sensor).premultiply(twist.setFromAxisAngle(UP, this.yawOffset));
    } else {
      this.goal.setFromEuler(euler.set(this.pitch, this.yaw, 0, 'YXZ')).multiply(SIMULATED_ROLL);
    }
    if (this.snap) {
      this.quaternion.copy(this.goal);
      this.snap = false;
    } else {
      this.quaternion.slerp(this.goal, 1 - Math.exp(-SMOOTHING * Math.max(0, delta)));
    }
    return this.quaternion;
  }

  /** 1: cạnh phải của màn hình hướng lên trời; -1: máy nằm ngang chiều ngược lại. */
  holdSide(previous: 1 | -1 = 1): 1 | -1 {
    const up = vector.set(1, 0, 0).applyQuaternion(this.quaternion).y;
    // Vùng đệm để chữ không lật qua lại khi máy gần dựng dọc.
    return Math.abs(up) < 0.35 ? previous : up > 0 ? 1 : -1;
  }
}
