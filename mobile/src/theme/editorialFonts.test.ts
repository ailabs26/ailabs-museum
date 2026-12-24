import { renderHook } from '@testing-library/react-native';
import { useFonts } from 'expo-font';
import { EDITORIAL_FONT_ASSETS, useEditorialFonts } from './editorialFonts';

it('loads only the editorial weights used by the type roles', () => {
  expect(Object.keys(EDITORIAL_FONT_ASSETS).sort()).toEqual([
    'Newsreader_400Regular', 'Newsreader_500Medium', 'Newsreader_500Medium_Italic', 'Newsreader_600SemiBold',
    'PlusJakartaSans_400Regular', 'PlusJakartaSans_500Medium', 'PlusJakartaSans_600SemiBold', 'PlusJakartaSans_700Bold',
  ]);
});

it('reports readiness without blocking and ignores load failures', () => {
  jest.mocked(useFonts).mockReturnValueOnce([false, null]);
  expect(renderHook(() => useEditorialFonts()).result.current).toBe(false);
  jest.mocked(useFonts).mockReturnValueOnce([true, null]);
  expect(renderHook(() => useEditorialFonts()).result.current).toBe(true);
  jest.mocked(useFonts).mockReturnValueOnce([true, new Error('font failed')]);
  expect(renderHook(() => useEditorialFonts()).result.current).toBe(false);
  expect(useFonts).toHaveBeenCalledWith(EDITORIAL_FONT_ASSETS);
});
