import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { triggerSelectionFeedback } from '@/core/haptics/haptics';
import { useSelectionFeedback } from './useSelectionFeedback';

jest.mock('@/core/haptics/haptics', () => ({ triggerSelectionFeedback: jest.fn() }));

const trigger = triggerSelectionFeedback as jest.Mock;

describe('useSelectionFeedback (MOB-E7-05)', () => {
  afterEach(() => {
    trigger.mockReset();
    jest.restoreAllMocks();
  });

  it.each([false, true])(
    'truyền trạng thái giảm chuyển động khởi tạo (%s) của OS vào phản hồi rung',
    async (initialReduced) => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(initialReduced);
      jest
        .spyOn(AccessibilityInfo, 'addEventListener')
        .mockReturnValue({ remove: jest.fn() } as unknown as ReturnType<
          typeof AccessibilityInfo.addEventListener
        >);

      const { result } = renderHook(() => useSelectionFeedback());
      await act(async () => {});
      result.current();
      expect(trigger).toHaveBeenLastCalledWith({ reducedMotion: initialReduced });
    },
  );

  it('giữ ổn định tham chiếu callback và tự động đồng bộ khi reduceMotionChanged đổi lúc runtime', async () => {
    let listener: ((enabled: boolean) => void) | undefined;
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
      eventName: string,
      handler: (enabled: boolean) => void,
    ) => {
      if (eventName === 'reduceMotionChanged') listener = handler;
      return { remove: jest.fn() };
    }) as unknown as typeof AccessibilityInfo.addEventListener);

    const { result } = renderHook(() => useSelectionFeedback());
    await act(async () => {});
    const stableCallback = result.current;

    stableCallback();
    expect(trigger).toHaveBeenLastCalledWith({ reducedMotion: false });

    act(() => listener?.(true));
    expect(result.current).toBe(stableCallback);
    stableCallback();
    expect(trigger).toHaveBeenLastCalledWith({ reducedMotion: true });

    act(() => listener?.(false));
    expect(result.current).toBe(stableCallback);
    stableCallback();
    expect(trigger).toHaveBeenLastCalledWith({ reducedMotion: false });
  });

  it('xử lý an toàn khi component unmount trước khi isReduceMotionEnabled hoàn tất', async () => {
    let resolveInitial!: (enabled: boolean) => void;
    const remove = jest.fn();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          resolveInitial = resolve;
        }),
    );
    jest
      .spyOn(AccessibilityInfo, 'addEventListener')
      .mockReturnValue({ remove } as unknown as ReturnType<
        typeof AccessibilityInfo.addEventListener
      >);

    const { unmount } = renderHook(() => useSelectionFeedback());
    unmount();
    expect(remove).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveInitial(true);
    });
    expect(trigger).not.toHaveBeenCalled();
  });
});
