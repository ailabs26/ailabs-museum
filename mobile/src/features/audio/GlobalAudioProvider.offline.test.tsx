import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { fileCache } from '@/core/cache/file-cache';
import { AudioGuidePlayer } from '@/features/catalogue/AudioGuidePlayer';
import { GlobalAudioProvider } from './GlobalAudioProvider';
import { MiniAudioBar } from './MiniAudioBar';

jest.mock('expo-file-system', () => jest.requireActual('@/core/cache/file-system-mock').fileSystemMock());
jest.mock('expo-av', () => ({
  Audio: { setAudioModeAsync: jest.fn(async () => undefined), Sound: { createAsync: jest.fn() } },
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('expo-image', () => ({ Image: () => null }));

const { Audio } = jest.requireMock('expo-av') as { Audio: { Sound: { createAsync: jest.Mock } } };
const fs = FileSystem as unknown as {
  __files: Map<string, string>;
  __setDownload: (fn: (url: string) => { status: number; body?: string } | Error) => void;
};

const BODY = '8-bytes!';
const REMOTE = 'https://cdn.test/vi.mp3';
const LOCAL = 'file:///cache/aura-file-cache/audio/media-vi.mp3';
const DOWNLOAD = 'Tải bản thu (8 B) để nghe offline';

type Status = { isPlaying?: boolean; shouldPlay?: boolean; positionMillis?: number };
/** Các `Sound` đã mở, theo thứ tự: nguồn, trạng thái lúc nạp và điều khiển trạng thái native giả. */
let sounds: {
  uri: string;
  initial: Status;
  playAsync: jest.Mock;
  unloadAsync: jest.Mock;
  report: (next: Status) => void;
  fail: () => void;
}[] = [];

/** Như app thật: trang hiện vật có trình phát; rời trang thì còn thanh mini trên tab bar. */
const App = ({ onPage, url = REMOTE, id = 'media-vi' }: { onPage: boolean; url?: string; id?: string }) => (
  <ThemeProvider>
    <GlobalAudioProvider>
      {onPage ? (
        <AudioGuidePlayer
          exhibitId="x"
          title="Bình gốm"
          audio={{
            vi: { audio: { url, mimeType: 'audio/mpeg', id, sizeBytes: BODY.length }, subtitle: null, transcript: null },
            en: null,
          }}
        />
      ) : (
        <MiniAudioBar />
      )}
    </GlobalAudioProvider>
  </ThemeProvider>
);

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 10)));
const setOnline = async (online: boolean) => {
  act(() => onlineManager.setOnline(online));
  await settle();
};
const uris = () => sounds.map(({ uri }) => uri);
const press = async (name: string) => {
  fireEvent.press(screen.getByRole('button', { name }));
  await settle();
};
/**
 * Tải bản thu và chờ tải xong thật. Lượt tải giả kết thúc bằng một timer riêng: máy bận thì `settle` hết giờ
 * trước timer đó, nên phải chờ theo giao diện thay vì chờ một khoảng cố định.
 */
const downloadRecording = async () => {
  await press(DOWNLOAD);
  expect(await screen.findByText('Đã tải bản thu về máy, nghe được khi offline.')).toBeTruthy();
  await settle();
};

/** Mở trang, bấm Phát và nghe tới 0:30 từ stream. */
async function listenTo30s() {
  const view = render(<App onPage />);
  const go = async (onPage: boolean, recording?: { url: string; id?: string }) => {
    view.rerender(<App onPage={onPage} {...recording} />);
    await settle();
  };
  await settle();
  await press('Phát audio');
  act(() => sounds[0]!.report({ positionMillis: 30_000 }));
  expect(screen.getByText('0:30')).toBeTruthy();
  return go;
}

beforeEach(async () => {
  jest.clearAllMocks();
  sounds = [];
  Audio.Sound.createAsync.mockImplementation(async ({ uri }: { uri: string }, initial: Status, onStatus: (status: object) => void) => {
    const status = {
      isLoaded: true, isPlaying: Boolean(initial.shouldPlay), shouldPlay: Boolean(initial.shouldPlay),
      positionMillis: initial.positionMillis ?? 0, durationMillis: 60_000,
    };
    const report = (next: Status) => onStatus({ ...Object.assign(status, next) });
    const sound = {
      setOnPlaybackStatusUpdate: jest.fn(),
      playAsync: jest.fn(async () => report({ isPlaying: true, shouldPlay: true })),
      pauseAsync: jest.fn(async () => report({ isPlaying: false, shouldPlay: false })),
      replayAsync: jest.fn(async () => undefined),
      setPositionAsync: jest.fn(async () => undefined),
      setRateAsync: jest.fn(async () => undefined),
      unloadAsync: jest.fn(async () => undefined),
    };
    sounds.push({ uri, initial, ...sound, report, fail: () => onStatus({ isLoaded: false, error: 'Source error' }) });
    return { sound, status: { ...status } };
  });
  fs.__files.clear();
  fs.__setDownload(() => ({ status: 200, body: BODY }));
  await fileCache.clear();
});
afterEach(() => act(() => onlineManager.setOnline(true)));

