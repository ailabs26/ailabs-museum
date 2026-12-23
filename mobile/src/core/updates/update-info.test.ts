import * as Updates from 'expo-updates';
import { describeRunningUpdate } from './update-info';

jest.mock('expo-updates', () => ({
  __esModule: true,
  isEnabled: true,
  isEmbeddedLaunch: false,
  updateId: '1a2b3c4d-5e6f-7a8b-9c0d-112233445566',
  channel: 'preview',
  runtimeVersion: '0.1.0',
}));

const mocked = Updates as { -readonly [K in keyof typeof Updates]: (typeof Updates)[K] };

afterEach(() => {
  Object.assign(mocked, { isEnabled: true, isEmbeddedLaunch: false, updateId: '1a2b3c4d-5e6f-7a8b-9c0d-112233445566' });
});

it('describes the downloaded OTA update', () => {
  expect(describeRunningUpdate()).toBe('preview · 0.1.0 · 1a2b3c4d');
});

it('returns null for the embedded bundle', () => {
  mocked.isEmbeddedLaunch = true;
  expect(describeRunningUpdate()).toBeNull();
});

it('returns null when updates are disabled', () => {
  mocked.isEnabled = false;
  expect(describeRunningUpdate()).toBeNull();
});
