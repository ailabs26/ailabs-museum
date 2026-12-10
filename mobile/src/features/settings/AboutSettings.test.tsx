
import { render, screen } from '@testing-library/react-native';
import Constants from 'expo-constants';
import { appConfig } from '@/config/env';
import { describeRunningUpdate } from '@/core/updates/update-info';
import { AboutSettings } from './AboutSettings';

jest.mock('@/components/ui/VisitorIcon', () => ({ VisitorIcon: () => null }));
jest.mock('@/core/updates/update-info', () => ({ describeRunningUpdate: jest.fn(() => null) }));
jest.mock('expo-constants', () => ({ expoConfig: null }));
jest.mock('@/config/env', () => ({
  appConfig: { appEnv: 'production', apiUrl: 'hidden-api-url', sentryDsn: 'hidden-dsn' },
}));

it.each(['production', 'staging', 'development'] as const)('shows the real version in %s', (appEnv) => {
  appConfig.appEnv = appEnv;
  jest.replaceProperty(Constants, 'expoConfig', { version: '0.1.0' } as typeof Constants.expoConfig);
  render(<AboutSettings />);
  expect(screen.getByText('Aura Museum')).toBeOnTheScreen();
  expect(screen.getByText('Phiên bản 0.1.0')).toBeOnTheScreen();
  expect(Boolean(screen.queryByText('Môi trường phát triển'))).toBe(appEnv === 'development');
  expect(screen.queryByText(/hidden-api-url|hidden-dsn/)).toBeNull();
  expect(screen.queryByRole('link')).toBeNull();
  jest.restoreAllMocks();
});

it('displays an unknown version if Expo provides no config', () => {
  appConfig.appEnv = 'production';
  render(<AboutSettings />);
  expect(screen.getByText('Phiên bản Không xác định')).toBeOnTheScreen();
});

it('shows the running OTA update when one is applied', () => {
  jest.mocked(describeRunningUpdate).mockReturnValueOnce('preview · 0.1.0 · 1a2b3c4d');
  render(<AboutSettings />);
  expect(screen.getByText('preview · 0.1.0 · 1a2b3c4d')).toBeOnTheScreen();
});