describe('rời trang rồi mở lại', () => {
  it('đã tải bản thu trong lúc nghe -> nghe tiếp đúng chỗ, không nạp lại', async () => {
    const go = await listenTo30s();
    await downloadRecording();

    await go(false);
    await go(true);
    expect(uris()).toEqual([REMOTE]);
    expect(sounds[0]!.unloadAsync).not.toHaveBeenCalled();
    expect(screen.getByText('0:30')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tạm dừng audio' })).toBeEnabled();
  });

  it('API trả URL khác cho cùng bản thu -> không nạp lại', async () => {
    const go = await listenTo30s();
    await go(false);
    await go(true, { url: `${REMOTE}?v=2` });
    expect(uris()).toEqual([REMOTE]);
    expect(screen.getByText('0:30')).toBeTruthy();
  });

  it('hiện vật đã đổi sang bản thu khác -> nạp bản mới, không phát nhầm bản cũ', async () => {
    const go = await listenTo30s();
    await go(false);
    await go(true, { url: 'https://cdn.test/vi-moi.mp3', id: 'media-vi-moi' });
    expect(uris()).toEqual([REMOTE, 'https://cdn.test/vi-moi.mp3']);
    expect(sounds[0]!.unloadAsync).toHaveBeenCalledTimes(1);
    expect(sounds[1]!.initial).toEqual({ shouldPlay: false });
  });

  it('đã bấm Thử lại trước đó -> không nạp lại lần nữa', async () => {
    const go = await listenTo30s();
    act(() => sounds[0]!.fail());
    await press('Thử lại');
    expect(uris()).toEqual([REMOTE, REMOTE]);
    expect(sounds[1]!.initial).toEqual({ shouldPlay: false });
    await press('Phát audio');
    act(() => sounds[1]!.report({ positionMillis: 12_000 }));

    await go(false);
    await go(true);
    expect(uris()).toEqual([REMOTE, REMOTE]);
    expect(screen.getByText('0:12')).toBeTruthy();
  });

  it('đã đóng thanh mini -> phiên mới chọn lại nguồn, phát từ file đã tải', async () => {
    const go = await listenTo30s();
    await downloadRecording();
    await go(false);
    await press('Đóng trình phát thuyết minh');
    expect(sounds[0]!.unloadAsync).toHaveBeenCalledTimes(1);

    await go(true);
    expect(uris()).toEqual([REMOTE, LOCAL]);
    expect(sounds[1]!.initial).toEqual({ shouldPlay: false });
  });
});

describe('mất mạng khi nghe qua thanh mini', () => {
  it('bản thu đã tải -> phát tiếp từ file ở đúng vị trí', async () => {
    const go = await listenTo30s();
    await downloadRecording();
    await go(false);

    await setOnline(false);
    expect(uris()).toEqual([REMOTE, LOCAL]);
    expect(sounds[1]!.initial).toEqual({ shouldPlay: true, positionMillis: 30_000 });
    expect(sounds[0]!.unloadAsync).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Tạm dừng audio' })).toBeEnabled();
    expect(screen.queryByText('Cần kết nối mạng để nghe thuyết minh.')).toBeNull();

    // Có mạng lại: vẫn phát từ file, không nhảy về stream.
    await setOnline(true);
    expect(uris()).toEqual([REMOTE, LOCAL]);
  });

  it('stream hỏng trước khi app biết mất mạng -> chuyển sang file, giữ vị trí nhưng không tự phát', async () => {
    const go = await listenTo30s();
    await downloadRecording();
    await go(false);
    act(() => sounds[0]!.fail());

    await setOnline(false);
    expect(sounds[1]).toMatchObject({ uri: LOCAL, initial: { shouldPlay: false, positionMillis: 30_000 } });
    await press('Phát audio');
    expect(sounds[1]!.playAsync).toHaveBeenCalledTimes(1);
  });

  it('đang tạm dừng -> chuyển sang file, giữ vị trí và không tự phát', async () => {
    const go = await listenTo30s();
    await downloadRecording();
    await press('Tạm dừng audio');
    await go(false);

    await setOnline(false);
    expect(sounds[1]).toMatchObject({ uri: LOCAL, initial: { shouldPlay: false, positionMillis: 30_000 } });
    await press('Phát audio');
    expect(sounds[1]!.playAsync).toHaveBeenCalledTimes(1);
  });
});

describe('mất mạng khi bản thu chưa tải', () => {
  it.each([
    ['trang hiện vật', true, 'Bản thu này chưa được tải về máy. Kết nối mạng để nghe hoặc tải về.'],
    ['thanh mini', false, 'Cần kết nối mạng để nghe thuyết minh.'],
  ])('%s: đang tạm dừng -> báo cần mạng, không phát bản stream; có mạng lại thì phát được', async (_where, onPage, message) => {
    const go = await listenTo30s();
    await press('Tạm dừng audio');
    await go(onPage);
    sounds[0]!.playAsync.mockClear();

    await setOnline(false);
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Phát audio' })).toBeDisabled();
    await press('Phát audio');
    expect(sounds[0]!.playAsync).not.toHaveBeenCalled();

    await setOnline(true);
    expect(screen.queryByText(message)).toBeNull();
    await press('Phát audio');
    expect(sounds[0]!.playAsync).toHaveBeenCalledTimes(1);
    expect(uris()).toEqual([REMOTE]);
  });

  it.each([['trang hiện vật', true], ['thanh mini', false]])(
    '%s: đang phát phần đã đệm -> vẫn tạm dừng được, không bị ngắt ngang',
    async (_where, onPage) => {
      const go = await listenTo30s();
      await go(onPage);
      await setOnline(false);
      expect(sounds[0]!.unloadAsync).not.toHaveBeenCalled();
      await press('Tạm dừng audio');
      expect(screen.getByRole('button', { name: 'Phát audio' })).toBeDisabled();
    },
  );
});
