import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { AccessibilityInfo, AppState, PixelRatio, StyleSheet } from 'react-native';
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Texture,
  TextureLoader,
  Vector3,
} from 'three';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { GALLERY_SLOTS, mapRoomDisplays } from './gallerySlots';
import { GALLERY_PICK_TARGET } from './galleryPicking';
import { GalleryRoomView } from './GalleryRoomView';
import { ArtifactHotspot3D } from './ArtifactHotspot3D';
import { QUALITY_PROFILES, type QualityTier } from './performanceTier';
import { GalleryRoomDisplays3D } from './GalleryRoomComponents';
import { GallerySurfaces } from './GallerySurfaces';
import { MuseumLighting } from './MuseumLighting';
import { presentGallery } from './galleryPresentation';
import { getGalleryTheme } from './galleryTheme';
import { getArtifactHotspots } from './artifactHotspots';
import { resolveHotspotStory } from './hotspotStory';
import type { LoadedGlbAsset, LoadGlbOptions } from './glbLoader';
import { normalizeModel } from './glbValidation';
import type { MuseumDisplay, PublicRoomPayload } from './museumTypes';
import type { RoomModelState } from './roomModelManager';
import { TouchCameraController, type TouchCameraControllerProps } from './TouchCameraController';
import { NAVIGATION } from './museumNavigation';
import { VrRig } from '@/features/vr/VrRig';

const mockCamera = new PerspectiveCamera(60, 0.56, 0.1, 100);
const mockScene = new Scene();
const mockSetPixelRatio = jest.fn();
const mockGl = { setPixelRatio: mockSetPixelRatio, capabilities: { getMaxAnisotropy: () => 4 } };
const mockInvalidate = jest.fn();
beforeEach(() => {
  jest.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture());
  // Mật độ 1: khung GL giả bằng đúng vùng hiển thị.
  jest.spyOn(PixelRatio, 'get').mockReturnValue(1);
  mockCanvasSize = viewport;
});
afterEach(() => { jest.restoreAllMocks(); });

const viewport = { width: 390, height: 700 };
let mockCanvasSize = viewport;
type FrameCallback = (state: unknown, delta: number) => void;
let mockCameraFrame: FrameCallback | null = null;

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
jest.mock('@react-three/fiber/native', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Canvas: ({ children, frameloop }: { children: React.ReactNode; frameloop: string }) =>
      React.createElement(View, { testID: 'mock-gallery-canvas', frameloop }, children),
    addTail: () => () => {},
    useFrame: (callback: FrameCallback) => {
      mockCameraFrame = callback;
    },
    useThree: () => ({
      camera: mockCamera,
      scene: mockScene,
      size: mockCanvasSize,
      gl: mockGl,
      invalidate: mockInvalidate,
    }),
  };
});

// Phòng coi như đã vẽ ngay; RoomDrawnSignal có test riêng.
jest.mock('./RoomDrawnSignal', () => {
  const React = require('react');
  return {
    RoomDrawnSignal: ({ onChange }: { onChange: (drawn: boolean) => void }) => {
      React.useEffect(() => {
        onChange(true);
        return () => onChange(false);
      }, [onChange]);
      return null;
    },
  };
});

function tapViewport(x: number, y: number) {
  const surface = screen.getByTestId('touch-look-surface');
  const touch = { identifier: 1, pageX: x + 4, pageY: y + 24, locationX: x, locationY: y };
  const event = (touches: (typeof touch)[]) => ({
    nativeEvent: { ...touch, touches, changedTouches: [touch] },
  });
  fireEvent(surface, 'touchStart', event([touch]));
  fireEvent(surface, 'touchEnd', event([]));
}

const roomId = 'room-museum';
const annotation = (id: string, label: string, positionX = 0) => ({
  id,
  label,
  body: `Nội dung ${label}`,
  positionX,
  positionY: 2.2,
  positionZ: 0,
  displayOrder: id === 'shared' ? 0 : 1,
});

const model = {
  id: '10000000-0000-4000-8000-000000000001',
  storageKey: 'models/test.glb',
  sizeBytes: 1024,
  checksumSha256: 'a'.repeat(64),
  url: `/rooms/demo/exhibits/10000000-0000-4000-8000-000000000001/model?version=${'a'.repeat(64)}`,
};

const room: Pick<PublicRoomPayload, 'id' | 'exhibits'> = {
  id: roomId,
  exhibits: ['bronze', 'pottery', 'wood'].map((id, displayOrder) => {
    const [positionX, positionY, positionZ] = GALLERY_SLOTS[displayOrder]!.position;
    return {
      id,
      positionX,
      positionY,
      positionZ,
      displayOrder,
      roomId,
      name: id,
      description: `Hiện vật ${id}`,
      placeholderShape: 'box',
      placeholderColor: '#846A4B',
      ...(id === 'bronze'
        ? {
            model,
            hotspots: [annotation('shared', 'Hoa văn', -0.25), annotation('edge', 'Viền', 0.25)],
          }
        : id === 'pottery'
          ? { hotspots: [annotation('shared', 'Men xanh')] }
          : {}),
    };
  }),
};

function markerInstances() {
  return screen.UNSAFE_queryAllByType(ArtifactHotspot3D);
}

function cameraFocusRequest(): TouchCameraControllerProps['focusRequest'] {
  return screen.UNSAFE_getByType(TouchCameraController).props.focusRequest;
}

function hotspotFocusRequest() {
  const request = cameraFocusRequest();
  return request && 'kind' in request && request.kind === 'hotspot' ? request : null;
}

function advanceCameraFrame() {
  const frame = mockCameraFrame;
  if (!frame) throw new Error('Missing frame callback');
  act(() => frame(undefined, 1 / 60));
}

function tapMarker(exhibitId: string, hotspotId: string) {
  const node = markerInstances().find(
    (instance) =>
      instance.props.hotspot.artifactId === exhibitId && instance.props.hotspot.id === hotspotId,
  );
  if (!node) throw new Error(`Missing marker ${exhibitId}/${hotspotId}`);
  // Mock Canvas hosts JSX. Materialize the marker meshes so the viewport still uses real Three.js rays.
  mockScene.clear();
  let target: Mesh | undefined;
  for (const instance of markerInstances()) {
    const mesh = instance.findByType('mesh');
    const placement = new Group();
    placement.position.set(...(instance.parent?.props.position as [number, number, number]));
    const args = mesh.findByType('sphereGeometry').props.args as [number, number, number];
    const marker = new Mesh(new SphereGeometry(...args), new MeshBasicMaterial());
    marker.position.set(...(mesh.props.position as [number, number, number]));
    marker.scale.setScalar(mesh.props.scale);
    marker.userData = mesh.props.userData;
    placement.add(marker);
    mockScene.add(placement);
    if (instance === node) target = marker;
  }
  if (!target) throw new Error('Missing target mesh');
  // On a portrait device the side bays require turning before the tap.
  const point = target.getWorldPosition(new Vector3());
  mockCamera.updateMatrixWorld();
  const projected = point.clone().project(mockCamera);
  if (Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1 || projected.z > 1) {
    mockCamera.lookAt(point);
    mockCamera.updateMatrixWorld();
  }
  const { x, y } = point.project(mockCamera);
  tapViewport(((x + 1) * viewport.width) / 2, ((1 - y) * viewport.height) / 2);
}

function readyAsset(): LoadedGlbAsset {
  const scene = new Group();
  const mesh = new Mesh(new BoxGeometry(3, 4, 2), new MeshBasicMaterial());
  mesh.position.set(1, 2, -1);
  scene.add(mesh);
  return {
    modelId: model.id,
    checksumSha256: model.checksumSha256,
    scene,
    scenes: [scene],
    normalization: normalizeModel(scene),
    quarantinedMeshCount: 0,
    source: 'cache',
    sizeBytes: model.sizeBytes,
    loadDurationMs: 1,
  };
}

