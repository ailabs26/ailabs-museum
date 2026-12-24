import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { AudioGuidePlayer } from './AudioGuidePlayer';
import { GlobalAudioProvider } from '@/features/audio/GlobalAudioProvider';
import type { PublicExhibitAudioTrack } from '@/features/scene3d/museumTypes';

import type { AppLocale } from '@/core/i18n/locales';
import type { Translator } from '@/core/i18n/I18nProvider';

let mockLocale: AppLocale = 'vi';
let mockTranslations: Record<string, string> = {};

jest.mock('@/core/i18n/I18nProvider', () => ({
  useI18n: () => {
    const t: Translator = (key, fallback, params) => {
      const { fillParams } = jest.requireActual('@/core/i18n/locales');
      return fillParams(mockTranslations[key] ?? fallback, params);
    };
    return { locale: mockLocale, t };
  },
}));

const mockSound = {
  setOnPlaybackStatusUpdate: jest.fn(),
  playAsync: jest.fn(async () => undefined),
  pauseAsync: jest.fn(async () => undefined),
  setPositionAsync: jest.fn(async () => undefined),
  replayAsync: jest.fn(async () => undefined),
  unloadAsync: jest.fn(async () => undefined),
  setRateAsync: jest.fn(async () => undefined),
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
  beforeEach(() => {
    jest.clearAllMocks();
    mockLocale = 'vi';
    mockTranslations = {};
  });
  afterEach(() => onlineManager.setOnline(true));

  it('nạp track đầu, play/pause gọi expo-av', async () => {
    render(wrap(<AudioGuidePlayer exhibitId="first" audio={{ vi: track('vi.mp3'), en: null }} />));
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
    render(wrap(<AudioGuidePlayer exhibitId="first" audio={{ vi: track('vi.mp3'), en: track('en.mp3') }} />));
    await act(async () => undefined);

    expect(screen.getByRole('radio', { name: 'Tiếng Việt', checked: true })).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('radio', { name: 'English', checked: false }));
    await act(async () => undefined);
    expect(screen.getByRole('radio', { name: 'English', checked: true })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Tiếng Việt', checked: false })).toBeOnTheScreen();
    expect(Audio.Sound.createAsync).toHaveBeenCalledWith(
      { uri: 'en.mp3' },
      expect.any(Object),
      expect.any(Function),
    );
  });

  it('không render gì khi không có track nào', () => {
    render(wrap(<AudioGuidePlayer exhibitId="first" audio={{ vi: null, en: null }} />));
    expect(screen.queryByText('Thuyết minh audio')).toBeNull();
  });

  it('starts with the app language and resets a manual choice on locale or exhibit changes', async () => {
    const audio = { vi: track('vi.mp3'), en: track('en.mp3') };
    mockLocale = 'en';
    const { rerender } = render(wrap(<AudioGuidePlayer exhibitId="first" audio={audio} />));
    await act(async () => undefined);
    expect(screen.getByRole('radio', { name: 'English', checked: true })).toBeTruthy();
    expect(Audio.Sound.createAsync).toHaveBeenLastCalledWith(
      { uri: 'en.mp3' }, { shouldPlay: false }, expect.any(Function),
    );
    fireEvent.press(screen.getByRole('radio', { name: 'Tiếng Việt' }));
    await act(async () => undefined);
    expect(screen.getByText('Ngôn ngữ bản thu: Tiếng Việt')).toBeTruthy();

    mockLocale = 'ja';
    rerender(wrap(<AudioGuidePlayer exhibitId="first" audio={audio} />));
    await act(async () => undefined);
    expect(Audio.Sound.createAsync).toHaveBeenCalledTimes(2);

    mockLocale = 'en';
    rerender(wrap(<AudioGuidePlayer exhibitId="first" audio={audio} />));
    await act(async () => undefined);
    expect(Audio.Sound.createAsync).toHaveBeenLastCalledWith(
      { uri: 'en.mp3' }, { shouldPlay: false }, expect.any(Function),
    );
    fireEvent.press(screen.getByRole('radio', { name: 'Tiếng Việt' }));
    await act(async () => undefined);
    rerender(wrap(<AudioGuidePlayer exhibitId="second" audio={audio} />));
    await act(async () => undefined);
    expect(Audio.Sound.createAsync).toHaveBeenLastCalledWith(
      { uri: 'en.mp3' }, { shouldPlay: false }, expect.any(Function),
    );
  });

  it('loads EN-only audio with a notice and never restores a vanished manual track', async () => {
    const audio = { vi: track('vi.mp3'), en: track('en.mp3') };
    const { rerender } = render(wrap(<AudioGuidePlayer exhibitId="first" audio={{ vi: null, en: audio.en }} />));
    await act(async () => undefined);
    expect(screen.getByText('Ngôn ngữ bản thu: English')).toBeTruthy();
    expect(Audio.Sound.createAsync).toHaveBeenLastCalledWith(
      { uri: 'en.mp3' }, { shouldPlay: false }, expect.any(Function),
    );
    rerender(wrap(<AudioGuidePlayer exhibitId="first" audio={audio} />));
    await act(async () => undefined);
    fireEvent.press(screen.getByRole('radio', { name: 'English' }));
    await act(async () => undefined);
    rerender(wrap(<AudioGuidePlayer exhibitId="first" audio={{ vi: audio.vi, en: null }} />));
    await act(async () => undefined);
    rerender(wrap(<AudioGuidePlayer exhibitId="first" audio={audio} />));
    await act(async () => undefined);
    expect(screen.getByRole('radio', { name: 'Tiếng Việt', checked: true })).toBeTruthy();
    expect(Audio.Sound.createAsync).toHaveBeenLastCalledWith(
      { uri: 'vi.mp3' }, { shouldPlay: false }, expect.any(Function),
    );
  });

  it('updates translated controls without reloading audio or discarding manual selection', async () => {
    const audio = { vi: track('vi.mp3'), en: track('en.mp3') };
    const node = wrap(<AudioGuidePlayer exhibitId="first" audio={audio} />);
    const { rerender } = render(node);
    await act(async () => undefined);
    fireEvent.press(screen.getByRole('radio', { name: 'English' }));
    await act(async () => undefined);

    mockTranslations = {
      'ui.audio.default-label': 'Audio narration',
      'ui.mobile.audio.play-a11y': 'Play audio',
      'ui.mobile.audio.seek-back': 'Go back 10 seconds',
      'ui.mobile.audio.seek-forward': 'Go forward 10 seconds',
      'ui.mobile.audio.language-fallback': 'Audio language: {language}',
    };
    rerender(wrap(<AudioGuidePlayer exhibitId="first" audio={audio} />));
    expect(screen.getByText('Audio narration')).toBeTruthy();
    expect(screen.getByLabelText('Play audio')).toBeTruthy();
    expect(screen.getByLabelText('Go back 10 seconds')).toBeTruthy();
    expect(screen.getByLabelText('Go forward 10 seconds')).toBeTruthy();
    expect(screen.getByText('Audio language: English')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'English', checked: true })).toBeTruthy();
    expect(Audio.Sound.createAsync).toHaveBeenCalledTimes(2);
  });

  it('retries a failed load without playing and uses a dash for unknown duration', async () => {
    Audio.Sound.createAsync.mockRejectedValueOnce(new Error('Private load failure'))
      .mockImplementationOnce(async (_source: unknown, _opts: unknown, onStatus: (status: unknown) => void) => {
        onStatus({ isLoaded: true, isPlaying: false, positionMillis: 0 });
        return { sound: mockSound };
      });
    render(wrap(<AudioGuidePlayer exhibitId="first" audio={{ vi: track('vi.mp3'), en: null }} />));
    expect(await screen.findByRole('alert')).toBeOnTheScreen();
    expect(screen.queryByText('Private load failure')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
    await act(async () => undefined);
    expect(Audio.Sound.createAsync).toHaveBeenCalledTimes(2);
    expect(Audio.Sound.createAsync).toHaveBeenLastCalledWith(
      { uri: 'vi.mp3' }, { shouldPlay: false }, expect.any(Function),
    );
    expect(screen.getByText('—')).toBeOnTheScreen();
    const progress = screen.getByRole('progressbar', { name: 'Tiến độ thuyết minh' });
    expect(progress.props.accessibilityValue?.now).toBeUndefined();
    expect(mockSound.playAsync).not.toHaveBeenCalled();
  });

  it('does not open a remote track offline and reconnects without autoplay', async () => {
    onlineManager.setOnline(false);
    render(wrap(<AudioGuidePlayer exhibitId="first" audio={{ vi: track('vi.mp3'), en: null }} />));
    expect(screen.getByText('Cần kết nối mạng để nghe thuyết minh.')).toBeOnTheScreen();
    expect(Audio.Sound.createAsync).not.toHaveBeenCalled();
    await act(async () => { onlineManager.setOnline(true); });
    expect(Audio.Sound.createAsync).toHaveBeenCalledTimes(1);
    expect(mockSound.playAsync).not.toHaveBeenCalled();
  });

  it('labels a buffering track as pausable and lets the listener cancel playback', async () => {
    Audio.Sound.createAsync.mockImplementationOnce(async (_source: unknown, _opts: unknown, onStatus: (status: unknown) => void) => {
      onStatus({ isLoaded: true, isPlaying: false, shouldPlay: true, positionMillis: 800, durationMillis: 12000 });
      return { sound: mockSound };
    });
    render(wrap(<AudioGuidePlayer exhibitId="first" audio={{ vi: track('vi.mp3'), en: null }} />));
    fireEvent.press(await screen.findByRole('button', { name: 'Tạm dừng audio' }));
    expect(mockSound.pauseAsync).toHaveBeenCalledTimes(1);
    expect(mockSound.playAsync).not.toHaveBeenCalled();
  });

  it('offers playback speeds as a radio group and applies the chosen rate', async () => {
    render(wrap(<AudioGuidePlayer exhibitId="first" audio={{ vi: track('vi.mp3'), en: null }} />));
    await screen.findByRole('button', { name: 'Phát audio' });
    const normal = screen.getByTestId('audio-rate-1');
    expect(normal.props.accessibilityState).toMatchObject({ checked: true });
    fireEvent.press(screen.getByTestId('audio-rate-1.25'));
    await act(async () => undefined);
    expect(mockSound.setRateAsync).toHaveBeenCalledWith(1.25, true, undefined);
    expect(screen.getByTestId('audio-rate-1.25').props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId('audio-rate-1').props.accessibilityState).toMatchObject({ checked: false });
  });

  describe('trong GlobalAudioProvider', () => {
    const shared = (node: React.ReactNode) => wrap(<GlobalAudioProvider>{node}</GlobalAudioProvider>);

    it('keeps a started guide playing after leaving the exhibit and lets another exhibit take over on play', async () => {
      const { rerender } = render(shared(
        <AudioGuidePlayer exhibitId="a" title="Bình gốm" audio={{ vi: track('a.mp3'), en: null }} />,
      ));
      await act(async () => undefined);
      fireEvent.press(screen.getByRole('button', { name: 'Phát audio' }));
      await act(async () => undefined);
      expect(mockSound.playAsync).toHaveBeenCalledTimes(1);

      rerender(shared(<AudioGuidePlayer exhibitId="b" title="Trống đồng" audio={{ vi: track('b.mp3'), en: null }} />));
      await act(async () => undefined);
      expect(mockSound.unloadAsync).not.toHaveBeenCalled();
      expect(Audio.Sound.createAsync).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Đang mở audio…')).toBeNull();

      fireEvent.press(screen.getByRole('button', { name: 'Phát audio' }));
      await act(async () => undefined);
      expect(mockSound.unloadAsync).toHaveBeenCalled();
      expect(Audio.Sound.createAsync).toHaveBeenLastCalledWith(
        { uri: 'b.mp3' }, { shouldPlay: true }, expect.any(Function),
      );
    });

    it('releases a preloaded guide the listener never played', async () => {
      const { rerender } = render(shared(
        <AudioGuidePlayer exhibitId="a" audio={{ vi: track('a.mp3'), en: null }} />,
      ));
      await act(async () => undefined);
      rerender(shared(<AudioGuidePlayer exhibitId="b" audio={{ vi: track('b.mp3'), en: null }} />));
      await act(async () => undefined);
      expect(mockSound.unloadAsync).toHaveBeenCalled();
      expect(Audio.Sound.createAsync).toHaveBeenLastCalledWith(
        { uri: 'b.mp3' }, { shouldPlay: false }, expect.any(Function),
      );
    });

    describe('mở lại trang của hiện vật đang nghe', () => {
      const audio = { vi: track('vi.mp3'), en: track('en.mp3') };
      const page = (exhibitId = 'a') => shared(<AudioGuidePlayer exhibitId={exhibitId} audio={audio} />);
      const settle = () => act(async () => undefined);
      const press = async (role: 'button' | 'radio', name: string) => {
        fireEvent.press(screen.getByRole(role, { name }));
        await settle();
      };
      const loaded = () => Audio.Sound.createAsync.mock.calls.map(([source]: [{ uri: string }]) => source.uri);
      /** App tiếng Việt, khách chọn bản tiếng Anh rồi rời trang (bấm Phát trước khi rời nếu `play`). */
      const chooseEnglishThenLeave = async ({ play }: { play: boolean }) => {
        const { rerender } = render(page());
        await settle();
        await press('radio', 'English');
        if (play) await press('button', 'Phát audio');
        rerender(shared(null));
        await settle();
        jest.clearAllMocks();
        return async (node: React.ReactElement) => {
          rerender(node);
          await settle();
        };
      };

      it('giữ bản thu đang nghe thay vì về ngôn ngữ app và ngắt bài', async () => {
        const open = await chooseEnglishThenLeave({ play: true });
        await open(page());
        expect(screen.getByRole('radio', { name: 'English', checked: true })).toBeOnTheScreen();
        expect(screen.getByText('Ngôn ngữ bản thu: English')).toBeOnTheScreen();
        expect(loaded()).toEqual([]);
        expect(mockSound.unloadAsync).not.toHaveBeenCalled();
      });

      it('vẫn đổi được sang bản khác khi khách tự chọn', async () => {
        const open = await chooseEnglishThenLeave({ play: true });
        await open(page());
        await press('radio', 'Tiếng Việt');
        expect(screen.getByRole('radio', { name: 'Tiếng Việt', checked: true })).toBeOnTheScreen();
        expect(loaded()).toEqual(['vi.mp3']);
        expect(mockSound.unloadAsync).toHaveBeenCalledTimes(1);
      });

      it('đổi ngôn ngữ app trong lúc nghe -> vẫn giữ bản đang nghe', async () => {
        const open = await chooseEnglishThenLeave({ play: true });
        mockLocale = 'fr';
        await open(page());
        expect(screen.getByRole('radio', { name: 'English', checked: true })).toBeOnTheScreen();
        expect(loaded()).toEqual([]);
      });

      it('chưa bấm Phát, hoặc mở hiện vật khác -> theo ngôn ngữ app như cũ', async () => {
        const openUnplayed = await chooseEnglishThenLeave({ play: false });
        await openUnplayed(page());
        expect(screen.getByRole('radio', { name: 'Tiếng Việt', checked: true })).toBeOnTheScreen();
        expect(loaded()).toEqual(['vi.mp3']);
        screen.unmount();

        const open = await chooseEnglishThenLeave({ play: true });
        await open(page('b'));
        expect(screen.getByRole('radio', { name: 'Tiếng Việt', checked: true })).toBeOnTheScreen();
        expect(mockSound.unloadAsync).not.toHaveBeenCalled();
      });
    });
  });
});
