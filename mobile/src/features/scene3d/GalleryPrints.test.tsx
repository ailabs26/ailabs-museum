import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { View } from 'react-native';
import { Texture, TextureLoader } from 'three';
import { GalleryPrints, useGalleryPrints } from './GalleryPrints';
import { getGalleryTheme } from './galleryTheme';
import type { MuseumDisplay } from './museumTypes';

const mockCapture = jest.fn<Promise<string>, []>();
const mockRelease = jest.fn();
jest.mock('react-native-view-shot', () => ({
  captureRef: () => mockCapture(),
  releaseCapture: (uri: string) => mockRelease(uri),
}));

const display: MuseumDisplay = {
  id: 'drum', title: 'Trống đồng', description: '', position: [0, 0, 0], shape: 'torus', color: '#B45309',
};
const displays = [display];
const theme = getGalleryTheme();
let prints: ReadonlyMap<string, Texture>;
function Host({ selectedId }: { selectedId: string | null }) {
  const gallery = useGalleryPrints();
  prints = gallery.prints;
  return <GalleryPrints displays={displays} selectedId={selectedId} publish={gallery.publish} theme={theme} low />;
}

async function layoutPrint() {
  const label = screen.getByText('Trống đồng', { includeHiddenElements: true });
  const host = screen.UNSAFE_getAllByType(View).find((view) => view.props.onLayout && view.props.collapsable === false);
  expect(label).toBeTruthy();
  await act(async () => {
    fireEvent(host!, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 256, height: 64 } } });
  });
  await act(async () => { await jest.advanceTimersByTimeAsync(40); });
}

beforeEach(() => {
  jest.useFakeTimers();
  mockCapture.mockReset();
  mockRelease.mockReset();
  jest.spyOn(TextureLoader.prototype, 'loadAsync').mockImplementation(async (uri) => {
    const texture = new Texture();
    texture.name = String(uri);
    return texture;
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('GalleryPrints', () => {
  it('giữ biển tên cũ tới khi biển mới chụp xong rồi mới dọn', async () => {
    mockCapture.mockResolvedValueOnce('first.png');
    const view = render(<Host selectedId={null} />);
    await layoutPrint();
    const first = prints.get('drum')!;
    expect(first.name).toBe('first.png');
    const disposed = jest.fn();
    first.addEventListener('dispose', disposed);

    let finish!: (uri: string) => void;
    mockCapture.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    view.rerender(<Host selectedId="drum" />);
    expect(prints.get('drum')).toBe(first);
    await layoutPrint();
    expect(prints.get('drum')).toBe(first);
    expect(disposed).not.toHaveBeenCalled();
    expect(mockRelease).not.toHaveBeenCalled();

    await act(async () => { finish('second.png'); });
    expect(prints.get('drum')?.name).toBe('second.png');
    expect(disposed).toHaveBeenCalledTimes(1);
    expect(mockRelease.mock.calls).toEqual([['first.png']]);

    view.unmount();
    expect(mockRelease.mock.calls).toEqual([['first.png'], ['second.png']]);
  });

  it('vẫn còn biển tên khi lần chụp lại bị lỗi', async () => {
    mockCapture.mockResolvedValueOnce('first.png').mockRejectedValueOnce(new Error('capture failed'));
    const view = render(<Host selectedId={null} />);
    await layoutPrint();
    view.rerender(<Host selectedId="drum" />);
    await layoutPrint();
    expect(mockCapture).toHaveBeenCalledTimes(2);
    expect(prints.get('drum')?.name).toBe('first.png');
    view.unmount();
  });
});