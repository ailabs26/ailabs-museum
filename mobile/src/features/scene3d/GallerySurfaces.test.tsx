import { act, render } from '@testing-library/react-native';
import { Texture, TextureLoader } from 'three';
import { GallerySurfaces, useGallerySurfaces } from './GallerySurfaces';
import { getGalleryTheme } from './galleryTheme';

const mockInvalidate = jest.fn();
const mockGl = { capabilities: { getMaxAnisotropy: () => 16 } };
jest.mock('@react-three/fiber/native', () => ({
  useThree: () => ({ gl: mockGl, invalidate: mockInvalidate }),
}));

let requests: { texture: Texture; succeed: () => void; fail: () => void }[] = [];
beforeEach(() => {
  requests = [];
  mockInvalidate.mockClear();
  jest.spyOn(TextureLoader.prototype, 'load').mockImplementation((_url, onLoad, _progress, onError) => {
    const texture = new Texture();
    requests.push({
      texture,
      succeed: () => {
        texture.image = { width: 1, height: 1 };
        onLoad?.(texture);
      },
      fail: () => onError?.(new Error('missing')),
    });
    return texture;
  });
});
afterEach(() => { jest.restoreAllMocks(); });

const theme = getGalleryTheme();
let surfaces: ReturnType<typeof useGallerySurfaces>;
function Probe() {
  surfaces = useGallerySurfaces();
  return null;
}
const room = (anisotropy: number) => (
  <GallerySurfaces theme={theme} anisotropy={anisotropy}><Probe /></GallerySurfaces>
);

describe('GallerySurfaces', () => {
  it('gắn cả bộ texture trong một lần vẽ, kể cả khi một ảnh lỗi', () => {
    render(room(4));
    expect(requests.length).toBeGreaterThan(5);
    mockInvalidate.mockClear();
    const [first, second, ...rest] = requests;

    act(() => {
      first!.succeed();
      rest.forEach((request) => request.succeed());
    });
    expect(mockInvalidate).not.toHaveBeenCalled();
    expect(surfaces.stone.map).toBeNull();

    act(() => second!.fail());
    expect(mockInvalidate).toHaveBeenCalledTimes(1);
    expect(surfaces.stone.map).toBe(first!.texture);
    expect(surfaces.floor.map).toBe(first!.texture);
    expect(surfaces.stone.normalMap).toBeNull();
    expect(surfaces.plaster.map).not.toBeNull();
  });

  it('đổi mức chất lượng mà không tạo lại vật liệu hay nạp lại texture', () => {
    const view = render(room(8));
    act(() => requests.forEach((request) => request.succeed()));
    const { stone } = surfaces;
    const map = stone.map!;
    const count = requests.length;
    const version = map.version;
    const disposed = jest.fn();
    stone.addEventListener('dispose', disposed);
    expect(map.anisotropy).toBe(8);

    view.rerender(room(2));

    expect(requests).toHaveLength(count);
    expect(disposed).not.toHaveBeenCalled();
    expect(surfaces.stone).toBe(stone);
    expect(stone.map).toBe(map);
    expect(map.anisotropy).toBe(2);
    expect(map.version).toBeGreaterThan(version);
  });
});