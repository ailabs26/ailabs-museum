import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system';
import { Fragment } from 'react';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { fileCache } from '@/core/cache/file-cache';
import { GlobalAudioProvider } from '@/features/audio/GlobalAudioProvider';
import type { PublicExhibitAudioTrack } from '@/features/scene3d/museumTypes';
import { AudioGuidePlayer } from './AudioGuidePlayer';
import { notifyAudioCacheChanged } from './audioOfflineCache';
import { AUDIO_CANCEL_GUARD_MS } from './useOfflineAudio';

jest.mock('expo-file-system', () => jest.requireActual('@/core/cache/file-system-mock').fileSystemMock());

const mockSound = {
  setOnPlaybackStatusUpdate: jest.fn(),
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
      createAsync: jest.fn(async (_source: unknown, _opts: unknown, onStatus: (s: object) => void) => {
        onStatus({ isLoaded: true, isPlaying: false, positionMillis: 0, durationMillis: 60_000 });
        return { sound: mockSound };
      }),
    },
  },
}));

const { Audio } = jest.requireMock('expo-av') as { Audio: { Sound: { createAsync: jest.Mock } } };
const fs = FileSystem as unknown as {
  __files: Map<string, string>;
  __downloads: string[];
  __setDownload: (fn: (url: string) => { status: number; body?: string } | Error) => void;
};

const BODY = '8-bytes!';
const track = (lang: string, id = `media-${lang}`): PublicExhibitAudioTrack => ({
  audio: { url: `https://cdn.test/${lang}.mp3`, mimeType: 'audio/mpeg', id, sizeBytes: BODY.length },
  subtitle: null,
  transcript: null,
});
const LOCAL_VI = 'file:///cache/aura-file-cache/audio/media-vi.mp3';
const loadedUris = () => Audio.Sound.createAsync.mock.calls.map(([source]) => (source as { uri: string }).uri);
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 10)));

beforeEach(async () => {
  jest.clearAllMocks();
  fs.__files.clear();
  fs.__downloads.length = 0;
  fs.__setDownload(() => ({ status: 200, body: BODY }));
  await fileCache.clear();
});
afterEach(() => act(() => onlineManager.setOnline(true)));

