import { VrHeadPose } from './vrHeadPose';

/** Trạng thái dùng chung giữa lớp phủ (chạm, cảm biến) và camera trong Canvas, không qua React render. */
export class VrSession {
  readonly pose = new VrHeadPose();
  private home = 0;
  private tapped = false;

  start(heading: number): void {
    this.home = heading;
    this.pose.recenter(heading);
  }

  /** Người dùng đang ngồi hướng thẳng: đưa hướng đó về hướng nhìn lúc vào VR. */
  recenter(): void {
    this.pose.recenter(this.home);
  }

  tap(): void {
    this.tapped = true;
  }

  consumeTap(): boolean {
    const { tapped } = this;
    this.tapped = false;
    return tapped;
  }
}
