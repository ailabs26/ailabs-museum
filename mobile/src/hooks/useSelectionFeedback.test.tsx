import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { triggerSelectionFeedback } from '@/core/haptics/haptics';
import { useSelectionFeedback } from './useSelectionFeedback';

jest.mock('@/core/haptics/haptics', () => ({ triggerSelectionFeedback: jest.fn() }));

const trigger = triggerSelectionFeedback as jest.Mock;

it('truyền trạng thái giảm chuyển động hiện tại của OS vào phản hồi rung', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const { result } = renderHook(() => useSelectionFeedback());
  await act(async () => {});
  result.current();
  expect(trigger).toHaveBeenLastCalledWith({ reducedMotion: true });
});
