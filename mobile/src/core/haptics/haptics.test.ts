import { Platform } from 'react-native';
import { resetPreferencesForTests, setPreference } from '@/core/preferences/preferencesStore';
import { triggerSelectionFeedback } from './haptics';

const mockSelectionAsync = jest.fn<Promise<void> | undefined, []>(() => Promise.resolve());
let mockExportedSelectionAsync: unknown = mockSelectionAsync;

jest.mock('expo-haptics', () => ({
  get selectionAsync() {
    return mockExportedSelectionAsync;
  },
}));

const originalOs = Platform.OS;

afterEach(() => {
  mockExportedSelectionAsync = mockSelectionAsync;
  mockSelectionAsync.mockReset().mockImplementation(() => Promise.resolve());
  Platform.OS = originalOs;
  resetPreferencesForTests();
});

describe('triggerSelectionFeedback (MOB-E7-05)', () => {
  it.each(['ios', 'android'] as const)(
    'rung nhẹ đúng 1 lần trên nền tảng %s khi không bật giảm chuyển động',
    (os) => {
      Platform.OS = os;
      expect(triggerSelectionFeedback({ reducedMotion: false })).toBe(true);
      expect(mockSelectionAsync).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['ios', 'android'] as const)(
    'bỏ qua rung và trả false trên %s khi OS bật giảm chuyển động',
    (os) => {
      Platform.OS = os;
      expect(triggerSelectionFeedback({ reducedMotion: true })).toBe(false);
      expect(mockSelectionAsync).not.toHaveBeenCalled();
    },
  );

  it('bỏ qua rung khi cờ enabled được đặt tường minh là false', () => {
    Platform.OS = 'ios';
    expect(triggerSelectionFeedback({ reducedMotion: false, enabled: false })).toBe(false);
    expect(mockSelectionAsync).not.toHaveBeenCalled();
  });

  it.each(['web', 'windows', 'macos'] as const)(
    'bỏ qua rung trên nền tảng không hỗ trợ haptic native (%s)',
    (os) => {
      Platform.OS = os;
      expect(triggerSelectionFeedback({ reducedMotion: false })).toBe(false);
      expect(mockSelectionAsync).not.toHaveBeenCalled();
    },
  );

  it('không ném lỗi khi native module lỗi đồng bộ hoặc reject bất đồng bộ', async () => {
    Platform.OS = 'android';
    mockSelectionAsync.mockImplementationOnce(() => {
      throw new Error('no haptics hardware');
    });
    expect(triggerSelectionFeedback({ reducedMotion: false })).toBe(false);

    mockSelectionAsync.mockImplementationOnce(() => Promise.reject(new Error('haptic engine busy')));
    expect(triggerSelectionFeedback({ reducedMotion: false })).toBe(true);
    await Promise.resolve();
    expect(mockSelectionAsync).toHaveBeenCalledTimes(2);
  });

  it('xử lý an toàn khi bridge trả về non-thenable hoặc thiếu hàm selectionAsync', () => {
    Platform.OS = 'ios';
    mockSelectionAsync.mockReturnValueOnce(undefined);
    expect(triggerSelectionFeedback({ reducedMotion: false })).toBe(true);
    expect(mockSelectionAsync).toHaveBeenCalledTimes(1);

    mockExportedSelectionAsync = undefined;
    expect(triggerSelectionFeedback({ reducedMotion: false })).toBe(false);
    expect(mockSelectionAsync).toHaveBeenCalledTimes(1);
  });

  it('tôn trọng tùy chọn tắt phản hồi rung trong Cài đặt', () => {
    Platform.OS = 'ios';
    setPreference('haptics', false);
    expect(triggerSelectionFeedback({ reducedMotion: false })).toBe(false);
    expect(mockSelectionAsync).not.toHaveBeenCalled();
    setPreference('haptics', true);
    expect(triggerSelectionFeedback({ reducedMotion: false })).toBe(true);
  });
});
