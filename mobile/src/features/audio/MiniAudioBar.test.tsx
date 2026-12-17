import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import type { GlobalAudioValue } from './GlobalAudioProvider';
import { MiniAudioBar } from './MiniAudioBar';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return { Image: (props: Record<string, unknown>) => <View testID="mini-audio-thumb" {...props} /> };
});

let mockAudio: GlobalAudioValue | null = null;
jest.mock('./GlobalAudioProvider', () => ({ useOptionalGlobalAudio: () => mockAudio }));

function audio(overrides: Partial<GlobalAudioValue> = {}): GlobalAudioValue {
  return {
    activeKey: 'a:vi',
    activeTrack: { exhibitId: 'a', roomSlug: 'gom', exhibitTitle: 'Bình gốm', imageUrl: 'https://cdn/a.jpg', locale: 'vi' },
    started: true,
    state: {
      isLoaded: true, isPlaying: true, playRequested: true, hasEnded: false,
      positionMillis: 15_000, durationMillis: 60_000, error: false,
    },
    needsNetwork: false,
    rate: 1,
    claim: jest.fn(),
    release: jest.fn(),
    retry: jest.fn(),
    togglePlay: jest.fn(async () => undefined),
    seekBy: jest.fn(async () => undefined),
    setRate: jest.fn(async () => undefined),
    pause: jest.fn(async () => undefined),
    stop: jest.fn(),
    ...overrides,
  };
}

const view = () => render(<ThemeProvider><MiniAudioBar /></ThemeProvider>);

beforeEach(() => {
  mockPush.mockReset();
  mockAudio = null;
});

it('stays hidden outside the provider, without a track, or before the listener pressed play', () => {
  view();
  expect(screen.queryByTestId('mini-audio-bar')).toBeNull();
  mockAudio = audio({ activeTrack: null, activeKey: null });
  view();
  expect(screen.queryByTestId('mini-audio-bar')).toBeNull();
  mockAudio = audio({ started: false });
  view();
  expect(screen.queryByTestId('mini-audio-bar')).toBeNull();
});

it('shows the exhibit, a bronze progress line and toggles playback', () => {
  mockAudio = audio();
  view();
  expect(screen.getByText('Bình gốm')).toBeOnTheScreen();
  expect(screen.getByTestId('mini-audio-thumb')).toBeOnTheScreen();
  expect(screen.getByTestId('mini-audio-progress')).toHaveStyle({ width: '25%' });
  fireEvent.press(screen.getByRole('button', { name: 'Tạm dừng audio' }));
  expect(mockAudio.togglePlay).toHaveBeenCalledTimes(1);
});

it('reopens the exhibit and closes the player', () => {
  mockAudio = audio();
  view();
  fireEvent.press(screen.getByRole('button', { name: 'Mở Bình gốm' }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/exhibit/[exhibitId]', params: { exhibitId: 'a', slug: 'gom' } });
  fireEvent.press(screen.getByRole('button', { name: 'Đóng trình phát thuyết minh' }));
  expect(mockAudio.stop).toHaveBeenCalledTimes(1);
});

it('offers play while paused and disables controls until the track loads', () => {
  mockAudio = audio({
    activeTrack: { exhibitId: 'a', exhibitTitle: 'Bình gốm', locale: 'vi' },
    state: { isLoaded: false, isPlaying: false, playRequested: false, hasEnded: false, positionMillis: 0, durationMillis: 0, error: false },
  });
  view();
  const play = screen.getByRole('button', { name: 'Phát audio' });
  expect(play).toBeDisabled();
  expect(screen.queryByTestId('mini-audio-thumb')).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Mở Bình gốm' }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/exhibit/[exhibitId]', params: { exhibitId: 'a' } });
});

it('asks for a connection when the guide is not downloaded: pause still works, play does not', () => {
  const state = { isLoaded: true, hasEnded: false, positionMillis: 15_000, durationMillis: 60_000, error: false };
  mockAudio = audio({ needsNetwork: true, state: { ...state, isPlaying: true, playRequested: true } });
  const { rerender } = view();
  expect(screen.getByText('Cần kết nối mạng để nghe thuyết minh.')).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Tạm dừng audio' }));
  expect(mockAudio.togglePlay).toHaveBeenCalledTimes(1);

  mockAudio = audio({ needsNetwork: true, state: { ...state, isPlaying: false, playRequested: false } });
  rerender(<ThemeProvider><MiniAudioBar /></ThemeProvider>);
  expect(screen.getByRole('button', { name: 'Phát audio' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Đóng trình phát thuyết minh' })).toBeEnabled();
});
