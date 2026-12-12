import { act, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import SavedRoute from '../../../app/(tabs)/saved';
import ScanRoute from '../../../app/scan';
import { SavedProvider } from './SavedProvider';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ replace: jest.fn() }),
}));

const shell = (node: React.ReactNode) => <ThemeProvider><SavedProvider>{node}</SavedProvider></ThemeProvider>;

it('opens the saved screen on the requested tab', async () => {
  mockParams = { tab: 'recent' };
  render(shell(<SavedRoute />));
  await act(async () => undefined);
  expect(screen.getByTestId('saved-tab-recent').props.accessibilityState).toMatchObject({ selected: true });
});

it('defaults to the saved tab for unknown values', async () => {
  mockParams = { tab: 'nope' };
  render(shell(<SavedRoute />));
  await act(async () => undefined);
  expect(screen.getByTestId('saved-tab-saved').props.accessibilityState).toMatchObject({ selected: true });
});

it('follows a new ?tab= link while the Saved tab stays mounted', async () => {
  mockParams = {};
  const view = render(shell(<SavedRoute />));
  await act(async () => undefined);
  expect(screen.getByTestId('saved-tab-saved').props.accessibilityState).toMatchObject({ selected: true });
  mockParams = { tab: 'recent' };
  view.rerender(shell(<SavedRoute />));
  await act(async () => undefined);
  expect(screen.getByTestId('saved-tab-recent').props.accessibilityState).toMatchObject({ selected: true });
});

it('renders the QR scanner route', () => {
  render(shell(<ScanRoute />));
  expect(screen.getByRole('header', { name: 'Quét mã hiện vật' })).toBeOnTheScreen();
  expect(screen.getByTestId('scan-manual-input')).toBeOnTheScreen();
});
