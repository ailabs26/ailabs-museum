import { Vector3 } from 'three';
import { DwellTimer, resolveGazeTarget, VR_GAZE, type VrGazeTarget } from './vrGaze';

const eye = { x: 0, z: 10 };
const floor = (x: number, z: number): VrGazeTarget => ({ kind: 'floor', key: 'floor', x, z });
const exhibit: VrGazeTarget = { kind: 'exhibit', key: 'exhibit:a:', exhibitId: 'a' };
const hit = (x: number, y: number, z: number) => ({ point: new Vector3(x, y, z), distance: 1 });

/** Chạy đồng hồ và trả số lần kích hoạt. */
function run(timer: DwellTimer, target: VrGazeTarget | null, seconds: number, step = 1 / 60) {
  let fired = 0;
  for (let time = 0; time < seconds; time += step) if (timer.update(target, step)) fired += 1;
  return fired;
}

describe('resolveGazeTarget', () => {
  it('ưu tiên hiện vật và hotspot', () => {
    expect(resolveGazeTarget({ ...hit(0, 1, 0), target: { exhibitId: 'a', hotspotId: 'h' } }, eye, []))
      .toEqual({ kind: 'exhibit', key: 'exhibit:a:h', exhibitId: 'a', hotspotId: 'h' });
  });

  it('cho đi tới điểm trống trên sàn', () => {
    expect(resolveGazeTarget(hit(0, 0, 5), eye, [])).toMatchObject({ kind: 'floor', x: 0, z: 5 });
  });

  it('chặn điểm quá xa, bị bục che hoặc sát tường', () => {
    const plinth = { minX: -1, maxX: 1, minZ: 6, maxZ: 8 };
    expect(resolveGazeTarget(hit(0, 0, 1), eye, [])?.kind).toBe('blocked-floor');
    expect(resolveGazeTarget(hit(0, 0, 5), eye, [plinth])?.kind).toBe('blocked-floor');
    expect(resolveGazeTarget(hit(0, 0, 17.9), eye, [])?.kind).toBe('blocked-floor');
  });

  it('bỏ qua tường, chỗ ngay dưới chân và khoảng không', () => {
    expect(resolveGazeTarget(hit(0, 2, 5), eye, [])).toBeNull();
    expect(resolveGazeTarget(hit(0, 0, 9.8), eye, [])).toBeNull();
    expect(resolveGazeTarget(undefined, eye, [])).toBeNull();
  });
});

describe('DwellTimer', () => {
  it('chọn hiện vật đúng một lần sau 1,5 giây', () => {
    const timer = new DwellTimer();
    expect(run(timer, exhibit, VR_GAZE.selectSeconds - 0.1)).toBe(0);
    expect(timer.progress).toBeGreaterThan(0.9);
    expect(run(timer, exhibit, 5)).toBe(1);
  });

  it('rung đầu ngắn không xóa tiến độ, nhìn đi hẳn thì xóa', () => {
    const timer = new DwellTimer();
    run(timer, exhibit, 1);
    run(timer, null, 0.1);
    expect(run(timer, exhibit, 0.6)).toBe(1);
    run(timer, null, 0.5);
    expect(timer.progress).toBe(0);
    expect(run(timer, exhibit, 1)).toBe(0);
  });

  it('sàn cần nhìn lâu hơn và phải giữ nguyên một chỗ', () => {
    const timer = new DwellTimer();
    expect(run(timer, floor(0, 5), VR_GAZE.selectSeconds + 0.1)).toBe(0);
    expect(run(timer, floor(1, 5), 1)).toBe(0);
    expect(run(timer, floor(1.1, 5), 1.1)).toBe(1);
  });

  it('khung hình đứng lâu không tự kích hoạt', () => {
    const timer = new DwellTimer();
    expect(timer.update(exhibit, 30)).toBe(false);
    expect(timer.progress).toBeLessThan(0.1);
  });

  it('chạm để chọn ngay, không chọn lại khi vẫn nhìn', () => {
    const timer = new DwellTimer();
    expect(timer.confirm()).toBe(false);
    timer.update(exhibit, 0.016);
    expect(timer.confirm()).toBe(true);
    expect(timer.confirm()).toBe(false);
    expect(run(timer, exhibit, 3)).toBe(0);
  });
});
