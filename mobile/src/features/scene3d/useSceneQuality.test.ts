import { act, renderHook } from '@testing-library/react-native';
import { resetPreferencesForTests, setPreference } from '@/core/preferences/preferencesStore';
import { getQualityProfile } from './performanceTier';
import { useSceneQuality } from './useSceneQuality';

afterEach(() => resetPreferencesForTests());

it('starts in auto mode by default', () => {
  const { result } = renderHook(() => useSceneQuality());
  expect(result.current.mode).toBe('auto');
});

it('starts from the default quality chosen in Settings and still lets the room change it', () => {
  setPreference('quality', 'low');
  const { result } = renderHook(() => useSceneQuality());
  expect(result.current.mode).toBe('low');
  expect(result.current.profile).toEqual(getQualityProfile('low'));
  act(() => result.current.setMode('high'));
  expect(result.current.mode).toBe('high');
  expect(result.current.profile).toEqual(getQualityProfile('high'));
});
