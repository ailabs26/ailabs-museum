import { act, render } from '@testing-library/react-native';
import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene } from 'three';
import { GALLERY_PICK_TARGET } from '../scene3d/galleryPicking';
import { getVrOptics, screenFromDp } from './vrOptics';
import { VrRig } from './VrRig';
import { VrSession } from './VrSession';

const mockCamera = new PerspectiveCamera(60, 0.5, 0.1, 56);
const mockScene = new Scene();
const mockInvalidate = jest.fn();
const mockGl = {};
let mockFrame: ((state: unknown, delta: number) => void) | null = null;
let mockPriority: number | undefined;
jest.mock('@react-three/fiber/native', () => ({
  useThree: () => ({ camera: mockCamera, scene: mockScene, gl: mockGl, size: { width: 390, height: 800 }, invalidate: mockInvalidate }),
  useFrame: (callback: typeof mockFrame, priority?: number) => { mockFrame = callback; mockPriority = priority; },
}));
const mockRender = jest.fn();
const mockDispose = jest.fn();
jest.mock('./VrStereoRenderer', () => ({
  VrStereoRenderer: jest.fn(() => ({ render: mockRender, dispose: mockDispose })),
}));

const optics = getVrOptics(screenFromDp(411, 891));
const run = (seconds: number) => act(() => { for (let t = 0; t < seconds; t += 1 / 60) mockFrame!(undefined, 1 / 60); });

function setup() {
  const session = new VrSession();
  const props = { onSelect: jest.fn(), onMove: jest.fn(), onHoldSide: jest.fn() };
  const view = render(<VrRig session={session} optics={optics} colliders={[]} {...props} />);
  return { session, view, ...props };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockScene.clear();
  mockCamera.position.set(0, 3, 10);
  mockCamera.quaternion.identity();
  const floor = new Mesh(new PlaneGeometry(35, 36), new MeshBasicMaterial());
  floor.rotation.x = -Math.PI / 2;
  mockScene.add(floor);
});

function addExhibit() {
  const box = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
  box.position.set(0, 1.7, 6);
  box.userData = { [GALLERY_PICK_TARGET]: { exhibitId: 'trong-dong', hotspotId: 'hoa-van' } };
  mockScene.add(box);
}

describe('VrRig', () => {
  it('đặt mắt ở tầm người đứng và tự vẽ khung hình thay Fiber', () => {
    setup();
    run(0.1);
    expect(mockCamera.position.y).toBeCloseTo(1.7);
    expect(mockPriority).toBeGreaterThan(0);
    expect(mockRender).toHaveBeenCalled();
    expect(mockInvalidate).toHaveBeenCalled();
  });

  it('nhìn hiện vật 1,5 giây thì chọn một lần', () => {
    addExhibit();
    const { onSelect } = setup();
    run(1.2);
    expect(onSelect).not.toHaveBeenCalled();
    run(3);
    expect(onSelect.mock.calls).toEqual([['trong-dong', 'hoa-van']]);
  });

  it('chạm màn hình thì chọn ngay', () => {
    addExhibit();
    const { onSelect, session } = setup();
    run(0.1);
    session.tap();
    run(0.05);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('nhìn xuống sàn thì tối màn hình rồi mới đổi chỗ', () => {
    const { onMove, session } = setup();
    session.pose.drag(0, Math.atan2(1.7, 4));
    run(1.9);
    expect(mockCamera.position.z).toBeCloseTo(10);
    run(0.6);
    expect(mockCamera.position.z).toBeCloseTo(6, 1);
    expect(mockCamera.position.y).toBeCloseTo(1.7);
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(mockRender.mock.calls.some(([, , fade]) => fade === 0)).toBe(true);
  });

  it('báo khi máy nằm ngang chiều ngược lại', () => {
    const { onHoldSide, session } = setup();
    session.pose.applySensor({ alpha: 0, beta: 0, gamma: Math.PI / 2 });
    run(0.1);
    expect(onHoldSide.mock.calls).toEqual([[-1]]);
  });

  it('thoát VR thì camera đứng thẳng lại, giữ hướng nhìn và dọn GPU', () => {
    const { session, view } = setup();
    session.pose.drag(0.7, 0.2);
    run(0.5);
    view.unmount();
    expect(mockCamera.rotation.x).toBeCloseTo(0);
    expect(mockCamera.rotation.y).toBeCloseTo(0.7, 2);
    expect(mockCamera.rotation.z).toBeCloseTo(0);
    expect(mockDispose).toHaveBeenCalledTimes(1);
  });
});
