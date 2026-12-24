import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { buildTheme, type Theme } from './tokens';

const VITRINE_THEME = buildTheme('vitrine');

const ThemeContext = createContext<Theme>(buildTheme('light'));

/**
 * Cung cấp theme theo color scheme của hệ điều hành (dark mode tự động) — MOB-E2-05.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const theme = useMemo(() => buildTheme(scheme), [scheme]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

/** Mọi component bên trong dùng bảng màu tủ kính (luôn tối), bất kể máy đang ở chế độ sáng hay tối. */
export function VitrineTone({ children }: { children: ReactNode }) {
  return <ThemeContext.Provider value={VITRINE_THEME}>{children}</ThemeContext.Provider>;
}

/** Hook đọc theme hiện tại trong component. */
export function useTheme(): Theme {
  return useContext(ThemeContext);
}