describe('GalleryRoomView (MOB-E6-04)', () => {
  beforeEach(() => {
    mockSetPixelRatio.mockClear();
    mockCameraFrame = null;
    mockScene.clear();
    mockCamera.position.set(0, 0, 6);
    mockCamera.quaternion.identity();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({
      remove: jest.fn(),
    } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>);
  });

  const displays: MuseumDisplay[] = [
    {
      id: 'ex-1',
      title: 'Trống đồng Ngọc Lũ',
      description: 'Hiện vật trung tâm S01',
      position: [...GALLERY_SLOTS[0]!.position],
      shape: 'torus',
      color: '#B45309',
    },
    {
      id: 'ex-2',
      title: 'Bình gốm Chu Đậu',
      description: 'Hiện vật Bục S02',
      position: [...GALLERY_SLOTS[1]!.position],
      shape: 'cylinder',
      color: '#0F766E',
    },
  ];

  it('hiển thị phòng 3D chuẩn 5 bục, chuyển đổi mượt sang danh sách 2D và chọn hiện vật', async () => {
    const onSelect = jest.fn();
    render(
      <ThemeProvider>
        <GalleryRoomView roomName="Phòng Đông Sơn" displays={displays} onSelectExhibit={onSelect} />
      </ThemeProvider>,
    );
    await act(async () => {});

    expect(screen.getByTestId('gallery-3d-viewport')).toBeOnTheScreen();
    // Khách không cần thấy tên bố cục, tọa độ hay trạng thái tải GLB.
    expect(screen.queryByText(/Bố cục|Tọa độ|GLB|Auto:/)).toBeNull();
    expect(screen.getByTestId('gallery-selected-card')).toHaveTextContent(/Trống đồng Ngọc Lũ/);

    // Đổi chế độ chất lượng 3D bằng nút pill (Tự động -> Thấp -> Trung bình).
    fireEvent.press(screen.getByTestId('gallery-options'));
    const qualityBtn = screen.getByTestId('gallery-quality-toggle');
    expect(qualityBtn).toHaveTextContent('Chất lượng: Tự động');
    fireEvent.press(qualityBtn);
    expect(qualityBtn).toHaveTextContent(/Thấp/);
    fireEvent.press(qualityBtn);
    expect(qualityBtn).toHaveTextContent(/Trung bình/);
    expect(mockSetPixelRatio).not.toHaveBeenCalled();

    // Chuyển sang chế độ danh sách 2D dễ tiếp cận.
    fireEvent.press(screen.getByRole('button', { name: 'Chuyển sang danh sách hiện vật 2D' }));
    expect(screen.getByTestId('gallery-2d-list')).toBeOnTheScreen();

    // Chọn hiện vật thứ 2 trong danh sách 2D.
    fireEvent.press(screen.getByText('Bình gốm Chu Đậu'));
    expect(onSelect).toHaveBeenCalledWith(displays[1]);
    expect(screen.getByTestId('gallery-selected-card')).toHaveTextContent(/Bình gốm Chu Đậu/);
  });

  it('không lộ lý do bố cục khi hiện vật đặt tọa độ tự do', async () => {
    const legacyDisplays: MuseumDisplay[] = [
      {
        id: 'free-1',
        title: 'Hiện vật tự do',
        description: 'Đặt ngoài năm bục',
        position: [1.5, 0, 1.5],
        shape: 'cube',
        color: '#2563EB',
      },
    ];

    render(
      <ThemeProvider>
        <GalleryRoomView roomName="Phòng Legacy" displays={legacyDisplays} />
      </ThemeProvider>,
    );
    await act(async () => {});

    expect(screen.getByTestId('gallery-3d-viewport')).toBeOnTheScreen();
    expect(screen.queryByText(/Bố cục tự do/)).toBeNull();
  });

  it('tap vùng nhìn raycast và chọn exhibit trước mặt đúng một lần', async () => {
    const onSelectExhibit = jest.fn();
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    mesh.userData = { [GALLERY_PICK_TARGET]: { exhibitId: displays[1]!.id } };
    mockScene.add(mesh);
    render(
      <ThemeProvider>
        <GalleryRoomView
          roomName="Phòng Đông Sơn"
          displays={displays}
          onSelectExhibit={onSelectExhibit}
        />
      </ThemeProvider>,
    );
    await act(async () => {});

    tapViewport(viewport.width / 2, viewport.height / 2);
    expect(onSelectExhibit).toHaveBeenCalledTimes(1);
    expect(onSelectExhibit).toHaveBeenCalledWith(displays[1]);
    expect(screen.getByTestId('gallery-selected-card')).toHaveTextContent(/Bình gốm Chu Đậu/);
  });

  it('tier thấp vẽ khung GL nhỏ rồi phóng lên mà chạm vẫn trúng hiện vật', async () => {
    jest.mocked(PixelRatio.get).mockReturnValue(2);
    mockCanvasSize = { width: viewport.width / 2, height: viewport.height / 2 };
    const onSelectExhibit = jest.fn();
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    mesh.userData = { [GALLERY_PICK_TARGET]: { exhibitId: displays[1]!.id } };
    mockScene.add(mesh);
    render(
      <ThemeProvider>
        <GalleryRoomView roomName="Phòng Đông Sơn" displays={displays} onSelectExhibit={onSelectExhibit} />
      </ThemeProvider>,
    );
    await act(async () => {});

    expect(screen.getByTestId('gallery-render-surface', { includeHiddenElements: true })).toHaveStyle({
      width: '50%', height: '50%', transform: [{ scale: 2 }],
    });
    tapViewport(viewport.width / 2, viewport.height / 2);
    expect(onSelectExhibit).toHaveBeenCalledTimes(1);
    expect(onSelectExhibit).toHaveBeenCalledWith(displays[1]);
  });

  it('chọn đúng marker qua mapper, raycast và cùng handler 2D, không nhân đôi analytics', async () => {
    jest.mocked(Haptics.selectionAsync).mockClear();
    const onSelectExhibit = jest.fn();
    const onHotspotSelected = jest.fn();
    const onOpenAr = jest.fn();
    const loaderImpl = jest.fn(async () => {
      throw new Error('GLB unavailable');
    });
    const mapped = mapRoomDisplays(room);
    render(
      <ThemeProvider>
        <GalleryRoomView
          roomId={room.id}
          roomName="Phòng thử"
          displays={mapped}
          managerOptions={{ loaderImpl }}
          {...{ onSelectExhibit, onHotspotSelected, onOpenAr }}
        />
      </ThemeProvider>,
    );
    await act(async () => {});
    expect(markerInstances()).toHaveLength(4);
    expect(screen.queryByTestId('hotspot-story-panel')).toBeNull();

    tapMarker('bronze', 'shared');
    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Hoa văn/);
    expect(screen.getByText('1/2 điểm khám phá')).toBeOnTheScreen();
    const firstSelection = onHotspotSelected.mock.calls[0]?.[0];
    expect(firstSelection).toEqual({
      roomId,
      exhibitId: 'bronze',
      hotspotId: 'shared',
      issuedAt: expect.any(Number),
    });
    expect(resolveHotspotStory(firstSelection, mapped[0])).toMatchObject({
      hotspot: { label: 'Hoa văn' },
    });
    expect(hotspotFocusRequest()).toMatchObject({
      selection: firstSelection,
      geometry: 'unavailable',
    });
    tapMarker('bronze', 'edge');
    expect(
      markerInstances()
        .filter((marker) => marker.props.active)
        .map((marker) => marker.props.hotspot.id),
    ).toEqual(['edge']);
    tapMarker('pottery', 'shared');
    expect(onHotspotSelected).toHaveBeenLastCalledWith(
      expect.objectContaining({ exhibitId: 'pottery', hotspotId: 'shared' }),
    );
    expect(hotspotFocusRequest()).toMatchObject({
      selection: { roomId, exhibitId: 'pottery', hotspotId: 'shared' },
      geometry: { target: [-7.8, 2.2, -9.4] },
    });
    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Men xanh/);
    expect(screen.getByText('1/1 điểm khám phá')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Xem pottery trong AR' }));
    expect(onOpenAr).toHaveBeenCalledWith(mapped[1]);

    tapMarker('wood', 'wood:default');
    expect(cameraFocusRequest()).toBeNull();
    expect(screen.queryByTestId('hotspot-story-panel')).toBeNull();
    expect(screen.getByTestId('gallery-selected-card')).toHaveTextContent(/wood/);
    expect(onHotspotSelected).toHaveBeenCalledTimes(3);
    // Rung nhẹ đúng một lần cho mỗi lần chọn hotspot, không rung khi chỉ chọn hiện vật (MOB-E7-05).
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(3);
    expect(onSelectExhibit.mock.calls.map(([item]) => item.id)).toEqual([
      'bronze',
      'bronze',
      'pottery',
      'wood',
    ]);
    expect(loaderImpl).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByRole('button', { name: 'Chuyển sang danh sách hiện vật 2D' }));
    fireEvent.press(screen.getByRole('button', { name: 'Điểm tương tác bronze, Viền' }));
    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Viền/);
    expect(
      screen.getByRole('button', { name: 'Điểm tương tác bronze, Viền', selected: true }),
    ).toBeOnTheScreen();
    expect(onHotspotSelected).toHaveBeenLastCalledWith(
      expect.objectContaining({ exhibitId: 'bronze', hotspotId: 'edge' }),
    );
    fireEvent.press(screen.getByRole('button', { name: 'Quay lại phòng trưng bày 3D' }));
    expect(cameraFocusRequest()).toBeNull();
    expect(screen.getByText('2/2 điểm khám phá')).toBeOnTheScreen();
    expect(
      markerInstances()
        .filter((marker) => marker.props.active)
        .map((marker) => marker.props.hotspot.id),
    ).toEqual(['edge']);
  });

  it('duyệt đúng ID, đồng bộ marker và đóng story mà giữ hiện vật, Canvas và model', async () => {
    const onSelectExhibit = jest.fn();
    const onHotspotSelected = jest.fn();
    const onOpenAr = jest.fn();
    const loaderImpl = jest.fn(async () => readyAsset());
    render(
      <ThemeProvider>
        <GalleryRoomView
          roomId={room.id}
          roomName="Phòng thử"
          displays={mapRoomDisplays(room)}
          managerOptions={{ loaderImpl }}
          {...{ onSelectExhibit, onHotspotSelected, onOpenAr }}
        />
      </ThemeProvider>,
    );
    await act(async () => {});
    const canvas = screen.getByTestId('mock-gallery-canvas');
    const renderedModel = canvas.findByProps({ name: 'gallery-model' }).props.object;
    const activeMarkerIds = () =>
      markerInstances()
        .filter((marker) => marker.props.active)
        .map((marker) => marker.props.hotspot.id);

    jest.spyOn(Date, 'now').mockReturnValue(42);
    tapMarker('bronze', 'shared');
    const firstRequest = hotspotFocusRequest();
    expect(firstRequest).toMatchObject({
      selection: { hotspotId: 'shared' },
      geometry: { target: expect.any(Array) },
    });
    expect(activeMarkerIds()).toEqual(['shared']);
    fireEvent.press(screen.getByRole('button', { name: 'Điểm tiếp theo' }));
    const nextRequest = hotspotFocusRequest();
    expect(nextRequest?.selection.issuedAt).toBe(firstRequest?.selection.issuedAt);
    expect(nextRequest?.selection).not.toBe(firstRequest?.selection);
    expect(nextRequest).toMatchObject({
      selection: { hotspotId: 'edge' },
      geometry: { target: expect.any(Array) },
    });
    expect(nextRequest?.geometry).not.toEqual(firstRequest?.geometry);
    expect(activeMarkerIds()).toEqual(['edge']);
    expect(screen.getByText('2/2 điểm khám phá')).toBeOnTheScreen();
    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Viền/);

    fireEvent.press(screen.getByRole('button', { name: 'Điểm tiếp theo', disabled: true }));
    tapMarker('bronze', 'edge');
    fireEvent.press(screen.getByRole('button', { name: 'Điểm trước' }));
    expect(activeMarkerIds()).toEqual(['shared']);
    expect(screen.getByText('1/2 điểm khám phá')).toBeOnTheScreen();
    expect(hotspotFocusRequest()).toEqual(firstRequest);
    expect(hotspotFocusRequest()?.selection).not.toBe(firstRequest?.selection);

    fireEvent.press(screen.getByRole('button', { name: 'Thông tin hiện vật' }));
    expect(screen.queryByTestId('hotspot-story-panel')).toBeNull();
    expect(screen.getByTestId('gallery-selected-card')).toHaveTextContent(/Hiện vật bronze/);
    expect(activeMarkerIds()).toEqual([]);
    expect(screen.getByTestId('mock-gallery-canvas')).toBe(canvas);
    expect(canvas.findByProps({ name: 'gallery-model' }).props.object).toBe(renderedModel);
    expect(cameraFocusRequest()).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Di chuyển camera tới gần bronze' }));
    expect(cameraFocusRequest()).toMatchObject({ exhibit: { id: 'bronze' } });
    expect(hotspotFocusRequest()).toBeNull();
    expect(
      onHotspotSelected.mock.calls.map(([selection]) => [selection.exhibitId, selection.hotspotId]),
    ).toEqual([
      ['bronze', 'shared'],
      ['bronze', 'edge'],
      ['bronze', 'shared'],
    ]);
    expect(onSelectExhibit).toHaveBeenCalledTimes(3);
    expect(onOpenAr).not.toHaveBeenCalled();
    expect(loaderImpl).toHaveBeenCalledTimes(1);
  });

  it('giữ identity qua refetch, xóa khi chọn exhibit, mất hotspot/exhibit hoặc đổi phòng', async () => {
    const onHotspotSelected = jest.fn();
    const onSelectExhibit = jest.fn();
    const managerOptions = {
      loaderImpl: jest.fn(async () => {
        throw new Error('GLB unavailable');
      }),
    };
    const viewRoom = (payload: typeof room) => (
      <ThemeProvider>
        <GalleryRoomView
          roomId={payload.id}
          roomName="Phòng thử"
          initialMode="2d"
          displays={mapRoomDisplays(payload)}
          {...{ onSelectExhibit, onHotspotSelected, managerOptions }}
        />
      </ThemeProvider>
    );
    const view = render(viewRoom(room));
    await act(async () => {});
    const option = 'Điểm tương tác bronze, Viền';
    const selectEdge = () => fireEvent.press(screen.getByRole('button', { name: option }));
    const panel = () => screen.queryByTestId('hotspot-story-panel');
    selectEdge();
    expect(screen.getByText('2/2 điểm khám phá')).toBeOnTheScreen();
    const selection = onHotspotSelected.mock.calls[0]?.[0];
    const updatedRoom = {
      ...room,
      exhibits: room.exhibits.map((exhibit) =>
        exhibit.id === 'bronze'
          ? {
              ...exhibit,
              hotspots: [
                ...exhibit.hotspots!.map((point) =>
                  point.id === 'edge'
                    ? { ...point, label: 'Viền mới', body: 'Cập nhật', displayOrder: -1 }
                    : point,
                ),
                annotation('last', 'Kỹ thuật'),
              ],
            }
          : exhibit,
      ),
    };
    view.rerender(viewRoom(updatedRoom));
    expect(
      screen.getByRole('button', { name: 'Điểm tương tác bronze, Viền mới', selected: true }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Viền mới' })).toBeOnTheScreen();
    expect(screen.getByText('Cập nhật')).toBeOnTheScreen();
    expect(screen.getByText('1/3 điểm khám phá')).toBeOnTheScreen();
    expect(resolveHotspotStory(selection, mapRoomDisplays(updatedRoom)[0])?.hotspot.body).toBe(
      'Cập nhật',
    );
    expect(onHotspotSelected).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByRole('button', { name: 'Điểm tiếp theo' }));
    expect(screen.getByText('2/3 điểm khám phá')).toBeOnTheScreen();
    expect(onHotspotSelected).toHaveBeenLastCalledWith(
      expect.objectContaining({ hotspotId: 'shared' }),
    );
    fireEvent.press(within(screen.getByTestId('gallery-2d-list')).getByText('bronze'));
    expect(panel()).toBeNull();

    view.rerender(viewRoom(room));
    selectEdge();
    view.rerender(
      viewRoom({
        ...room,
        exhibits: room.exhibits.map((exhibit) => ({
          ...exhibit,
          hotspots: exhibit.hotspots?.filter((point) => point.id !== 'edge'),
        })),
      }),
    );
    expect(screen.queryByRole('button', { name: option })).toBeNull();
    expect(panel()).toBeNull();
    view.rerender(viewRoom(room));
    expect(screen.getByRole('button', { name: option, selected: false })).toBeOnTheScreen();

    selectEdge();
    view.rerender(
      viewRoom({ ...room, exhibits: room.exhibits.filter((exhibit) => exhibit.id !== 'bronze') }),
    );
    expect(screen.getByTestId('gallery-selected-card')).toHaveTextContent(/pottery/);
    expect(panel()).toBeNull();
    view.rerender(viewRoom(room));
    expect(screen.getByRole('button', { name: option, selected: false })).toBeOnTheScreen();

    selectEdge();
    view.rerender(viewRoom({ ...room, id: 'different-room' }));
    expect(screen.getByRole('button', { name: option, selected: false })).toBeOnTheScreen();
    expect(panel()).toBeNull();
    view.rerender(viewRoom(room));
    expect(screen.getByRole('button', { name: option, selected: false })).toBeOnTheScreen();
    await act(async () => {});
  });

  it.each(['ready', 'error'] as const)(
    'giữ story khi GLB `loading` chuyển sang `%s`',
    async (outcome) => {
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
      const onHotspotSelected = jest.fn();
      const asset = readyAsset();
      let reportProgress: LoadGlbOptions['onProgress'];
      let finishLoad: () => void;
      const loaderImpl = jest.fn(({ onProgress }: LoadGlbOptions) => {
        reportProgress = onProgress;
        return new Promise<LoadedGlbAsset>((resolve, reject) => {
          finishLoad = () => {
            if (outcome === 'ready') resolve(asset);
            else reject(new Error('GLB unavailable'));
          };
        });
      });
      const rawSlotPosition: MuseumDisplay['position'] = [0.02, 0.01, -1.98];
      const mapped = mapRoomDisplays(room).map((display) =>
        display.id === 'bronze' ? { ...display, position: rawSlotPosition } : display,
      );
      const view = render(
        <ThemeProvider>
          <GalleryRoomView
            roomId={room.id}
            roomName="Phòng thử"
            displays={mapped}
            managerOptions={{ loaderImpl }}
            onHotspotSelected={onHotspotSelected}
          />
        </ThemeProvider>,
      );
      await act(async () => {});
      const modelState = () =>
        screen.UNSAFE_getByType(GalleryRoomDisplays3D).props.modelStates.get('bronze');
      expect(modelState()).toMatchObject({ status: 'loading' });
      tapMarker('bronze', 'edge');
      const pending = hotspotFocusRequest();
      expect(pending).toMatchObject({
        selection: { roomId, exhibitId: 'bronze', hotspotId: 'edge' },
        geometry: null,
      });
      const panel = screen.getByTestId('hotspot-story-panel');
      expect(announce).toHaveBeenCalledWith('2 trên 2 điểm khám phá. Viền');

      act(() => reportProgress?.(0.6));
      expect(modelState()).toMatchObject({ status: 'loading', progress: 0.6 });
      expect(hotspotFocusRequest()).toBe(pending);
      await act(async () => finishLoad());
      expect(modelState()).toMatchObject({ status: outcome });
      const request = hotspotFocusRequest();
      expect(request?.selection).toBe(pending?.selection);
      if (outcome === 'ready') {
        const marker = markerInstances().find((instance) => instance.props.hotspot.id === 'edge');
        const [x, y, z] = marker?.props.hotspot.position as MuseumDisplay['position'];
        expect(request?.geometry).toMatchObject({
          exhibit: { position: [0, 0, -1.6] },
          target: [x, y, z - 1.6],
          bounds: { radius: asset.normalization.radius * 2.1 },
        });
      } else {
        expect(request?.geometry).toBe('unavailable');
      }
      expect(screen.getByTestId('hotspot-story-panel')).toBe(panel);
      expect(screen.getByText('2/2 điểm khám phá')).toBeOnTheScreen();
      expect(
        markerInstances().find((marker) => marker.props.hotspot.id === 'edge')?.props.active,
      ).toBe(true);
      expect(onHotspotSelected).toHaveBeenCalledTimes(1);
      expect(loaderImpl).toHaveBeenCalledTimes(1);

      view.unmount();
      act(() => reportProgress?.(1));
      expect(announce).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['reset', 'background'] as const)(
    'hủy focus chờ GLB khi %s, cho phép chọn lại',
    async (interruption) => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
      const listeners = jest.spyOn(AppState, 'addEventListener');
      mockCamera.position.set(0, NAVIGATION.eyeHeight, 6);
      const onHotspotSelected = jest.fn();
      let resolveAsset!: (asset: LoadedGlbAsset) => void;
      const loaderImpl = jest.fn(
        () =>
          new Promise<LoadedGlbAsset>((resolve) => {
            resolveAsset = resolve;
          }),
      );
      const mapped = mapRoomDisplays(room);
      render(
        <ThemeProvider>
          <GalleryRoomView
            roomId={roomId}
            roomName="Phòng thử"
            displays={mapped}
            managerOptions={{ loaderImpl }}
            onHotspotSelected={onHotspotSelected}
          />
        </ThemeProvider>,
      );
      await act(async () => {});
      tapMarker('bronze', 'edge');
      const pending = hotspotFocusRequest();
      expect(pending?.geometry).toBeNull();

      if (interruption === 'reset') {
        fireEvent.press(screen.getByRole('button', { name: 'Đặt lại góc nhìn ban đầu' }));
      } else {
        act(() => {
          for (const [event, listener] of listeners.mock.calls) {
            if (event === 'change') listener('background');
          }
        });
      }
      const interruptedPosition = mockCamera.position.clone();
      const interruptedOrientation = mockCamera.quaternion.clone();
      await act(async () => resolveAsset(readyAsset()));
      advanceCameraFrame();
      expect(hotspotFocusRequest()?.selection).toBe(pending?.selection);
      expect(mockCamera.position).toEqual(interruptedPosition);
      expect(mockCamera.quaternion.equals(interruptedOrientation)).toBe(true);
      expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Viền/);

      tapMarker('bronze', 'edge');
      expect(hotspotFocusRequest()?.selection).not.toBe(pending?.selection);
      advanceCameraFrame();
      expect(mockCamera.position).not.toEqual(interruptedPosition);
      const geometry = hotspotFocusRequest()?.geometry;
      if (!geometry || geometry === 'unavailable')
        throw new Error('Missing authored focus geometry');
      const look = new Vector3(...geometry.target).sub(mockCamera.position).normalize();
      expect(mockCamera.getWorldDirection(new Vector3()).dot(look)).toBeCloseTo(1, 6);
      expect(onHotspotSelected).toHaveBeenCalledTimes(1);
      expect(loaderImpl).toHaveBeenCalledTimes(1);
    },
  );

  it('không tự focus lại sau refetch hoặc đổi phiên bản GLB trong khi chờ', async () => {
    const onHotspotSelected = jest.fn();
    const loaders = new Map<string, (asset: LoadedGlbAsset) => void>();
    const managerOptions = {
      loaderImpl: jest.fn(
        ({ model }: LoadGlbOptions) =>
          new Promise<LoadedGlbAsset>((resolve) => {
            loaders.set(model.checksumSha256, resolve);
          }),
      ),
    };
    const mapped = mapRoomDisplays(room);
    const tree = (displays: MuseumDisplay[]) => (
      <ThemeProvider>
        <GalleryRoomView
          roomId={roomId}
          roomName="Phòng thử"
          {...{ displays, managerOptions, onHotspotSelected }}
        />
      </ThemeProvider>
    );
    const view = render(tree(mapped));
    await act(async () => {});
    tapMarker('bronze', 'edge');
    expect(hotspotFocusRequest()?.geometry).toBeNull();

    const checksumSha256 = 'b'.repeat(64);
    const revised = mapped.map((display) =>
      display.id === 'bronze'
        ? { ...display, revisionId: 'new-revision', model: { ...model, checksumSha256 } }
        : display,
    );
    view.rerender(tree(revised));
    expect(cameraFocusRequest()).toBeNull();
    const revisedAsset = { ...readyAsset(), checksumSha256 };
    await act(async () => {
      loaders.get(model.checksumSha256)!(readyAsset());
      loaders.get(checksumSha256)!(revisedAsset);
    });
    expect(cameraFocusRequest()).toBeNull();
    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Viền/);

    tapMarker('bronze', 'edge');
    expect(hotspotFocusRequest()?.geometry).toMatchObject({
      exhibit: { revisionId: 'new-revision', model: { checksumSha256 } },
    });
    view.rerender(tree([...revised]));
    await act(async () => loaders.get(checksumSha256)!({ ...readyAsset(), checksumSha256 }));
    expect(cameraFocusRequest()).toBeNull();
    expect(onHotspotSelected).toHaveBeenCalledTimes(1);
  });

  it.each(['blur', '2d', 'close', 'room', 'deleted'] as const)(
    'không phát lại focus đang chờ sau %s',
    async (interruption) => {
      const mapped = mapRoomDisplays(room);
      let resolveAsset!: (asset: LoadedGlbAsset) => void;
      const managerOptions = {
        loaderImpl: jest.fn(
          () =>
            new Promise<LoadedGlbAsset>((resolve) => {
              resolveAsset = resolve;
            }),
        ),
      };
      const tree = (sceneActive = true, id = roomId, displays = mapped) => (
        <ThemeProvider>
          <GalleryRoomView
            roomId={id}
            roomName="Phòng thử"
            {...{ displays, managerOptions, sceneActive }}
          />
        </ThemeProvider>
      );
      const view = render(tree());
      await act(async () => {});
      const canvas = screen.getByTestId('mock-gallery-canvas');
      tapMarker('bronze', 'edge');
      expect(hotspotFocusRequest()?.geometry).toBeNull();

      if (interruption === 'blur') {
        view.rerender(tree(false));
        expect(cameraFocusRequest()).toBeNull();
        view.rerender(tree());
        expect(screen.getByTestId('mock-gallery-canvas')).toBe(canvas);
      } else if (interruption === '2d') {
        fireEvent.press(screen.getByRole('button', { name: 'Chuyển sang danh sách hiện vật 2D' }));
        fireEvent.press(screen.getByRole('button', { name: 'Điểm trước' }));
        expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Hoa văn/);
        expect(screen.UNSAFE_queryByType(TouchCameraController)).toBeNull();
        fireEvent.press(screen.getByRole('button', { name: 'Quay lại phòng trưng bày 3D' }));
      } else if (interruption === 'close') {
        fireEvent.press(screen.getByRole('button', { name: 'Thông tin hiện vật' }));
        expect(screen.getByTestId('gallery-selected-card')).toHaveTextContent(/Hiện vật bronze/);
      } else if (interruption === 'room') {
        view.rerender(tree(true, 'another-room'));
        expect(screen.queryByTestId('hotspot-story-panel')).toBeNull();
      } else {
        const updated = mapped.map((display) => ({
          ...display,
          hotspots: display.hotspots?.filter((hotspot) => hotspot.id !== 'edge'),
        }));
        view.rerender(tree(true, roomId, updated));
        expect(screen.queryByTestId('hotspot-story-panel')).toBeNull();
      }

      const position = mockCamera.position.clone();
      expect(cameraFocusRequest()).toBeNull();
      await act(async () => resolveAsset(readyAsset()));
      expect(cameraFocusRequest()).toBeNull();
      expect(mockCamera.position).toEqual(position);
    },
  );

  it('giữ story và vị trí camera khi hiện vật khác chặn mọi đường nhìn', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    mockCamera.position.set(0, NAVIGATION.eyeHeight, 6);
    const [pottery, wood] = mapRoomDisplays({ ...room, exhibits: room.exhibits.slice(1) });
    const position: MuseumDisplay['position'] = [2, 0, 1.5];
    render(
      <ThemeProvider>
        <GalleryRoomView
          roomId={roomId}
          roomName="Phòng thử"
          displays={[
            { ...pottery!, position },
            { ...wood!, position },
          ]}
        />
      </ThemeProvider>,
    );
    await act(async () => {});
    const before = mockCamera.position.clone();
    tapMarker('pottery', 'shared');
    advanceCameraFrame();
    expect(hotspotFocusRequest()?.geometry).toMatchObject({ target: [2, 2.2, 1.5] });
    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Men xanh/);
    expect(mockCamera.position).toEqual(before);
  });

  it.each<{ label: string; position?: MuseumDisplay['position'] }>([
    { label: 'thiếu' },
    { label: 'không hữu hạn', position: [NaN, 2.2, 0] },
    { label: 'nằm ngoài phòng', position: [30, 2.2, 0] },
  ])('mở story từ marker dự phòng khi tọa độ $label', async ({ position }) => {
    const mapped = mapRoomDisplays(room);
    const pottery = mapped.find((display) => display.id === 'pottery')!;
    const displays = [
      {
        ...pottery,
        hotspots: pottery.hotspots?.map((hotspot) => ({ ...hotspot, position })),
      },
    ];
    render(
      <ThemeProvider>
        <GalleryRoomView roomId={roomId} roomName="Phòng thử" displays={displays} />
      </ThemeProvider>,
    );
    await act(async () => {});
    const before = mockCamera.position.clone();
    tapMarker('pottery', 'shared');
    expect(hotspotFocusRequest()?.geometry).toBe('unavailable');
    expect(mockCamera.position).toEqual(before);
    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Men xanh/);
  });

  it('từ chối hit có hotspot ID không tồn tại trong dữ liệu hiện tại', async () => {
    const onHotspotSelected = jest.fn();
    const onSelectExhibit = jest.fn();
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    mesh.userData = { [GALLERY_PICK_TARGET]: { exhibitId: 'pottery', hotspotId: 'deleted' } };
    render(
      <ThemeProvider>
        <GalleryRoomView
          roomId={room.id}
          roomName="Phòng thử"
          displays={mapRoomDisplays({ ...room, exhibits: room.exhibits.slice(1) })}
          {...{ onHotspotSelected, onSelectExhibit }}
        />
      </ThemeProvider>,
    );
    await act(async () => {});
    tapMarker('pottery', 'shared');
    expect(hotspotFocusRequest()?.selection.hotspotId).toBe('shared');
    mockScene.clear();
    mockScene.add(mesh);
    mockCamera.lookAt(mesh.position);
    tapViewport(viewport.width / 2, viewport.height / 2);
    expect(cameraFocusRequest()).toBeNull();
    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Men xanh/);
    expect(onSelectExhibit).toHaveBeenCalledTimes(1);
    expect(onHotspotSelected).toHaveBeenCalledTimes(1);
  });

  it('updates shadows and clamps model texture filtering to renderer capabilities when switching tiers', () => {
    const [display] = mapRoomDisplays(room);
    const asset = readyAsset();
    const mesh = asset.scene.children[0] as Mesh<BoxGeometry, MeshBasicMaterial>;
    const texture = new Texture();
    mesh.material.map = texture;
    const states = new Map<string, RoomModelState>([[display!.id, { status: 'ready', asset }]]);
    const layout = presentGallery([display!]);
    const scene = (tier: QualityTier) => (
      <GallerySurfaces theme={getGalleryTheme()}>
        <MuseumLighting quality={QUALITY_PROFILES[tier]} layout={layout} />
        <GalleryRoomDisplays3D layout={layout} modelStates={states} selectedExhibitId={null}
          quality={QUALITY_PROFILES[tier]} />
      </GallerySurfaces>
    );
    const view = render(scene('high'));
    expect(view.UNSAFE_root.findAllByType('directionalLight')[0]!.props).toMatchObject({
      castShadow: true, 'shadow-mapSize-width': 2048, 'shadow-mapSize-height': 2048,
    });
    expect(texture.anisotropy).toBe(4);
    view.rerender(scene('low'));
    expect(view.UNSAFE_root.findByType('directionalLight').props.castShadow).toBe(false);
    expect(texture.anisotropy).toBe(2);
  });

  it('dùng một normalization cho GLB và marker trong slot, giữ fallback khi tải, lỗi hoặc checksum cũ', () => {
    const mapped = mapRoomDisplays(room);
    const display = presentGallery(mapped).displays[0]!;
    const asset = readyAsset();
    const renderScene = (state: RoomModelState, displays = mapped) => (
      <GallerySurfaces theme={getGalleryTheme()}>
        <GalleryRoomDisplays3D
          layout={presentGallery(displays)}
          modelStates={new Map([[display.id, state]])}
          selectedExhibitId={display.id}
          activeHotspotSelection={{ roomId, exhibitId: display.id, hotspotId: 'edge', issuedAt: 1 }}
        />
      </GallerySurfaces>
    );
    const marker = () => markerInstances().find((instance) => instance.props.hotspot.id === 'edge');
    const view = render(renderScene({ status: 'loading', progress: 0.5 }));
    expect(marker()?.props.hotspot.position).toEqual(getArtifactHotspots(display)[1]!.position);
    expect(marker()?.parent?.props.name).toBe('slot-S01');
    expect(markerInstances()).toHaveLength(4);
    view.rerender(renderScene({ status: 'ready', asset }));
    expect(marker()?.props.hotspot.position).toEqual(
      getArtifactHotspots(display, asset.normalization)[1]!.position,
    );
    expect(marker()?.parent?.props.position).toEqual([0, 0, -1.6]);
    expect(marker()?.parent?.props.scale).toBeUndefined();
    expect(marker()?.props.active).toBe(true);
    expect(view.UNSAFE_root.findByType('primitive').props.object).not.toBe(asset.scene);
    view.rerender(
      renderScene({ status: 'ready', asset }, [
        { ...mapped[0]!, model: { ...model, checksumSha256: 'b'.repeat(64) } },
      ]),
    );
    expect(marker()?.props.hotspot.position).toEqual(getArtifactHotspots(display)[1]!.position);
    expect(view.UNSAFE_root.findAllByType('primitive')).toHaveLength(0);
    view.rerender(
      renderScene({ status: 'error', message: 'GLB unavailable', category: 'missing' }),
    );
    expect(marker()?.props.hotspot.position).toEqual(getArtifactHotspots(display)[1]!.position);
  });

  it('chọn marker legacy và bỏ marker của hiện vật ngoài phòng', async () => {
    const mapped = mapRoomDisplays({
      ...room,
      exhibits: room.exhibits.map((exhibit) =>
        exhibit.id === 'pottery'
          ? { ...exhibit, positionX: 2, positionY: 0.1, positionZ: 1.5 }
          : exhibit.id === 'wood'
            ? { ...exhibit, positionX: 10 }
            : exhibit,
      ),
    });
    const onHotspotSelected = jest.fn();
    const managerOptions = {
      loaderImpl: jest.fn(async () => {
        throw new Error('GLB unavailable');
      }),
    };
    render(
      <ThemeProvider>
        <GalleryRoomView
          roomId={room.id}
          roomName="Legacy"
          displays={mapped}
          {...{ managerOptions, onHotspotSelected }}
        />
      </ThemeProvider>,
    );
    await act(async () => {});
    const markers = markerInstances();
    expect(markers).toHaveLength(3);
    const marker = markers.find((instance) => instance.props.hotspot.artifactId === 'pottery');
    expect(marker?.parent?.props.position).toEqual([2, 0.1, 1.5]);
    expect(marker?.props.hotspot.position).toEqual([0, 2.2, 0]);
    tapMarker('pottery', 'shared');
    expect(onHotspotSelected).toHaveBeenCalledWith(
      expect.objectContaining({ exhibitId: 'pottery', hotspotId: 'shared' }),
    );
    expect(hotspotFocusRequest()?.geometry).toMatchObject({
      target: [2, expect.closeTo(2.3), 1.5],
    });
  });

  it('tạm dừng tour ở đúng bước khi người dùng chọn hotspot khác và không tự resume khi đóng story (MOB-E8-04)', async () => {
    const mapped = mapRoomDisplays(room);
    render(
      <ThemeProvider>
        <GalleryRoomView roomId={room.id} roomSlug="rotunda" roomName="Phòng tour" displays={mapped} />
      </ThemeProvider>,
    );
    await act(async () => {});

    fireEvent.press(screen.getByRole('button', { name: 'Bắt đầu tham quan có hướng dẫn' }));
    expect(screen.getByText(/1\/3 hiện vật/)).toBeOnTheScreen();

    fireEvent.press(screen.getByRole('button', { name: 'Hiện vật tiếp theo' }));
    expect(screen.getByText(/2\/3 hiện vật/)).toBeOnTheScreen();

    tapMarker('wood', 'wood:default');
    expect(screen.getByText('2/3 hiện vật · Đã tạm dừng')).toBeOnTheScreen();
    expect(screen.getByTestId('gallery-selected-card')).toHaveTextContent(/wood/);

    fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(screen.getByText(/2\/3 hiện vật/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Tạm dừng' })).toBeOnTheScreen();
  });

  it('hiển thị banner gợi ý 2D khi mọi GLB đều lỗi nhưng vẫn giữ 3D placeholder (MOB-E6-07)', async () => {
    const mapped = mapRoomDisplays(room);
    const managerOptions = {
      loaderImpl: jest.fn(async () => {
        throw new Error('GLB network error');
      }),
    };
    render(
      <ThemeProvider>
        <GalleryRoomView
          roomId={room.id}
          roomSlug="rotunda"
          roomName="Phòng lỗi GLB"
          displays={mapped}
          managerOptions={managerOptions}
        />
      </ThemeProvider>,
    );
    await act(async () => {});

    expect(screen.getByTestId('gallery-3d-viewport')).toBeOnTheScreen();
    // Máy 320×640: dock phải dừng dưới cảnh báo, nếu không nút "Xem 2D" bị che và không bấm được.
    const layout = (testID: string, height: number) =>
      fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 320, height } } });
    const dockMax = () => StyleSheet.flatten(screen.getByTestId('gallery-dock').props.style).maxHeight;
    layout('gallery-motion-full', 640);
    layout('gallery-top-overlay', 200);
    expect(dockMax()).toBeCloseTo(640 * 0.58);
    layout('gallery-top-overlay', 330);
    const dockBottom = StyleSheet.flatten(screen.getByTestId('gallery-dock').props.style).bottom as number;
    expect(330 + (dockMax() as number) + dockBottom).toBeLessThan(640);

    const banner = within(screen.getByTestId('gallery-glb-error-banner'));
    const alert = banner.getByRole('alert');
    expect(alert).toHaveTextContent(/Không tải được mô hình 3D/);
    expect(alert.props.accessibilityLiveRegion).toBe('polite');
    expect(within(alert).queryByRole('button')).toBeNull();

    // Hiện vật đang chọn có nút tải lại riêng, chỉ tải đúng mô hình của nó.
    fireEvent.press(screen.getByTestId(`gallery-selected-${mapped[0]!.id}`));
    const before = managerOptions.loaderImpl.mock.calls.length;
    fireEvent.press(screen.getByRole('button', { name: `Tải lại mô hình 3D của ${mapped[0]!.title}` }));
    expect(managerOptions.loaderImpl).toHaveBeenCalledTimes(before + 1);
    await act(async () => {});

    fireEvent.press(screen.getByRole('button', { name: 'Xem 2D' }));
    expect(screen.getByTestId('gallery-2d-list')).toBeOnTheScreen();
    expect(screen.getAllByText('Hiện vật bronze').length).toBeGreaterThanOrEqual(1);
  });

  it('tự động chuyển sang danh sách 2D và báo lỗi khi Canvas/GL khởi tạo thất bại (MOB-E6-07)', async () => {
    const mapped = mapRoomDisplays(room);
    const consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const mockCanvasSpy = jest
      .spyOn(require('@react-three/fiber/native'), 'Canvas')
      .mockImplementationOnce(() => {
        throw new Error('Expo GL context creation failed');
      });

    try {
      render(
        <ThemeProvider>
          <GalleryRoomView roomId={room.id} roomSlug="rotunda" roomName="Phòng lỗi GL" displays={mapped} />
        </ThemeProvider>,
      );
      await act(async () => {});

      expect(screen.getByTestId('gallery-2d-list')).toBeOnTheScreen();
      expect(within(screen.getByTestId('gallery-gl-fallback-notice')).getByRole('alert')).toHaveTextContent(
        /Thiết bị không hỗ trợ 3D, đang hiển thị danh sách/,
      );
      expect(screen.getAllByText('Hiện vật bronze').length).toBeGreaterThanOrEqual(1);
    } finally {
      mockCanvasSpy.mockRestore();
      consoleWarn.mockRestore();
      consoleError.mockRestore();
    }
  });

  it('khôi phục đúng hiện vật và hotspot story khi quay lại từ AR (MOB-E9-04)', async () => {
    const mapped = mapRoomDisplays(room);
    const { clearArReturnState, peekArReturnState } = require('@/features/ar/arReturnState');
    clearArReturnState();
    const onOpenAr = jest.fn();

    render(
      <ThemeProvider>
        <GalleryRoomView
          roomId={room.id}
          roomSlug="rotunda"
          roomName="Phòng AR"
          displays={mapped}
          initialExhibitId="bronze"
          initialHotspotId="edge"
          onOpenAr={onOpenAr}
        />
      </ThemeProvider>,
    );
    await act(async () => {});

    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Viền/);
    fireEvent.press(screen.getByRole('button', { name: 'Xem bronze trong AR' }));

    expect(onOpenAr).toHaveBeenCalledWith(mapped[0]);
    expect(peekArReturnState()).toEqual({
      roomSlug: 'rotunda',
      exhibitId: 'bronze',
      hotspotId: 'edge',
      viewMode: '3d',
    });
    clearArReturnState();
  });

  it('phát haptic cho marker 3D, Điểm tiếp theo/Điểm trước, reselect 3D sau hủy focus và im lặng khi đóng hoặc chạm trượt (MOB-E7-05)', async () => {
    const hapticsSpy = jest.mocked(Haptics.selectionAsync);
    hapticsSpy.mockClear();
    mockCamera.position.set(0, NAVIGATION.eyeHeight, 6);
    const onHotspotSelected = jest.fn();
    const loaderImpl = jest.fn(async () => readyAsset());

    render(
      <ThemeProvider>
        <GalleryRoomView
          roomId={room.id}
          roomName="Phòng Haptic 3D"
          displays={mapRoomDisplays(room)}
          managerOptions={{ loaderImpl }}
          onHotspotSelected={onHotspotSelected}
        />
      </ThemeProvider>,
    );
    await act(async () => {});
    expect(hapticsSpy).not.toHaveBeenCalled();

    // 1. Chạm authored hotspot marker 3D -> 1 lần rung.
    tapMarker('bronze', 'shared');
    expect(hapticsSpy).toHaveBeenCalledTimes(1);
    expect(onHotspotSelected).toHaveBeenCalledTimes(1);

    // 2. Bấm Điểm tiếp theo -> +1 lần rung (tổng 2); bấm tiếp khi đã disabled ở cuối -> +0 lần rung.
    fireEvent.press(screen.getByRole('button', { name: 'Điểm tiếp theo' }));
    expect(hapticsSpy).toHaveBeenCalledTimes(2);
    expect(onHotspotSelected).toHaveBeenCalledTimes(2);
    fireEvent.press(screen.getByRole('button', { name: 'Điểm tiếp theo', disabled: true }));
    expect(hapticsSpy).toHaveBeenCalledTimes(2);

    // 3. Bấm Điểm trước -> +1 lần rung (tổng 3).
    fireEvent.press(screen.getByRole('button', { name: 'Điểm trước' }));
    expect(hapticsSpy).toHaveBeenCalledTimes(3);
    expect(onHotspotSelected).toHaveBeenCalledTimes(3);

    // 4. Hủy focus thủ công (Đặt lại góc nhìn) rồi chạm lại đúng marker đang mở (sameHotspot):
    // phát +1 lần rung để xác nhận thao tác focus lại nhưng tuyệt đối không lặp analytics.
    fireEvent.press(screen.getByRole('button', { name: 'Đặt lại góc nhìn ban đầu' }));
    const resetPose = mockCamera.position.clone();
    expect(hapticsSpy).toHaveBeenCalledTimes(3);

    tapMarker('bronze', 'shared');
    expect(hapticsSpy).toHaveBeenCalledTimes(4);
    expect(onHotspotSelected).toHaveBeenCalledTimes(3);
    for (let i = 0; i < 90; i++) advanceCameraFrame();
    expect(mockCamera.position.equals(resetPose)).toBe(false);

    // 5. Đóng story panel, tap khoảng trống trượt và chạm synthetic default marker -> +0 lần rung.
    fireEvent.press(screen.getByRole('button', { name: 'Thông tin hiện vật' }));
    expect(screen.queryByTestId('hotspot-story-panel')).toBeNull();
    expect(hapticsSpy).toHaveBeenCalledTimes(4);

    mockScene.clear();
    tapViewport(12, 12);
    expect(hapticsSpy).toHaveBeenCalledTimes(4);

    tapMarker('wood', 'wood:default');
    expect(screen.getByTestId('gallery-selected-card')).toHaveTextContent(/wood/);
    expect(hapticsSpy).toHaveBeenCalledTimes(4);
  });

  it('không phát haptic khi mount initialHotspotId, Guided Tour tự qua bước, GLB tải xong muộn hoặc refetch phòng (MOB-E7-05)', async () => {
    const hapticsSpy = jest.mocked(Haptics.selectionAsync);
    hapticsSpy.mockClear();
    mockCamera.position.set(0, NAVIGATION.eyeHeight, 6);
    let finishGlb!: (asset: LoadedGlbAsset) => void;
    const managerOptions = {
      loaderImpl: jest.fn(
        () =>
          new Promise<LoadedGlbAsset>((resolve) => {
            finishGlb = resolve;
          }),
      ),
    };
    const buildTree = (payload: typeof room) => (
      <ThemeProvider>
        <GalleryRoomView
          roomId={payload.id}
          roomSlug="rotunda"
          roomName="Phòng Silent Flows"
          displays={mapRoomDisplays(payload)}
          managerOptions={managerOptions}
          initialExhibitId="bronze"
          initialHotspotId="edge"
        />
      </ThemeProvider>
    );

    const view = render(buildTree(room));
    await act(async () => {});
    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Viền/);
    expect(hapticsSpy).not.toHaveBeenCalled();

    // GLB tải xong muộn & dữ liệu phòng refetch cập nhật nội dung -> 0 lần rung.
    await act(async () => finishGlb(readyAsset()));
    const refetchedRoom = {
      ...room,
      exhibits: room.exhibits.map((exhibit) =>
        exhibit.id === 'bronze'
          ? {
              ...exhibit,
              hotspots: exhibit.hotspots?.map((hp) =>
                hp.id === 'edge' ? { ...hp, body: 'Nội dung Viền mới' } : hp,
              ),
            }
          : exhibit,
      ),
    };
    view.rerender(buildTree(refetchedRoom));
    await act(async () => {});
    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Viền mới/);
    expect(hapticsSpy).not.toHaveBeenCalled();

    // Guided Tour tự động chạy tới điểm dừng và chuyển bước hiện vật -> 0 lần rung.
    fireEvent.press(screen.getByRole('button', { name: 'Bắt đầu tham quan có hướng dẫn' }));
    for (let i = 0; i < 150; i++) advanceCameraFrame();
    fireEvent.press(screen.getByRole('button', { name: 'Hiện vật tiếp theo' }));
    for (let i = 0; i < 150; i++) advanceCameraFrame();
    expect(screen.getByText(/2\/3 hiện vật/)).toBeOnTheScreen();
    expect(hapticsSpy).not.toHaveBeenCalled();

    view.unmount();
    expect(hapticsSpy).not.toHaveBeenCalled();
  });

  it('vẫn chọn hotspot, mở story panel, bắn analytics và focus camera 100% khi expo-haptics lỗi đồng bộ hoặc reject (MOB-E7-05)', async () => {
    const hapticsSpy = jest.mocked(Haptics.selectionAsync);
    hapticsSpy.mockClear();
    hapticsSpy
      .mockImplementationOnce(() => Promise.reject(new Error('actuator unavailable')))
      .mockImplementationOnce(() => {
        throw new Error('sync bridge failure');
      });
    mockCamera.position.set(0, NAVIGATION.eyeHeight, 6);
    const initialPose = mockCamera.position.clone();
    const onHotspotSelected = jest.fn();

    render(
      <ThemeProvider>
        <GalleryRoomView
          roomId={room.id}
          roomName="Phòng Haptic Fault Tolerant"
          displays={mapRoomDisplays(room)}
          managerOptions={{ loaderImpl: jest.fn(async () => readyAsset()) }}
          onHotspotSelected={onHotspotSelected}
        />
      </ThemeProvider>,
    );
    await act(async () => {});

    tapMarker('bronze', 'shared');
    await act(async () => {});
    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Hoa văn/);
    expect(onHotspotSelected).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 150; i++) advanceCameraFrame();
    expect(mockCamera.position.equals(initialPose)).toBe(false);

    const focusedSharedPose = mockCamera.position.clone();
    fireEvent.press(screen.getByRole('button', { name: 'Điểm tiếp theo' }));
    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Viền/);
    expect(onHotspotSelected).toHaveBeenCalledTimes(2);
    expect(hapticsSpy).toHaveBeenCalledTimes(2);
    for (let i = 0; i < 150; i++) advanceCameraFrame();
    expect(mockCamera.position.equals(focusedSharedPose)).toBe(false);
  });

  it('phát haptic cho nút hotspot 2D và Điểm tiếp/trước, im lặng khi chọn thẻ hiện vật, bấm lại nút 2D đang chọn hoặc chuyển 2D ↔ 3D (MOB-E7-05)', async () => {
    const hapticsSpy = jest.mocked(Haptics.selectionAsync);
    hapticsSpy.mockClear();
    const onHotspotSelected = jest.fn();
    const onSelectExhibit = jest.fn();

    render(
      <ThemeProvider>
        <GalleryRoomView
          roomId={room.id}
          roomName="Phòng Haptic 2D"
          initialMode="2d"
          displays={mapRoomDisplays(room)}
          managerOptions={{ loaderImpl: jest.fn(async () => readyAsset()) }}
          onHotspotSelected={onHotspotSelected}
          onSelectExhibit={onSelectExhibit}
        />
      </ThemeProvider>,
    );
    await act(async () => {});

    // Chọn thẻ hiện vật trong 2D không phát rung hotspot.
    fireEvent.press(within(screen.getByTestId('gallery-2d-list')).getByText('pottery'));
    expect(onSelectExhibit).toHaveBeenCalledTimes(1);
    expect(hapticsSpy).not.toHaveBeenCalled();

    // Chọn authored hotspot mới trong 2D -> 1 lần rung.
    fireEvent.press(screen.getByRole('button', { name: 'Điểm tương tác bronze, Hoa văn' }));
    expect(hapticsSpy).toHaveBeenCalledTimes(1);
    expect(onHotspotSelected).toHaveBeenCalledTimes(1);

    // Bấm lại đúng nút hotspot 2D đang selected (no-op) -> +0 lần rung, +0 analytics.
    fireEvent.press(
      screen.getByRole('button', { name: 'Điểm tương tác bronze, Hoa văn', selected: true }),
    );
    expect(hapticsSpy).toHaveBeenCalledTimes(1);
    expect(onHotspotSelected).toHaveBeenCalledTimes(1);

    // Điều hướng Điểm tiếp theo / Điểm trước từ panel ở chế độ 2D -> +1 lần rung mỗi bước.
    fireEvent.press(screen.getByRole('button', { name: 'Điểm tiếp theo' }));
    expect(hapticsSpy).toHaveBeenCalledTimes(2);
    fireEvent.press(screen.getByRole('button', { name: 'Điểm trước' }));
    expect(hapticsSpy).toHaveBeenCalledTimes(3);

    // Đóng story và chuyển đổi 2D -> 3D -> 2D không phát rung.
    fireEvent.press(screen.getByRole('button', { name: 'Thông tin hiện vật' }));
    fireEvent.press(screen.getByRole('button', { name: 'Quay lại phòng trưng bày 3D' }));
    fireEvent.press(screen.getByRole('button', { name: 'Chuyển sang danh sách hiện vật 2D' }));
    expect(hapticsSpy).toHaveBeenCalledTimes(3);
  });

  it('tôn trọng Giảm chuyển động: 0 lần rung ở 3D/2D/Story, giữ phân biệt marker tĩnh và đặt thẳng camera trong 1 frame (MOB-E7-05)', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const hapticsSpy = jest.mocked(Haptics.selectionAsync);
    hapticsSpy.mockClear();
    mockCamera.position.set(0, NAVIGATION.eyeHeight, 6);
    const onHotspotSelected = jest.fn();

    render(
      <ThemeProvider>
        <GalleryRoomView
          roomId={room.id}
          roomName="Phòng Reduced Motion"
          displays={mapRoomDisplays(room)}
          managerOptions={{ loaderImpl: jest.fn(async () => readyAsset()) }}
          onHotspotSelected={onHotspotSelected}
        />
      </ThemeProvider>,
    );
    await act(async () => {});

    // Chạm marker 3D khi reducedMotion = true -> 0 lần rung, panel vẫn mở, marker active giữ scale/color tĩnh.
    tapMarker('bronze', 'shared');
    expect(hapticsSpy).not.toHaveBeenCalled();
    expect(onHotspotSelected).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Hoa văn/);

    const activeMarker = markerInstances().find((m) => m.props.hotspot.id === 'shared');
    const inactiveMarker = markerInstances().find((m) => m.props.hotspot.id === 'edge');
    expect(activeMarker?.findByType('mesh').props.scale).toBeGreaterThan(1);
    expect(activeMarker?.findByType('meshBasicMaterial').props.color).not.toBe(
      inactiveMarker?.findByType('meshBasicMaterial').props.color,
    );

    // Chỉ sau đúng 1 frame, camera đặt thẳng vào đích an toàn nhìn vào hotspot mà không nội suy kéo dài.
    advanceCameraFrame();
    const snappedPose = mockCamera.position.clone();
    const geometry = hotspotFocusRequest()?.geometry;
    if (!geometry || geometry === 'unavailable') throw new Error('Expected valid hotspot geometry');
    const expectedLook = new Vector3(...geometry.target).sub(mockCamera.position).normalize();
    expect(mockCamera.getWorldDirection(new Vector3()).dot(expectedLook)).toBeCloseTo(1, 5);
    advanceCameraFrame();
    expect(mockCamera.position).toEqual(snappedPose);

    // Duyệt Điểm tiếp theo, reselect 3D và chọn ở chế độ 2D đều 0 lần rung.
    fireEvent.press(screen.getByRole('button', { name: 'Điểm tiếp theo' }));
    fireEvent.press(screen.getByRole('button', { name: 'Đặt lại góc nhìn ban đầu' }));
    tapMarker('bronze', 'edge');
    fireEvent.press(screen.getByRole('button', { name: 'Chuyển sang danh sách hiện vật 2D' }));
    fireEvent.press(screen.getByRole('button', { name: 'Điểm tương tác pottery, Men xanh' }));
    expect(screen.getByTestId('hotspot-story-panel')).toHaveTextContent(/Nội dung Men xanh/);
    expect(onHotspotSelected).toHaveBeenCalledTimes(3);
    expect(hapticsSpy).not.toHaveBeenCalled();
  });

  it('đồng bộ tức thời sự kiện reduceMotionChanged lúc runtime cho cả haptic lẫn chuyển động camera mà không reload Canvas/GLB (MOB-E7-05)', async () => {
    const reduceMotionListeners: ((enabled: boolean) => void)[] = [];
    const emitReduceMotion = (enabled: boolean) => {
      for (const listener of reduceMotionListeners) listener(enabled);
    };
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
      eventName: string,
      handler: (enabled: boolean) => void,
    ) => {
      if (eventName === 'reduceMotionChanged') reduceMotionListeners.push(handler);
      return {
        remove: () => {
          const idx = reduceMotionListeners.indexOf(handler);
          if (idx >= 0) reduceMotionListeners.splice(idx, 1);
        },
      };
    }) as unknown as typeof AccessibilityInfo.addEventListener);

    const hapticsSpy = jest.mocked(Haptics.selectionAsync);
    hapticsSpy.mockClear();
    mockCamera.position.set(0, NAVIGATION.eyeHeight, 6);
    const loaderImpl = jest.fn(async () => readyAsset());
    const bronzeBase = mapRoomDisplays(room)[0]!;
    const runtimeDisplays: MuseumDisplay[] = [
      {
        ...bronzeBase,
        hotspots: [
          { id: 'front', label: 'Mặt trước', body: 'Chi tiết mặt trước', position: [1, 2, 0.2] },
          { id: 'back', label: 'Mặt sau', body: 'Chi tiết mặt sau', position: [1, 2, -2.2] },
        ],
      },
    ];

    render(
      <ThemeProvider>
        <GalleryRoomView
          roomId={room.id}
          roomName="Phòng Runtime Toggle"
          displays={runtimeDisplays}
          managerOptions={{ loaderImpl }}
        />
      </ThemeProvider>,
    );
    await act(async () => {});
    const canvas = screen.getByTestId('mock-gallery-canvas');

    // 1. Reduce Motion = OFF: chạm hotspot mặt trước -> rung 1 lần, frame đầu mới đi một phần quãng đường (bay mượt).
    tapMarker('bronze', 'front');
    expect(hapticsSpy).toHaveBeenCalledTimes(1);
    advanceCameraFrame();
    const afterFirstSmoothFrame = mockCamera.position.clone();
    for (let i = 0; i < 180; i++) advanceCameraFrame();
    expect(mockCamera.position.distanceTo(afterFirstSmoothFrame)).toBeGreaterThan(0.2);

    // 2. Bật Reduce Motion = ON ở runtime: bấm Điểm tiếp theo (mặt sau) -> 0 lần rung mới, 1 frame nhảy thẳng tới đích.
    act(() => emitReduceMotion(true));
    fireEvent.press(screen.getByRole('button', { name: 'Điểm tiếp theo' }));
    expect(hapticsSpy).toHaveBeenCalledTimes(1);
    advanceCameraFrame();
    const snappedBackPose = mockCamera.position.clone();
    expect(snappedBackPose.z).toBeLessThan(-2);
    const backGeometry = hotspotFocusRequest()?.geometry;
    if (!backGeometry || backGeometry === 'unavailable') throw new Error('Expected back geometry');
    const backLook = new Vector3(...backGeometry.target).sub(mockCamera.position).normalize();
    expect(mockCamera.getWorldDirection(new Vector3()).dot(backLook)).toBeCloseTo(1, 5);
    advanceCameraFrame();
    expect(mockCamera.position).toEqual(snappedBackPose);

    // 3. Tắt lại Reduce Motion = OFF ở runtime: bấm Điểm trước (mặt trước) -> rung hoạt động lại ngay (+1 = 2) và camera bay mượt quanh bục.
    act(() => emitReduceMotion(false));
    fireEvent.press(screen.getByRole('button', { name: 'Điểm trước' }));
    expect(hapticsSpy).toHaveBeenCalledTimes(2);
    advanceCameraFrame();
    const firstResumeSmoothFrame = mockCamera.position.clone();
    expect(firstResumeSmoothFrame.z).toBeLessThan(0);
    for (let i = 0; i < 180; i++) advanceCameraFrame();
    expect(mockCamera.position.z).toBeGreaterThan(0);
    expect(mockCamera.position.distanceTo(firstResumeSmoothFrame)).toBeGreaterThan(0.5);

    expect(screen.getByTestId('mock-gallery-canvas')).toBe(canvas);
    expect(loaderImpl).toHaveBeenCalledTimes(1);
  });

  it('chạy Guided Tour qua các bước theo đúng displayOrder tác giả cấu hình, tự động chuyển bước sau 15s dwell và xử lý an toàn bước blocked (MOB-E8-02)', async () => {
    jest.useFakeTimers();
    try {
      mockCamera.position.set(0, NAVIGATION.eyeHeight, 6);
      // Mảng truyền vào cố ý chưa sắp theo displayOrder để chứng minh GalleryRoomView không ghi đè displayOrder bằng index.
      const unsortedAuthoredDisplays: MuseumDisplay[] = [
        {
          id: 'ex-outside',
          roomId,
          displayOrder: 20,
          title: 'Phù điêu ngoài biên',
          description: 'Hiện vật ngoài vỏ phòng',
          position: [12, 0, 0],
          shape: 'cube',
          color: '#64748B',
          isOutsideRoom: true,
        },
        {
          id: 'ex-second',
          roomId,
          displayOrder: 10,
          title: 'Bình gốm Chu Đậu',
          description: 'Hiện vật thứ hai',
          position: [...GALLERY_SLOTS[1]!.position],
          shape: 'cylinder',
          color: '#0F766E',
        },
        {
          id: 'ex-first',
          roomId,
          displayOrder: 2,
          title: 'Trống đồng Ngọc Lũ',
          description: 'Hiện vật đầu tiên theo CMS',
          position: [...GALLERY_SLOTS[0]!.position],
          shape: 'torus',
          color: '#B45309',
        },
      ];

      render(
        <ThemeProvider>
          <GalleryRoomView
            roomId={roomId}
            roomSlug="cms-tour-room"
            roomName="Phòng Tour CMS"
            displays={unsortedAuthoredDisplays}
          />
        </ThemeProvider>,
      );
      await act(async () => {});

      expect(screen.getByTestId('mock-gallery-canvas').props.frameloop).toBe('demand');
      function advanceUntilIdle() {
        expect(mockInvalidate).toHaveBeenCalled();
        for (let i = 0; i < 180 && mockInvalidate.mock.calls.length; i++) {
          mockInvalidate.mockClear();
          advanceCameraFrame();
        }
        expect(mockInvalidate).not.toHaveBeenCalled();
      }
      mockInvalidate.mockClear();
      // Bắt đầu tour -> bước 1 phải là 'ex-first' (displayOrder = 2), không phải 'ex-outside' ở index 0!
      fireEvent.press(screen.getByRole('button', { name: 'Bắt đầu tham quan có hướng dẫn' }));
      advanceUntilIdle();

      expect(screen.getByText('1/3 hiện vật · Đang xem')).toBeOnTheScreen();
      expect(screen.getByTestId('gallery-selected-card')).toHaveTextContent(/Trống đồng Ngọc Lũ/);

      // Sau 15 giây ngắm ở bước 1 -> tự động tiến sang bước 2 ('ex-second', displayOrder = 10).
      act(() => {
        jest.advanceTimersByTime(15_000);
      });
      expect(screen.getByText('2/3 hiện vật · Đang di chuyển')).toBeOnTheScreen();
      advanceUntilIdle();

      expect(screen.getByText('2/3 hiện vật · Đang xem')).toBeOnTheScreen();
      expect(screen.getByTestId('gallery-selected-card')).toHaveTextContent(/Bình gốm Chu Đậu/);

      // Sau 15 giây ngắm ở bước 2 -> tiến sang bước 3 ('ex-outside', displayOrder = 20) -> camera báo blocked an toàn.
      act(() => {
        jest.advanceTimersByTime(15_000);
      });
      expect(
        screen.getByText(
          '3/3 hiện vật · Không tìm được góc nhìn an toàn. Đọc chi tiết hoặc chọn Tiếp theo.',
        ),
      ).toBeOnTheScreen();
      expect(screen.getByTestId('gallery-selected-card')).toHaveTextContent(/Phù điêu ngoài biên/);

      // Bước blocked không tự nhảy qua timer nhưng bấm Hiện vật tiếp theo hoàn tất hành trình sạch sẽ.
      act(() => {
        jest.advanceTimersByTime(30_000);
      });
      expect(screen.getByText(/Không tìm được góc nhìn an toàn/)).toBeOnTheScreen();

      fireEvent.press(screen.getByRole('button', { name: 'Hiện vật tiếp theo' }));
      expect(screen.getByText('3/3 hiện vật · Hoàn thành')).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  });
});

