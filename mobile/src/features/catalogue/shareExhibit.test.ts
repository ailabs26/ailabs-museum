import { Platform, Share } from 'react-native';
import { buildExhibitShareUrl, shareExhibit } from './shareExhibit';

const id = '10000000-0000-4000-8000-000000000001';
const input = { exhibitId: id, name: 'Trống đồng', message: 'Khám phá Trống đồng tại Aura Museum' };
const originalOs = Platform.OS;
const originalNavigator = globalThis.navigator;

jest.mock('expo-linking', () => ({
  createURL: (path: string) => `auramuseum://${path.replace(/^\//, '')}`,
}));

function setClipboard(writeText: jest.Mock) {
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true, writable: true, value: { ...originalNavigator, clipboard: { writeText } },
  });
}

function setOs(os: typeof Platform.OS) {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}

afterEach(() => {
  jest.restoreAllMocks();
  setOs(originalOs);
  Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: originalNavigator });
});

it('builds the QR short link for the exhibit', () => {
  expect(buildExhibitShareUrl(id)).toBe(`auramuseum://e/${id}`);
});

it('passes the url separately on iOS and inside the message on Android', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
  setOs('ios');
  await expect(shareExhibit(input)).resolves.toBe('shared');
  expect(share).toHaveBeenLastCalledWith(
    { title: 'Trống đồng', message: input.message, url: `auramuseum://e/${id}` },
    expect.objectContaining({ dialogTitle: 'Trống đồng' }),
  );
  setOs('android');
  await shareExhibit(input);
  expect(share).toHaveBeenLastCalledWith(
    { title: 'Trống đồng', message: `${input.message}\nauramuseum://e/${id}` },
    expect.anything(),
  );
});

it('reports a dismissed share sheet', async () => {
  jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.dismissedAction });
  await expect(shareExhibit(input)).resolves.toBe('dismissed');
});

it('copies the link on web when Web Share is unavailable, otherwise reports failure', async () => {
  jest.spyOn(Share, 'share').mockRejectedValue(new Error('Share is not supported in this browser'));
  setOs('web');
  const writeText = jest.fn().mockResolvedValue(undefined);
  setClipboard(writeText);
  await expect(shareExhibit(input)).resolves.toBe('copied');
  expect(writeText).toHaveBeenCalledWith(`auramuseum://e/${id}`);

  writeText.mockRejectedValueOnce(new Error('denied'));
  await expect(shareExhibit(input)).resolves.toBe('failed');

  setOs('android');
  await expect(shareExhibit(input)).resolves.toBe('failed');
});
