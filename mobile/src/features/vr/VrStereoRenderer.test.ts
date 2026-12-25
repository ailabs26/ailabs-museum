import { Matrix4, PerspectiveCamera, Scene, Vector2, Vector3, Vector4, type Camera, type WebGLRenderTarget } from 'three';
import { getVrOptics, screenFromDp, VR_LENS } from './vrOptics';
import { VrStereoRenderer, type VrRenderer } from './VrStereoRenderer';

function setup() {
  let target: WebGLRenderTarget | null = null;
  const passes: { projection: Matrix4; position: Vector3; viewport: Vector4; shadows: boolean }[] = [];
  const present = jest.fn(() => { expect(target).toBeNull(); });
  const gl = {
    shadowMap: { autoUpdate: true },
    getDrawingBufferSize: (out: Vector2) => out.set(1080, 2341),
    setRenderTarget: (next: WebGLRenderTarget | null) => { target = next; },
    renderOffscreen: jest.fn((_scene: Scene, camera: Camera) => {
      passes.push({
        projection: camera.projectionMatrix.clone(),
        position: camera.getWorldPosition(new Vector3()),
        viewport: target!.viewport.clone(),
        shadows: gl.shadowMap.autoUpdate,
      });
    }),
    render: present,
  };
  const optics = getVrOptics(screenFromDp(411, 891));
  const stereo = new VrStereoRenderer(gl as unknown as VrRenderer, optics);
  const head = new PerspectiveCamera(60, 1, 0.1, 56);
  head.position.set(1, 1.7, 5);
  // Máy nằm ngang: trục x của máy hướng lên trời, trục y chỉ sang trái.
  head.quaternion.setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
  return { gl, stereo, head, passes, present, optics };
}

describe('VrStereoRenderer', () => {
  it('vẽ hai mắt cách nhau đúng khoảng cách thấu kính, mắt trái ở nửa trên', () => {
    const { stereo, head, passes, present } = setup();
    stereo.render(new Scene(), head);
    expect(passes).toHaveLength(2);
    const [left, right] = passes;
    expect(left!.position.x).toBeCloseTo(1 - VR_LENS.separation / 2, 6);
    expect(right!.position.x).toBeCloseTo(1 + VR_LENS.separation / 2, 6);
    expect(left!.position.y).toBeCloseTo(1.7, 6);
    expect(left!.viewport.toArray()).toEqual([0, 1170, 1080, 1170]);
    expect(right!.viewport.toArray()).toEqual([0, 0, 1080, 1170]);
    expect(present).toHaveBeenCalledTimes(1);
  });

  it('vật ở rất xa nằm đúng tâm thấu kính của cả hai mắt', () => {
    const { stereo, head, passes, optics } = setup();
    stereo.render(new Scene(), head);
    const ahead = passes.map(({ projection }) => new Vector3(0, 0, -50).applyMatrix4(projection).y);
    expect(ahead[0]).toBeCloseTo((optics.inner - optics.outer) / (optics.inner + optics.outer), 5);
    expect(ahead[0]).toBeCloseTo(-ahead[1]!, 6);
  });

  it('chỉ tính bóng đổ một lần và trả lại trạng thái của renderer', () => {
    const { gl, stereo, head, passes } = setup();
    const scene = new Scene();
    stereo.render(scene, head);
    expect(passes.map(({ shadows }) => shadows)).toEqual([true, false]);
    expect(gl.shadowMap.autoUpdate).toBe(true);
    expect(scene.matrixWorldAutoUpdate).toBe(true);
  });

  it('khôi phục renderer khi một lượt vẽ lỗi', () => {
    const { gl, stereo, head, present } = setup();
    gl.renderOffscreen.mockImplementationOnce(() => { throw new Error('mất context'); });
    expect(() => stereo.render(new Scene(), head)).toThrow('mất context');
    expect(gl.shadowMap.autoUpdate).toBe(true);
    expect(present).not.toHaveBeenCalled();
  });
});