describe.each([
  ['trình phát đơn lẻ', Fragment],
  ['trong GlobalAudioProvider như app thật', GlobalAudioProvider],
])('AudioGuidePlayer offline (MD-08): %s', (_name, Session) => {
  const open = (audio = { vi: track('vi'), en: track('en') as PublicExhibitAudioTrack | null }) =>
    render(<ThemeProvider><Session><AudioGuidePlayer exhibitId="x" audio={audio} /></Session></ThemeProvider>);

  it('không tự tải; khách bấm tải -> đã tải; bản đang nghe không bị mở lại', async () => {
    open();
    await settle();
    expect(loadedUris()).toEqual(['https://cdn.test/vi.mp3']);
    expect(fs.__downloads).toEqual([]);

    fireEvent.press(screen.getByRole('button', { name: 'Tải bản thu (8 B) để nghe offline' }));
    expect(await screen.findByText('Đã tải bản thu về máy, nghe được khi offline.')).toBeTruthy();
    expect(fs.__downloads).toEqual(['https://cdn.test/vi.mp3']);
    expect(loadedUris()).toEqual(['https://cdn.test/vi.mp3']);
  });

  it('đang stream mà mất mạng, bản thu đã tải -> chuyển sang phát từ file', async () => {
    open();
    await settle();
    fireEvent.press(screen.getByRole('button', { name: 'Tải bản thu (8 B) để nghe offline' }));
    await screen.findByText('Đã tải bản thu về máy, nghe được khi offline.');
    act(() => onlineManager.setOnline(false));
    await settle();
    expect(loadedUris()).toEqual(['https://cdn.test/vi.mp3', LOCAL_VI]);
    expect(screen.queryByText(/chưa được tải về máy|Cần kết nối mạng/)).toBeNull();
  });

  it('mở lại khi offline (sau restart) -> phát từ file, không gọi mạng', async () => {
    await fileCache.getOrDownload('https://cdn.test/vi.mp3', { kind: 'audio', key: 'media-vi' });
    fs.__downloads.length = 0;
    act(() => onlineManager.setOnline(false));
    open();
    await settle();
    expect(loadedUris()).toEqual([LOCAL_VI]);
    expect(fs.__downloads).toEqual([]);
    expect(screen.queryByText(/chưa được tải về máy/)).toBeNull();
    fireEvent.press(screen.getByLabelText('Phát audio'));
    await settle();
    expect(mockSound.playAsync).toHaveBeenCalled();
  });

  it('offline và chưa tải -> báo rõ, không mở audio, không có nút tải', async () => {
    act(() => onlineManager.setOnline(false));
    open();
    await settle();
    expect(screen.getByText('Bản thu này chưa được tải về máy. Kết nối mạng để nghe hoặc tải về.')).toBeTruthy();
    expect(loadedUris()).toEqual([]);
    expect(screen.queryByRole('button', { name: /Tải bản thu/ })).toBeNull();
  });

  it('đổi sang EN khi đang tải VI -> hủy VI, EN không mang tiến độ/kết quả của VI', async () => {
    open();
    await settle();
    fireEvent.press(screen.getByRole('button', { name: 'Tải bản thu (8 B) để nghe offline' }));
    fireEvent.press(screen.getByRole('radio', { name: 'English' }));
    await settle();
    expect(screen.getByRole('button', { name: 'Tải bản thu (8 B) để nghe offline' })).toBeTruthy();
    expect(screen.queryByText(/Đã tải bản thu/)).toBeNull();
    expect(await fileCache.get('audio', 'media-vi')).toBeNull();
    expect(loadedUris().at(-1)).toBe('https://cdn.test/en.mp3');
  });

  it('double-tap không tự hủy; Hủy sau đó thì dừng và không lưu', async () => {
    let release: () => void = () => undefined;
    let markStopped: () => void = () => undefined;
    const stopped = new Promise<void>((resolve) => (markStopped = resolve));
    fs.__setDownload(() => ({ status: 200, body: BODY }));
    const gate = new Promise<void>((resolve) => (release = resolve));
    const original = (FileSystem as unknown as { createDownloadResumable: jest.Mock }).createDownloadResumable;
    const real = original.getMockImplementation() as (...args: unknown[]) => { downloadAsync: () => Promise<unknown>; cancelAsync: () => Promise<void> };
    original.mockImplementationOnce((...args: unknown[]) => {
      const task = real(...args);
      return { ...task, downloadAsync: async () => (await gate, task.downloadAsync().finally(markStopped)) };
    });
    open();
    await settle();
    const button = screen.getByRole('button', { name: 'Tải bản thu (8 B) để nghe offline' });
    fireEvent.press(button);
    fireEvent.press(screen.getByRole('button', { name: 'Hủy tải bản thu' }));
    expect(screen.getByRole('button', { name: 'Hủy tải bản thu' })).toBeTruthy();

    await act(() => new Promise((resolve) => setTimeout(resolve, AUDIO_CANCEL_GUARD_MS + 10)));
    fireEvent.press(screen.getByRole('button', { name: 'Hủy tải bản thu' }));
    release();
    // Chờ lượt tải bị hủy dừng hẳn, nếu không lượt tải cùng bản thu ở test sau sẽ dính vào nó.
    await stopped;
    await settle();
    expect(screen.getByRole('button', { name: 'Tải bản thu (8 B) để nghe offline' })).toBeTruthy();
    expect(await fileCache.get('audio', 'media-vi')).toBeNull();
  });

  it('lỗi mạng khi tải -> thông báo đã dịch, cho tải lại', async () => {
    fs.__setDownload(() => new Error('socket hang up'));
    open();
    await settle();
    fireEvent.press(screen.getByRole('button', { name: 'Tải bản thu (8 B) để nghe offline' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Mất kết nối khi tải bản thu. Thử lại khi có mạng.'),
    );
    expect(screen.queryByText(/socket/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Tải bản thu (8 B) để nghe offline' })).toBeTruthy();
  });

  it('xóa cache audio ở Cài đặt -> player quay về nút tải', async () => {
    await fileCache.getOrDownload('https://cdn.test/vi.mp3', { kind: 'audio', key: 'media-vi' });
    open();
    expect(await screen.findByText('Đã tải bản thu về máy, nghe được khi offline.')).toBeTruthy();
    await act(async () => {
      await fileCache.clear('audio');
      notifyAudioCacheChanged();
    });
    expect(await screen.findByRole('button', { name: 'Tải bản thu (8 B) để nghe offline' })).toBeTruthy();
  });

  it('Hủy rồi Tải lại ngay -> tải lại được, không báo lỗi hết dung lượng', async () => {
    open();
    await settle();
    fireEvent.press(screen.getByRole('button', { name: 'Tải bản thu (8 B) để nghe offline' }));
    // Ba lần bấm liền nhau, không nhường event loop: lượt đầu chưa kịp dừng khi khách bấm tải lại.
    const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + AUDIO_CANCEL_GUARD_MS);
    fireEvent.press(screen.getByRole('button', { name: 'Hủy tải bản thu' }));
    now.mockRestore();
    fireEvent.press(screen.getByRole('button', { name: 'Tải bản thu (8 B) để nghe offline' }));
    expect(await screen.findByText('Đã tải bản thu về máy, nghe được khi offline.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await fileCache.get('audio', 'media-vi')).not.toBeNull();
  });

  it('payload không có mã media -> không hiện tính năng tải', async () => {
    const legacy = { audio: { url: 'https://cdn.test/vi.mp3', mimeType: 'audio/mpeg' }, subtitle: null, transcript: null };
    open({ vi: legacy, en: null });
    await settle();
    expect(screen.queryByRole('button', { name: /Tải bản thu/ })).toBeNull();
    expect(loadedUris()).toEqual(['https://cdn.test/vi.mp3']);
  });
});
