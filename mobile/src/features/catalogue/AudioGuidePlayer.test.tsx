import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { AudioGuidePlayer } from './AudioGuidePlayer';
import type { PublicExhibitAudioTrack } from '@/features/scene3d/museumTypes';

const mockSound = {
  playAsync: jest.fn(async () => undefined),
  pauseAsync: jest.fn(async () => undefined),
  setPositionAsync: jest.fn(async () => undefined),
  replayAsync: jest.fn(async () => undefined),
  unloadAsync: jest.fn(async () => undefined),
};

jest.mock('expo-av', () => ({
  Audio: {
    setAudioModeAsync: jest.fn(async () => undefined),
    Sound: {
      createAsync: jest.fn(async (_source, _opts, onStatus) => {
        onStatus({ isLoaded: true, isPlaying: false, positionMillis: 0, durationMillis: 60_000 });
        return { sound: mockSound };
      }),
    },
  },
}));

const { Audio } = require('expo-av');

const track = (url: string): PublicExhibitAudioTrack => ({
  audio: { url, mimeType: 'audio/mpeg' },
  subtitle: null,
  transcript: null,
});

const wrap = (node: React.ReactNode) => <ThemeProvider>{node}</ThemeProvider>;

describe('AudioGuidePlayer', () => {
  beforeEach(() => jest.clearAllMocks());

  it('nạp track đầu, play/pause gọi expo-av', async () => {
    render(wrap(<AudioGuidePlayer audio={{ vi: track('vi.mp3'), en: null }} />));
    await act(async () => undefined);

    expect(Audio.Sound.createAsync).toHaveBeenCalledWith(
      { uri: 'vi.mp3' },
      expect.any(Object),
      expect.any(Function),
    );
    fireEvent.press(screen.getByLabelText('Phát audio'));
    await act(async () => undefined);
    expect(mockSound.playAsync).toHaveBeenCalled();
  });

  it('đổi ngôn ngữ nạp lại track tương ứng', async () => {
    render(wrap(<AudioGuidePlayer audio={{ vi: track('vi.mp3'), en: track('en.mp3') }} />));
    await act(async () => undefined);

    fireEvent.press(screen.getByRole('radio', { name: 'English' }));
    await act(async () => undefined);
    expect(Audio.Sound.createAsync).toHaveBeenCalledWith(
      { uri: 'en.mp3' },
      expect.any(Object),
      expect.any(Function),
    );
  });

  it('không render gì khi không có track nào', () => {
    render(wrap(<AudioGuidePlayer audio={{ vi: null, en: null }} />));
    expect(screen.queryByText('Audio guide')).toBeNull();
  });
});
