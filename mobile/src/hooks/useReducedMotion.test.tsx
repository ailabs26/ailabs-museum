import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { useReducedMotion } from './useReducedMotion';

describe('useReducedMotion (MOB-E11-04 / MOB-E7-05)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([false, true])(
    'đọc đúng trạng thái khởi tạo isReduceMotionEnabled = %s từ hệ điều hành',
    async (initialValue) => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(initialValue);
      jest
        .spyOn(AccessibilityInfo, 'addEventListener')
        .mockReturnValue({ remove: jest.fn() } as unknown as ReturnType<
          typeof AccessibilityInfo.addEventListener
        >);

      const { result } = renderHook(() => useReducedMotion());
      await act(async () => {});
      expect(result.current).toBe(initialValue);
    },
  );

  it('cập nhật tức thời khi OS phát sự kiện reduceMotionChanged ở runtime', async () => {
    let listener: ((enabled: boolean) => void) | undefined;
    const remove = jest.fn();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
      eventName: string,
      handler: (enabled: boolean) => void,
    ) => {
      if (eventName === 'reduceMotionChanged') listener = handler;
      return { remove };
    }) as unknown as typeof AccessibilityInfo.addEventListener);

    const { result, unmount } = renderHook(() => useReducedMotion());
    await act(async () => {});
    expect(result.current).toBe(false);

    act(() => listener?.(true));
    expect(result.current).toBe(true);

    act(() => listener?.(false));
    expect(result.current).toBe(false);

    unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('không để kết quả isReduceMotionEnabled đến muộn ghi đè sự kiện reduceMotionChanged mới hơn', async () => {
    let resolveInitial!: (enabled: boolean) => void;
    let listener: ((enabled: boolean) => void) | undefined;
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          resolveInitial = resolve;
        }),
    );
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
      eventName: string,
      handler: (enabled: boolean) => void,
    ) => {
      if (eventName === 'reduceMotionChanged') listener = handler;
      return { remove: jest.fn() };
    }) as unknown as typeof AccessibilityInfo.addEventListener);

    const { result } = renderHook(() => useReducedMotion());
    act(() => listener?.(true));
    expect(result.current).toBe(true);

    // Kết quả cũ (false) hoàn tất sau sự kiện live không được ghi đè true.
    await act(async () => {
      resolveInitial(false);
    });
    expect(result.current).toBe(true);
  });

  it('dọn sạch listener và không cập nhật state nếu unmount trước khi isReduceMotionEnabled hoàn tất', async () => {
    let resolveInitial!: (enabled: boolean) => void;
    const remove = jest.fn();
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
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

    try {
      const { result, unmount } = renderHook(() => useReducedMotion());
      unmount();
      expect(remove).toHaveBeenCalledTimes(1);

      await act(async () => {
        resolveInitial(true);
      });
      expect(result.current).toBe(false);
      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  it('giữ mặc định an toàn false khi AccessibilityInfo ném lỗi đồng bộ hoặc reject Promise', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockImplementationOnce(() => {
      throw new Error('bridge unavailable');
    });
    const first = renderHook(() => useReducedMotion());
    await act(async () => {});
    expect(first.result.current).toBe(false);
    first.unmount();

    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockRejectedValueOnce(new Error('rejected'));
    const second = renderHook(() => useReducedMotion());
    await act(async () => {});
    expect(second.result.current).toBe(false);
    second.unmount();
  });
});
