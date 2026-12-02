import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { triggerSelectionFeedback } from './haptics';

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));

const selectionAsync = Haptics.selectionAsync as jest.Mock;
const originalOs = Platform.OS;

afterEach(() => {
  selectionAsync.mockReset().mockImplementation(() => Promise.resolve());
  Platform.OS = originalOs;
});

it('rung nhẹ một lần khi chọn và chuyển động không bị giảm', () => {
  expect(triggerSelectionFeedback({ reducedMotion: false })).toBe(true);
  expect(selectionAsync).toHaveBeenCalledTimes(1);
});

it('bỏ qua rung khi OS bật giảm chuyển động', () => {
  expect(triggerSelectionFeedback({ reducedMotion: true })).toBe(false);
  expect(selectionAsync).not.toHaveBeenCalled();
});

it('bỏ qua rung trên web', () => {
  Platform.OS = 'web';
  expect(triggerSelectionFeedback({ reducedMotion: false })).toBe(false);
  expect(selectionAsync).not.toHaveBeenCalled();
});

it('không ném lỗi khi native module lỗi đồng bộ hoặc bất đồng bộ', async () => {
  selectionAsync.mockImplementationOnce(() => {
    throw new Error('no haptics');
  });
  expect(triggerSelectionFeedback({ reducedMotion: false })).toBe(false);

  selectionAsync.mockImplementationOnce(() => Promise.reject(new Error('busy')));
  expect(triggerSelectionFeedback({ reducedMotion: false })).toBe(true);
  await Promise.resolve();
});
