import { render } from '@testing-library/react-native';
import { AdaptiveFpsMonitor } from './AdaptiveFpsMonitor';
import type { FpsSnapshot } from './fpsMeter';
import { AdaptiveQualityController } from './performanceTier';

let mockFrame: ((state: unknown, delta: number) => void) | null = null;
let mockTail: (() => void) | null = null;
jest.mock('@react-three/fiber/native', () => ({
  useFrame: (callback: typeof mockFrame) => { mockFrame = callback; },
  addTail: (callback: () => void) => {
    mockTail = callback;
    return () => { mockTail = null; };
  },
}));

function setup() {
  const controller = new AdaptiveQualityController({ initialTier: 'high' });
  const samples: FpsSnapshot[] = [];
  const view = render(<AdaptiveFpsMonitor onSample={(sample) => {
    samples.push(sample);
    controller.evaluateSample(sample, 0);
  }} />);
  return { controller, samples, view };
}

describe('AdaptiveFpsMonitor', () => {
  it('không hạ chất lượng khi máy vẽ đủ 60 FPS nhưng khách nghỉ giữa các nhịp vuốt', () => {
    const { controller, samples } = setup();

    for (let swipe = 0; swipe < 60; swipe++) {
      mockFrame?.(undefined, 0.3);
      for (let i = 0; i < 11; i++) mockFrame?.(undefined, 1 / 60);
      mockTail?.();
    }

    expect(samples.length).toBeGreaterThan(5);
    expect(samples.every((sample) => sample.fps > 55)).toBe(true);
    expect(controller.getTier()).toBe('high');
  });

  it('vẫn hạ chất lượng khi các khung hình liên tiếp thật sự chậm', () => {
    const { controller } = setup();
    for (let i = 0; i < 120; i++) mockFrame?.(undefined, 0.06);
    expect(controller.getTier()).not.toBe('high');
  });

  it('gỡ theo dõi vòng vẽ khi rời phòng', () => {
    const { view } = setup();
    expect(mockTail).not.toBeNull();
    view.unmount();
    expect(mockTail).toBeNull();
  });
});