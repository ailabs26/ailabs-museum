import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { getCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { EditorialButton } from './EditorialButton';

const mockNavigate = jest.fn();
jest.mock('expo-router', () => {
  const { Slot } = jest.requireActual('expo-router/build/ui/Slot');
  return { Link: ({ href, children }: { href: unknown; children: ReactElement }) =>
    <Slot onPress={() => mockNavigate(href)}>{children}</Slot> };
});

const theme = getCatalogueTheme('light');

it.each([
  ['primary', theme.action, theme.onAction],
  ['champagne', theme.champagne, theme.onChampagne],
  ['glass', theme.glassOnDark, theme.onCharcoal],
  ['outline', 'transparent', theme.action],
  ['ghost', 'transparent', theme.action],
] as const)('renders the %s variant with a 48dp target', (variant, background, foreground) => {
  render(<EditorialButton label="Tham quan" variant={variant} onPress={jest.fn()} />);
  const button = screen.getByRole('button', { name: 'Tham quan' });
  expect(StyleSheet.flatten(button.props.style)).toMatchObject({ minHeight: 48, backgroundColor: background });
  expect(StyleSheet.flatten(screen.getByText('Tham quan').props.style).color).toBe(foreground);
});

it('navigates as a link and exposes the accessible name and hint', () => {
  render(<EditorialButton label="3D" accessibilityLabel="Tham quan 3D · Phòng gốm" accessibilityHint="Mở phòng"
    href={{ pathname: '/room/[slug]', params: { slug: 'gom' } }} iconLeft="cube-outline" />);
  const link = screen.getByRole('link', { name: 'Tham quan 3D · Phòng gốm' });
  expect(link.props.accessibilityHint).toBe('Mở phòng');
  fireEvent.press(link);
  expect(mockNavigate).toHaveBeenCalledWith({ pathname: '/room/[slug]', params: { slug: 'gom' } });
});

it('scales on press unless reduce motion is enabled, and blocks presses when disabled', async () => {
  const onPress = jest.fn();
  const first = render(<EditorialButton label="Lưu" onPress={onPress} />);
  fireEvent(screen.getByRole('button'), 'pressIn');
  expect(StyleSheet.flatten(screen.getByRole('button').props.style).transform).toEqual([{ scale: 0.98 }]);
  first.unmount();

  const reduced = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const second = render(<EditorialButton label="Lưu" onPress={onPress} />);
  await act(async () => undefined);
  fireEvent(screen.getByRole('button'), 'pressIn');
  expect(StyleSheet.flatten(screen.getByRole('button').props.style).transform).toEqual([]);
  reduced.mockRestore();
  second.unmount();

  render(<EditorialButton label="Lưu" onPress={onPress} disabled />);
  expect(screen.getByRole('button')).toBeDisabled();
  fireEvent.press(screen.getByRole('button'));
  expect(onPress).not.toHaveBeenCalled();
});
