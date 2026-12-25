import {
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { VR_LENS, type VrOptics } from './vrOptics';

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// Mỗi điểm trên màn hình -> góc nhìn qua thấu kính -> điểm tương ứng trong ảnh của mắt đó.
const fragmentShader = `
precision highp float;
uniform sampler2D eyes;
uniform vec2 screen;
uniform vec3 reach;
uniform vec3 lens;
uniform float halfSeparation;
uniform float fade;
varying vec2 vUv;
void main() {
  float top = step(0.5, vUv.y);
  vec2 p = (vUv - 0.5) * screen;
  p.y -= (top * 2.0 - 1.0) * halfSeparation;
  p /= lens.x;
  float r2 = dot(p, p);
  p *= 1.0 + r2 * (lens.y + r2 * lens.z);
  float below = mix(reach.z, reach.y, top);
  vec2 uv = vec2((p.x + reach.x) / (2.0 * reach.x), (p.y + below) / (reach.y + reach.z));
  // Làm mờ dần ở mép để mắt không thấy đường cắt cứng của khung hình.
  vec2 edge = smoothstep(vec2(0.0), vec2(0.03), uv) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - uv);
  vec2 inside = clamp(uv, 0.001, 0.999);
  vec3 color = texture2D(eyes, vec2(inside.x, (inside.y + top) * 0.5)).rgb;
  gl_FragColor = vec4(color * edge.x * edge.y * fade, 1.0);
}`;

/** `render` hiện khung lên màn hình; `renderOffscreen` thì không (xem `GalleryRenderer`). */
export type VrRenderer = WebGLRenderer & { renderOffscreen: WebGLRenderer['render'] };

/** Vẽ cảnh cho hai mắt vào một ảnh, rồi bẻ cong ảnh để bù độ méo của thấu kính. */
export class VrStereoRenderer {
  private readonly target: WebGLRenderTarget;
  private readonly eye = new PerspectiveCamera();
  private readonly size = new Vector2();
  private readonly offset = new Vector3();
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geometry = new PlaneGeometry(2, 2);
  private readonly material: ShaderMaterial;
  private optics: VrOptics;

  constructor(private readonly gl: VrRenderer, optics: VrOptics) {
    this.target = new WebGLRenderTarget(1, 1, { stencilBuffer: false });
    // Three chỉ áp tone mapping và sRGB khi vẽ thẳng ra màn hình hoặc ra khung XR. Đánh dấu khung này là
    // khung XR để màu trong VR giống hệt phòng thường mà không cần khung số thực.
    (this.target as WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    this.target.texture.colorSpace = SRGBColorSpace;
    this.target.texture.internalFormat = 'RGBA8';
    this.material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        eyes: { value: this.target.texture },
        screen: { value: new Vector2() },
        reach: { value: new Vector3() },
        lens: { value: new Vector3(VR_LENS.screenToLens, VR_LENS.k1, VR_LENS.k2) },
        halfSeparation: { value: VR_LENS.separation / 2 },
        fade: { value: 1 },
      },
    });
    const quad = new Mesh(this.geometry, this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.optics = optics;
    this.setOptics(optics);
  }

  setOptics(optics: VrOptics): void {
    this.optics = optics;
    const { screen, reach } = this.material.uniforms;
    screen!.value.set(optics.short, optics.long);
    reach!.value.set(optics.side, optics.inner, optics.outer);
  }

  render(scene: Scene, head: PerspectiveCamera, fade = 1): void {
    const { gl, target, eye, size } = this;
    gl.getDrawingBufferSize(size);
    const width = Math.max(1, Math.floor(size.x));
    const half = Math.max(1, Math.floor(size.y / 2));
    if (target.width !== width || target.height !== half * 2) target.setSize(width, half * 2);

    head.updateMatrixWorld();
    const shadowUpdate = gl.shadowMap.autoUpdate;
    const matrixUpdate = scene.matrixWorldAutoUpdate;
    try {
      target.scissorTest = true;
      for (const side of [1, -1] as const) {
        target.viewport.set(0, side > 0 ? half : 0, width, half);
        target.scissor.copy(target.viewport);
        this.aim(eye, head, side);
        gl.setRenderTarget(target);
        gl.renderOffscreen(scene, eye);
        // Bóng đổ và ma trận giống nhau cho cả hai mắt.
        gl.shadowMap.autoUpdate = false;
        scene.matrixWorldAutoUpdate = false;
      }
    } finally {
      gl.shadowMap.autoUpdate = shadowUpdate;
      scene.matrixWorldAutoUpdate = matrixUpdate;
      gl.setRenderTarget(null);
    }
    this.material.uniforms.fade!.value = fade;
    gl.render(this.scene, this.camera);
  }

  dispose(): void {
    this.target.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }

  /** `side` 1 là mắt ứng với nửa trên màn hình, tức nằm phía +y của máy dù cầm ngang bên nào. */
  private aim(eye: PerspectiveCamera, head: PerspectiveCamera, side: 1 | -1): void {
    const { side: wide, inner, outer } = this.optics;
    const { near, far } = head;
    eye.near = near;
    eye.far = far;
    eye.quaternion.copy(head.quaternion);
    this.offset.set(0, (side * VR_LENS.separation) / 2, 0).applyQuaternion(head.quaternion);
    eye.position.copy(head.position).add(this.offset);
    eye.projectionMatrix.makePerspective(
      -wide * near,
      wide * near,
      (side > 0 ? outer : inner) * near,
      -(side > 0 ? inner : outer) * near,
      near,
      far,
    );
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    eye.updateMatrixWorld();
  }
}