it('leaves the gallery unselected for an invalid linked target', async () => {
  const displays = mapRoomDisplays({ ...room, exhibits: room.exhibits.map((item) => ({ ...item, model: null })) });
  render(
    <ThemeProvider>
      <GalleryRoomView roomName="Phòng thử" displays={displays} initialMode="2d" initialExhibitId={null} />
    </ThemeProvider>,
  );
  await act(async () => {});
  expect(screen.queryByTestId('gallery-selected-card')).toBeNull();
});

it('renders floating glass top bar and bottom dock with back, exhibit count, and detail action', async () => {
  const displays = mapRoomDisplays({ ...room, exhibits: room.exhibits.map((item) => ({ ...item, model: null })) });
  const onBack = jest.fn();
  const onOpenDetail = jest.fn();
  render(
    <ThemeProvider>
      <GalleryRoomView
        roomId={room.id}
        roomSlug="rotunda"
        roomName="Phòng Kính"
        displays={displays}
        onBack={onBack}
        onOpenDetail={onOpenDetail}
      />
    </ThemeProvider>,
  );
  await act(async () => {});

  expect(screen.getByTestId('gallery-top-bar')).toBeOnTheScreen();
  expect(screen.getByTestId('gallery-count-badge')).toHaveTextContent('3 hiện vật');
  expect(screen.getByTestId('gallery-dock')).toBeOnTheScreen();

  fireEvent.press(screen.getByTestId('gallery-back'));
  expect(onBack).toHaveBeenCalledTimes(1);

  // Mặc định thu gọn để chừa chỗ cho khung cảnh; mở ra mới có mô tả và nút.
  expect(screen.queryByTestId('gallery-open-detail')).toBeNull();
  fireEvent.press(screen.getByTestId(`gallery-selected-${displays[0]!.id}`));
  fireEvent.press(screen.getByTestId('gallery-open-detail'));
  expect(onOpenDetail).toHaveBeenCalledWith(displays[0]);
});

