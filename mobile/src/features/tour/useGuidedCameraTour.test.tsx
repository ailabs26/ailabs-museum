import type { ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { GuidedTourProvider } from './GuidedTourProvider';
import { useGuidedCameraTour } from './useGuidedCameraTour';

const room = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'rotunda',
  exhibits: [
    { id: 'ex-2', displayOrder: 2 },
    { id: 'ex-1', displayOrder: 1 },
  ],
};

function Wrapper({ children }: { children: ReactNode }) {
  return <GuidedTourProvider>{children}</GuidedTourProvider>;
}

describe('useGuidedCameraTour', () => {
  let appStateListeners: Array<(state: AppStateStatus) => void> = [];
  let addListenerSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    appStateListeners = [];
    Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    addListenerSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      appStateListeners.push(listener as (state: AppStateStatus) => void);
      return {
        remove: () => {
          appStateListeners = appStateListeners.filter((item) => item !== listener);
        },
      } as ReturnType<typeof AppState.addEventListener>;
    });
  });

  afterEach(() => {
    addListenerSpy.mockRestore();
    jest.useRealTimers();
  });

  it('requests exhibit 1 on start, dwells 15s after arrived, then advances to exhibit 2', () => {
    const onSelect = jest.fn();
    const { result } = renderHook(() => useGuidedCameraTour(room, true, onSelect), { wrapper: Wrapper });

    expect(result.current.canStart).toBe(true);
    expect(result.current.phase).toBe('idle');

    act(() => {
      result.current.camera.onReady(true);
    });
    act(() => {
      result.current.start();
    });

    const firstRequest = result.current.camera.request;
    expect(firstRequest).toEqual({ exhibitId: 'ex-1' });
    expect(result.current.phase).toBe('moving');
    expect(result.current.camera.isCurrent(firstRequest!)).toBe(true);

    act(() => {
      result.current.camera.onResult(firstRequest!, 'arrived');
    });

    expect(onSelect).toHaveBeenCalledWith('ex-1');
    expect(result.current.phase).toBe('viewing');

    act(() => {
      jest.advanceTimersByTime(15_000);
    });

    expect(result.current.camera.request).toEqual({ exhibitId: 'ex-2' });
    expect(result.current.camera.isCurrent(firstRequest!)).toBe(false);
  });

  it('pauses when AppState moves to background and ignores stale callbacks', () => {
    const onSelect = jest.fn();
    const { result } = renderHook(() => useGuidedCameraTour(room, true, onSelect), { wrapper: Wrapper });

    act(() => {
      result.current.camera.onReady(true);
    });
    act(() => {
      result.current.start();
    });
    const staleRequest = result.current.camera.request!;

    act(() => {
      appStateListeners.forEach((listener) => listener('background'));
    });

    expect(result.current.tour.status).toBe('paused');
    expect(result.current.phase).toBe('paused');

    act(() => {
      result.current.camera.onResult(staleRequest, 'arrived');
    });
    expect(onSelect).not.toHaveBeenCalled();
  });
});
