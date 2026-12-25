import type { ReactNode } from 'react';
import { act, advance, createRoot, extend, type RootState } from '@react-three/fiber';
import * as THREE from 'three';
import { vi } from 'vitest';
import { installDom } from '@/hooks/renderHook.testHelper';

/**
 * Chạy component 3D bằng React Three Fiber thật, chỉ thay WebGL bằng renderer giả: cây three.js, camera, `useFrame`
 * và effect đều thật; test tự đẩy từng khung hình bằng `frames()`.
 */
// Node nạp R3F bản CommonJS cùng một bản three riêng; dùng chung bản của ứng dụng để `instanceof` như trên trình duyệt.
extend(THREE as unknown as Parameters<typeof extend>[0]);

const roots = new Set<ReturnType<typeof createRoot>>();

/** Canvas giả: nhận sự kiện, focus và pointer capture như thẻ thật, không vẽ. */
export function makeCanvas(document: object) {
  const attributes = new Map<string, string>();
  const canvas = Object.assign(new EventTarget(), {
    ownerDocument: document, style: {} as Record<string, string>, tabIndex: -1, isConnected: true, clientWidth: 1280, clientHeight: 800,
    setAttribute: (name: string, value: string) => { attributes.set(name, value); },
    getAttribute: (name: string) => attributes.get(name) ?? null,
    closest: () => null, focus: () => { (document as { activeElement: unknown }).activeElement = canvas; },
    getRootNode: () => document, setPointerCapture: () => {}, hasPointerCapture: () => false, releasePointerCapture: () => {},
    getContext: () => null, toDataURL: () => 'data:image/png;base64,ANH',
  });
  return canvas;
}

/** DOM tối thiểu cho cảnh 3D. `reduced`: khách bật giảm chuyển động trong hệ điều hành. */
export function installSceneDom({ reduced = false } = {}) {
  const dom = installDom();
  Object.assign(dom.window, {
    isSecureContext: true,
    matchMedia: () => Object.assign(new EventTarget(), { matches: reduced }),
  });
  Object.assign(dom.document, { defaultView: dom.window, createElement: () => makeCanvas(dom.document), createElementNS: () => new EventTarget() });
  return dom;
}

export function mountScene(content: ReactNode, { position = [0, 1.7, 14.4] as [number, number, number], width = 1280, height = 800, gl: overrides = {} as object } = {}) {
  const canvas = makeCanvas(globalThis.document);
  const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 100);
  camera.position.set(...position);
  const gl = {
    // Như renderer thật: vẽ xong thì vị trí thế giới của mọi vật thể đã được cập nhật.
    domElement: canvas, render: vi.fn((drawn: THREE.Object3D) => { drawn.updateMatrixWorld(); }), setPixelRatio: vi.fn(), setSize: vi.fn(), getPixelRatio: () => 1,
    getContext: () => ({ isContextLost: () => false }), info: { render: { frame: 0 } },
    capabilities: { getMaxAnisotropy: () => 1 },
    xr: { isPresenting: false, addEventListener: vi.fn(), removeEventListener: vi.fn() },
    ...overrides,
  };
  const root = createRoot(canvas as unknown as HTMLCanvasElement);
  roots.add(root);
  root.configure({ gl: gl as never, frameloop: 'never', size: { width, height, top: 0, left: 0 }, dpr: 1 });
  let store!: { getState: () => RootState };
  const rerender = (next: ReactNode) => { act(() => { store = root.render(next); }); };
  rerender(null);
  store.getState().set({ camera: camera as unknown as RootState['camera'] });
  rerender(content);
  let time = 0;
  const step = (delta: number, xrFrame?: object) => {
    time += delta;
    act(() => { advance(time, true, store.getState(), xrFrame as XRFrame | undefined); });
  };
  return {
    canvas, gl, rerender,
    camera,
    state: () => store.getState(),
    /** Vẽ `count` khung hình, mỗi khung cách nhau `delta` giây; `each` chạy sau từng khung. */
    frames: (count: number, delta = 1 / 60, each?: () => void) => {
      for (let index = 0; index < count; index += 1) {
        step(delta);
        each?.();
      }
    },
    /** Vẽ một khung hình trong kính VR, kèm tư thế đầu và tay cầm. */
    xrFrame: (xrFrame: object, delta = 1 / 60) => step(delta, xrFrame),
    /** Mọi vật thể trong cảnh có `userData` khớp điều kiện. */
    objects: (match: (object: THREE.Object3D) => boolean) => {
      const found: THREE.Object3D[] = [];
      store.getState().scene.traverse((object) => { if (match(object)) found.push(object); });
      return found;
    },
    unmount: () => { roots.delete(root); act(() => { root.unmount(); }); },
  };
}

/** Trình xử lý chuột mà R3F gắn vào vật thể (đúng hàm nó gọi khi tia chọn trúng). */
export function pointerHandler(object: THREE.Object3D, name: 'onClick' | 'onPointerOver' | 'onPointerOut') {
  const handler = (object as unknown as { __r3f: { handlers: Record<string, ((event: object) => void) | undefined> } }).__r3f.handlers[name];
  if (!handler) throw new Error(`Vật thể không nhận ${name}`);
  return (event: object = {}) => {
    const stopPropagation = vi.fn();
    act(() => { handler({ delta: 0, stopPropagation, ...event }); });
    return { stopPropagation };
  };
}

export function cleanupScenes() {
  for (const root of roots) act(() => { root.unmount(); });
  roots.clear();
}
