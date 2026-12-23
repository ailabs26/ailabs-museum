
import { render, screen } from '@testing-library/react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/theme/ThemeProvider';
import { buildTheme } from '@/theme/tokens';
import { AppearanceSettings } from './AppearanceSettings';

jest.mock('@/components/ui/VisitorIcon', () => ({ VisitorIcon: () => null }));
jest.mock('@/hooks/useReducedMotion');
jest.mock('@/theme/ThemeProvider');

it('reflects updates to the system theme and motion preference without editable controls', () => {
  jest.mocked(useTheme).mockReturnValue(buildTheme('light'));
  jest.mocked(useReducedMotion).mockReturnValue(false);
  const { rerender } = render(<AppearanceSettings />);
  expect(screen.getByRole('header', { name: 'Giao diện' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Trợ năng' })).toBeOnTheScreen();
  expect(screen.getByText('Sáng')).toBeOnTheScreen();
  expect(screen.getByText('Tắt')).toBeOnTheScreen();
  expect(screen.getAllByText('Theo hệ thống')).toHaveLength(2);
  expect(screen.queryByRole('switch')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();

  jest.mocked(useTheme).mockReturnValue(buildTheme('dark'));
  jest.mocked(useReducedMotion).mockReturnValue(true);
  rerender(<AppearanceSettings />);
  expect(screen.getByText('Tối')).toBeOnTheScreen();
  expect(screen.getByText('Bật')).toBeOnTheScreen();
});
