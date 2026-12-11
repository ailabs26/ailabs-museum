import { createTheme, type MantineColorsTuple } from '@mantine/core';

const aura: MantineColorsTuple = [
  '#fff1e9',
  '#fae0d2',
  '#efba9f',
  '#e09470',
  '#d27451',
  '#c25c3c',
  '#b54c32',
  '#a13d26',
  '#8a301e',
  '#722617',
];

/** Theme Mantine dùng chung cho Admin CMS + Client. */
export const theme = createTheme({
  primaryColor: 'aura',
  colors: { aura },
  primaryShade: { light: 8, dark: 7 },
  defaultRadius: 'sm',
  fontFamily:
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  headings: {
    fontWeight: '700',
    fontFamily:
      '"Plus Jakarta Sans", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },
  cursorType: 'pointer',
});
