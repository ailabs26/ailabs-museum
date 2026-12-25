import { expect, type Page } from '@playwright/test';
import type { Camera, Object3D, WebGLRenderer, Mesh, Sprite } from 'three';

interface ObservedRenderer {
  renderer: WeakRef<WebGLRenderer>;
  scene?: WeakRef<Object3D>;
  camera?: WeakRef<Camera>;
  frames: number;
  times: number[];
}
declare global {
  interface Window { museumProbe: ObservedRenderer[]; museumPendingFrames: Set<number> }
}

/** Test-only Three devtools observer. Weak references do not retain old scenes. */
export async function installRendererProbe(page: Page) {
  await page.addInitScript(() => {
    window.museumProbe = [];
    // SwiftShader can delay an already-scheduled R3F frame by more than a second;
    // track pending animation frames so "idle" never means "a frame is still queued".
    const pending = window.museumPendingFrames = new Set<number>();
    const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      const id: number = raf((time) => { pending.delete(id); callback(time); });
      pending.add(id); return id;
    };
    window.cancelAnimationFrame = (id) => { pending.delete(id); caf(id); };
    const devtools = new EventTarget();
    Reflect.set(window, '__THREE_DEVTOOLS__', devtools);
    devtools.addEventListener('observe', (event) => {
      const renderer = (event as CustomEvent).detail as WebGLRenderer;
      if (!renderer.isWebGLRenderer) return;
      const record: ObservedRenderer = { renderer: new WeakRef(renderer), frames: 0, times: [] };
      window.museumProbe.push(record);
      const render = renderer.render;
      renderer.render = function (scene, camera) {
        render.call(this, scene, camera);
        record.scene = new WeakRef(scene);
        record.camera = new WeakRef(camera);
        record.frames++;
        record.times.push(performance.now());
        if (record.times.length > 300) record.times.shift();
      };
    });
  });
}

export async function readRendererProbe(page: Page) {
  return page.evaluate(() => window.museumProbe.map((record) => {
    const renderer = record.renderer.deref();
    const scene = record.scene?.deref();
    const materials = new Set<number>();
    const labels: Record<string, number> = {};
    let objects = 0;
    scene?.traverse((object) => {
      objects++;
      const material = (object as Mesh).material;
      if (material) for (const item of Array.isArray(material) ? material : [material]) materials.add(item.id);
      if ((object as Sprite).isSprite) {
        const map = (object as Sprite).material.map;
        if (map) labels[object.uuid] = map.id;
      }
    });
    return {
      live: !!renderer && !renderer.getContext().isContextLost(),
      frames: record.frames,
      times: record.times,
      calls: renderer?.info.render.calls ?? 0,
      triangles: renderer?.info.render.triangles ?? 0,
      geometries: renderer?.info.memory.geometries ?? 0,
      textures: renderer?.info.memory.textures ?? 0,
      materials: materials.size,
      objects,
      labels,
    };
  }));
}

/** Renderers still reachable after a forced GC. A lost context is not enough: a retained renderer keeps its canvas and page nodes. */
export async function countRetainedRenderers(page: Page) {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send('HeapProfiler.collectGarbage');
    return await page.evaluate(() => window.museumProbe.filter(record => record.renderer.deref()).length);
  } finally {
    await session.detach();
  }
}

/** Texture assignment happens after image decode; do not measure half-loaded rooms. */
export async function waitForGallerySurfaces(page: Page) {
  await expect.poll(() => page.evaluate(() => {
    const maps = new Set<string>();
    window.museumProbe.at(-1)?.scene?.deref()?.traverse(object => {
      const material = (object as Mesh).material;
      for (const item of !material ? [] : Array.isArray(material) ? material : [material]) {
        const surface = item as import('three').MeshStandardMaterial;
        for (const map of [surface.map, surface.normalMap, surface.roughnessMap]) {
          if (map?.name && map.image?.width === 512) maps.add(map.uuid);
        }
      }
    });
    return maps.size;
  }), { timeout: 15_000 }).toBe(8);
}

export async function waitForRendererIdle(page: Page) {
  await expect(async () => {
    const frames = (await readRendererProbe(page)).at(-1)!.frames;
    // Let every animation frame already queued run (a delayed R3F frame included);
    // unrelated rAF loops keep re-queuing new ids, so they do not block this check.
    const queued = await page.evaluate(() => [...window.museumPendingFrames]);
    await expect.poll(() => page.evaluate(ids => ids.some(id => window.museumPendingFrames.has(id)), queued),
      { timeout: 5_000 }).toBe(false);
    await page.waitForTimeout(1000); // Longer than a software renderer's active frame interval.
    expect((await readRendererProbe(page)).at(-1)!.frames).toBe(frames);
  }).toPass({ timeout: 20_000, intervals: [100, 200] });
}

export async function projectedPoint(page: Page, artifactId: string, kind: 'hotspot' | 'fallback' | 'plaque') {
  // Closing the details panel resizes Canvas before R3F updates camera aspect.
  await expect(page.getByRole('complementary', { name: 'Chi tiết hiện vật' })).toHaveCount(0);
  await page.getByLabel('Phòng trưng bày 3D', { exact: true }).scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => {
    const record = window.museumProbe.at(-1); const camera = record?.camera?.deref();
    const canvas = document.querySelector('canvas');
    return !!camera && !!canvas && 'aspect' in camera && Math.abs(Number(camera.aspect) - canvas.clientWidth / canvas.clientHeight) < 0.01;
  })).toBe(true);
  return page.evaluate(({ artifactId, kind }) => {
    const record = window.museumProbe.at(-1)!; const scene = record.scene!.deref()!; const camera = record.camera!.deref()!;
    let result: number[] | undefined; scene.updateMatrixWorld(true);
    scene.traverse(object => {
      if (kind === 'plaque') {
        if (!object.userData.museumLabel || object.parent?.userData.artifactId !== artifactId) return;
      } else if (object.userData.artifactId !== artifactId || !(kind === 'hotspot' ? object.userData.hotspotId : object.userData.artifactFallback)) return;
      const point = object.position.clone().set(0, kind === 'fallback' ? 0.5 : 0, 0); result = object.localToWorld(point).project(camera).toArray();
    }); return result!;
  }, { artifactId, kind });
}
