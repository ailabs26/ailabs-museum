import { Newsreader_400Regular } from '@expo-google-fonts/newsreader/400Regular';
import { Newsreader_500Medium } from '@expo-google-fonts/newsreader/500Medium';
import { Newsreader_500Medium_Italic } from '@expo-google-fonts/newsreader/500Medium_Italic';
import { Newsreader_600SemiBold } from '@expo-google-fonts/newsreader/600SemiBold';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { useFonts } from 'expo-font';

/**
 * Chỉ nạp đúng các weight editorial đang dùng (Newsreader 400/500/500 nghiêng/600, Plus Jakarta Sans 400–700)
 * qua subpath import để bundle không kéo cả họ font (ngân sách MOB-E11-03).
 */
export const EDITORIAL_FONT_ASSETS = {
  Newsreader_400Regular,
  Newsreader_500Medium,
  Newsreader_500Medium_Italic,
  Newsreader_600SemiBold,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} as const;

/**
 * Không chặn render: trả `false` cho tới khi font sẵn sàng (UI dùng Georgia / system sans);
 * lỗi tải font cũng trả `false` để app vẫn chạy bằng font hệ thống.
 */
export function useEditorialFonts(): boolean {
  const [loaded, error] = useFonts(EDITORIAL_FONT_ASSETS);
  return loaded && !error;
}
