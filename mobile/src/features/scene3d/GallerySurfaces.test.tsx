import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Texture, TextureLoader } from 'three';
import { GallerySurfaces, useGallerySurfaces } from './GallerySurfaces';
import { getGalleryTheme } from './galleryTheme';
import { RoomDrawnSignal } from './RoomDrawnSignal';

let mockFrame: () => void = () => {};
const mockThree = { gl: { capabilities: { getMaxAnisotropy: () => 4 } }, invalidate: jest.fn() };
jest.mock('@react-three/fiber/native', () => ({
  useThree: (select?: (state: unknown) => unknown) => (select ? select(mockThree) : mockThree),
  useFrame: (callback: () => void) => { mockFrame = callback; },
}));

const theme = getGalleryTheme('technology');
let loads: { texture: Texture; succeed: () => void; fail: () => void }[];
let surfaces: ReturnType<typeof useGallerySurfaces>;

function Room() {
  surfaces = useGallerySurfaces();
  return <Text>room</Text>;
}

beforeEach(() => {
  loads = [];
  mockThree.invalidate.mockClear();
  jest.spyOn(TextureLoader.prototype, 'load').mockImplementation((_url, onLoad, _progress, onError) => {
    const texture = new Texture();
    loads.push({ texture, succeed: () => onLoad?.(texture), fail: () => onError?.(new Error('image')) });
    return texture;
  });
});
afterEach(() => jest.restoreAllMocks());

it('chỉ dựng phòng khi mọi ảnh đã xong, kể cả khi có ảnh lỗi', () => {
  render(<GallerySurfaces theme={theme}><Room /></GallerySurfaces>);
  act(() => loads.slice(1).forEach(load => load.succeed()));
  expect(screen.queryByText('room')).toBeNull();

  act(() => loads[0]!.fail());
  expect(screen.getByText('room')).toBeTruthy();
  expect(surfaces.stone.map).toBeNull();
  expect(surfaces.stone.normalMap).not.toBeNull();
});

it('tier thấp không tải normal/roughness map', () => {
  render(<GallerySurfaces theme={theme} detailed={false}><Room /></GallerySurfaces>);
  act(() => loads.forEach(load => load.succeed()));
  for (const material of [surfaces.stone, surfaces.floor, surfaces.plaster, surfaces.walnut]) {
    expect(material.map).not.toBeNull();
    expect(material.normalMap).toBeNull();
    expect(material.roughnessMap).toBeNull();
  }
});

it('giữ bộ vật liệu cũ tới khi bộ mới sẵn sàng rồi mới giải phóng', () => {
  const view = render(<GallerySurfaces theme={theme}><Room /></GallerySurfaces>);
  act(() => loads.forEach(load => load.succeed()));
  const old = surfaces.stone;
  const disposed = jest.fn();
  old.addEventListener('dispose', disposed);

  loads = [];
  view.rerender(<GallerySurfaces theme={theme} detailed={false}><Room /></GallerySurfaces>);
  expect(surfaces.stone).toBe(old);
  expect(disposed).not.toHaveBeenCalled();

  act(() => loads.forEach(load => load.succeed()));
  expect(surfaces.stone).not.toBe(old);
  expect(disposed).toHaveBeenCalledTimes(1);
});

it('báo phòng đã vẽ sau khung đầu tiên và rút lại khi gỡ', () => {
  const onChange = jest.fn();
  const view = render(<RoomDrawnSignal onChange={onChange} />);
  mockFrame();
  expect(onChange).not.toHaveBeenCalled();
  mockFrame();
  mockFrame();
  expect(onChange.mock.calls).toEqual([[true]]);
  view.unmount();
  expect(onChange).toHaveBeenLastCalledWith(false);
});
