import { watchDeviceRotation } from './motionSensor';

const mockMotion = {
  isAvailableAsync: jest.fn(async () => true),
  setUpdateInterval: jest.fn(),
  addListener: jest.fn(),
};
let mockMissing = false;
jest.mock('expo-sensors', () => ({
  get DeviceMotion() {
    if (mockMissing) throw new Error("Cannot find native module 'ExponentDeviceMotion'");
    return mockMotion;
  },
}));

const flush = () => new Promise((resolve) => setImmediate(resolve));
const remove = jest.fn();

beforeEach(() => {
  mockMissing = false;
  remove.mockClear();
  mockMotion.isAvailableAsync.mockClear().mockResolvedValue(true);
  mockMotion.addListener.mockReset().mockReturnValue({ remove });
});

describe('watchDeviceRotation', () => {
  it('chuyển góc xoay và ngừng nghe khi thoát', async () => {
    const onRotation = jest.fn();
    const stop = watchDeviceRotation(onRotation);
    await flush();
    const listener = mockMotion.addListener.mock.calls[0]![0] as (sample: unknown) => void;
    listener({ rotation: { alpha: 1, beta: 2, gamma: 3 } });
    // Android chưa có mẫu rotation vector thì gửi sự kiện thiếu trường này.
    listener({});
    expect(onRotation.mock.calls).toEqual([[{ alpha: 1, beta: 2, gamma: 3 }]]);
    stop();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('không nghe khi máy thiếu cảm biến', async () => {
    mockMotion.isAvailableAsync.mockResolvedValue(false);
    watchDeviceRotation(jest.fn());
    await flush();
    expect(mockMotion.addListener).not.toHaveBeenCalled();
  });

  it('thoát trước khi kiểm tra xong thì không để lại listener', async () => {
    watchDeviceRotation(jest.fn())();
    await flush();
    expect(mockMotion.addListener).not.toHaveBeenCalled();
  });

  it('bản cài cũ thiếu native module không bị sập', () => {
    mockMissing = true;
    expect(() => watchDeviceRotation(jest.fn())()).not.toThrow();
  });
});
