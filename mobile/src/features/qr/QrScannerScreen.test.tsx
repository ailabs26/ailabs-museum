import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useCameraPermissions } from 'expo-camera';
import * as Linking from 'expo-linking';
import { ApiException } from '@/core/api/api-error';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { QrScannerScreen } from './QrScannerScreen';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('expo-linking', () => ({ openSettings: jest.fn(async () => undefined) }));

const ID = '3f2b8c1e-9a4d-4f6b-8e2a-1c5d7e9f0a3b';
const permission = (granted: boolean, canAskAgain = true) =>
  ({ granted, canAskAgain, status: granted ? 'granted' : 'denied', expires: 'never' }) as never;

const view = (props: Parameters<typeof QrScannerScreen>[0] = {}) =>
  render(<ThemeProvider><QrScannerScreen {...props} /></ThemeProvider>);

const scan = async (data: string) => {
  await act(async () => {
    screen.getByTestId('camera-view').props.onBarcodeScanned({ data, type: 'qr' });
  });
};

beforeEach(() => mockReplace.mockReset());

it('shows a bronze-framed QR camera with a torch switch', () => {
  view();
  expect(screen.getByRole('header', { name: 'Quét mã hiện vật' })).toBeOnTheScreen();
  expect(screen.getByTestId('camera-view').props.barcodeScannerSettings).toEqual({ barcodeTypes: ['qr'] });
  expect(screen.getAllByTestId(/^scan-corner-/)).toHaveLength(4);
  const torch = screen.getByRole('switch', { name: 'Đèn flash' });
  fireEvent.press(torch);
  expect(screen.getByTestId('camera-view').props.enableTorch).toBe(true);
  expect(screen.getByRole('switch', { name: 'Đèn flash' }).props.accessibilityState).toMatchObject({ checked: true });
});

it('opens an exhibit link that names its room without a lookup', async () => {
  const lookup = jest.fn();
  view({ lookup });
  await scan(`auramuseum://exhibit/${ID}?slug=phong-gom`);
  expect(lookup).not.toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/exhibit/[exhibitId]', params: { exhibitId: ID, slug: 'phong-gom' } });
});

it('looks up a bare exhibit code, then opens it and ignores repeated scans meanwhile', async () => {
  let resolve!: (value: { exhibitId: string; roomSlug: string }) => void;
  const lookup = jest.fn(() => new Promise<{ exhibitId: string; roomSlug: string }>((done) => { resolve = done; }));
  view({ lookup });
  await scan(ID);
  expect(screen.getByText('Đang tìm hiện vật…')).toBeOnTheScreen();
  expect(screen.getByTestId('camera-view').props.onBarcodeScanned).toBeUndefined();
  await act(async () => resolve({ exhibitId: ID, roomSlug: 'phong-gom' }));
  expect(lookup).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/exhibit/[exhibitId]', params: { exhibitId: ID, slug: 'phong-gom' } });
});

it('opens a room code in the 3D room', async () => {
  view();
  await scan('auramuseum://room/phong-gom');
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/room/[slug]', params: { slug: 'phong-gom' } });
});

it('opens an article from its web link', async () => {
  view();
  await scan('https://museum.example/posts/gom-co');
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/posts/[slug]', params: { slug: 'gom-co' } });
});

it('explains invalid, unknown and failed codes and lets the visitor scan again', async () => {
  const lookup = jest.fn()
    .mockRejectedValueOnce(new ApiException('Not found', 404))
    .mockRejectedValueOnce(new ApiException('Network', 0));
  view({ lookup });

  await scan('https://example.com/about');
  expect(screen.getByRole('alert')).toHaveTextContent('Mã này không phải mã hiện vật của Aura Museum.');
  expect(screen.getByTestId('camera-view').props.onBarcodeScanned).toBeUndefined();
  fireEvent.press(screen.getByTestId('scan-retry'));

  await scan(ID);
  expect(screen.getByRole('alert')).toHaveTextContent('Không tìm thấy hiện vật cho mã này.');
  fireEvent.press(screen.getByTestId('scan-retry'));

  await scan(ID);
  expect(screen.getByRole('alert')).toHaveTextContent('Không tra cứu được hiện vật. Kiểm tra kết nối rồi thử lại.');
  expect(mockReplace).not.toHaveBeenCalled();
});

it('asks for camera permission, or sends a blocked visitor to Settings', () => {
  const request = jest.fn(async () => permission(true));
  jest.mocked(useCameraPermissions).mockReturnValueOnce([permission(false), request, jest.fn()] as never);
  const { unmount } = view();
  fireEvent.press(screen.getByTestId('scan-allow-camera'));
  expect(request).toHaveBeenCalled();
  expect(screen.queryByTestId('camera-view')).toBeNull();
  unmount();

  jest.mocked(useCameraPermissions).mockReturnValueOnce([permission(false, false), jest.fn(), jest.fn()] as never);
  view();
  fireEvent.press(screen.getByTestId('scan-open-settings'));
  expect(Linking.openSettings).toHaveBeenCalled();
});

it('falls back to manual entry on the web and opens the typed code', async () => {
  const lookup = jest.fn(async () => ({ exhibitId: ID, roomSlug: 'phong-gom' }));
  view({ lookup, cameraSupported: false });
  expect(screen.queryByTestId('camera-view')).toBeNull();
  expect(screen.getByTestId('scan-web-note')).toBeOnTheScreen();
  expect(screen.getByTestId('scan-manual-submit')).toBeDisabled();

  fireEvent.changeText(screen.getByLabelText('Mã hiện vật hoặc liên kết'), 'sai mã');
  await act(async () => fireEvent.press(screen.getByTestId('scan-manual-submit')));
  expect(screen.getByRole('alert')).toHaveTextContent('Mã này không phải mã hiện vật của Aura Museum.');

  fireEvent.changeText(screen.getByLabelText('Mã hiện vật hoặc liên kết'), ` ${ID} `);
  await act(async () => fireEvent.press(screen.getByTestId('scan-manual-submit')));
  expect(lookup).toHaveBeenCalledWith(ID);
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/exhibit/[exhibitId]', params: { exhibitId: ID, slug: 'phong-gom' } });
});