describe('Chế độ VR trong phòng 3D', () => {
  const gallery = (props: { sceneActive?: boolean } = {}) => (
    <ThemeProvider>
      <GalleryRoomView roomId={roomId} roomName="Phòng Đông Sơn" displays={mapRoomDisplays(room)} {...props} />
    </ThemeProvider>
  );
  const renderGallery = () => render(gallery());

  it('vào VR thì thay điều khiển cảm ứng, giữ nguyên Canvas; thoát thì trả lại giao diện phòng', () => {
    renderGallery();
    const canvas = screen.getByTestId('mock-gallery-canvas');
    fireEvent.press(screen.getByTestId('gallery-options'));
    fireEvent.press(screen.getByTestId('gallery-enter-vr'));
    expect(screen.getByTestId('vr-overlay')).toBeTruthy();
    expect(screen.queryByTestId('gallery-dock')).toBeNull();
    expect(screen.queryByTestId('touch-look-surface')).toBeNull();
    expect(screen.UNSAFE_queryByType(TouchCameraController)).toBeNull();
    expect(screen.getByTestId('mock-gallery-canvas')).toBe(canvas);

    fireEvent.press(screen.getByTestId('vr-exit'));
    expect(screen.queryByTestId('vr-overlay')).toBeNull();
    expect(screen.getByTestId('gallery-dock')).toBeTruthy();
    expect(screen.UNSAFE_getByType(TouchCameraController)).toBeTruthy();
  });

  it('chọn hiện vật trong VR hiện nội dung cho hai mắt và không bay camera sau khi thoát', () => {
    renderGallery();
    fireEvent.press(screen.getByTestId('gallery-options'));
    fireEvent.press(screen.getByTestId('gallery-enter-vr'));
    act(() => screen.UNSAFE_getByType(VrRig).props.onSelect('bronze', 'edge'));
    expect(within(screen.getByTestId('vr-card-top')).getByText('Nội dung Viền')).toBeTruthy();
    fireEvent.press(screen.getByTestId('vr-exit'));
    expect(cameraFocusRequest()).toBeNull();
  });

  it('chuyển ứng dụng xuống nền thì kết thúc phiên VR', () => {
    const { rerender } = renderGallery();
    fireEvent.press(screen.getByTestId('gallery-options'));
    fireEvent.press(screen.getByTestId('gallery-enter-vr'));
    rerender(gallery({ sceneActive: false }));
    rerender(gallery({ sceneActive: true }));
    expect(screen.queryByTestId('vr-overlay')).toBeNull();
  });
});
