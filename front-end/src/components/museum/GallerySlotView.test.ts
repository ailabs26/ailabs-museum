import { createElement } from 'react';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GALLERY_PLINTHS, getSlotPresentation } from '@/helpers/gallerySlots';
import { getGalleryTheme } from '@/helpers/galleryTheme';
import type { ModelLodSet } from '@/helpers/modelLod';
import { normalizeModel } from '@/helpers/modelNormalization';
import type { LoadedModel } from '@/helpers/roomModelAssets';
import { cleanupHooks } from '@/hooks/renderHook.testHelper';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { makeDisplay, makeModel } from './componentTree.testHelper';
import { GallerySlotView } from './GallerySlotView';
import { GallerySurfaces } from './GallerySurfaces';
import { cleanupScenes, installSceneDom, mountScene, pointerHandler } from './scene.testHelper';

type SlotProps = Parameters<typeof GallerySlotView>[0];
const SLOT = GALLERY_PLINTHS[0], THEME = getGalleryTheme();
const place = (display: MuseumDisplay): MuseumDisplay => ({ ...display, position: [...SLOT.position], presentation: getSlotPresentation(SLOT, display) });

describe('GallerySlotView', () => {
  const onSelect = vi.fn(), onSelectHotspot = vi.fn(), onRenderError = vi.fn();
  beforeEach(() => { installSceneDom(); vi.clearAllMocks(); });
  afterEach(() => { cleanupScenes(); cleanupHooks(); vi.restoreAllMocks(); });

  function mount(exhibit: MuseumDisplay | null, extra: Partial<SlotProps> = {}, options = {}) {
    const element = (current: MuseumDisplay | null, next: Partial<SlotProps> = {}) => createElement(GallerySurfaces, { theme: THEME, children: createElement(GallerySlotView, {
      position: SLOT.position, pedestal: SLOT.plinthKind, slotId: SLOT.id, exhibit: current, presentation: current?.presentation ?? getSlotPresentation(SLOT),
      isSelected: false, onSelect, onSelectHotspot, onRenderError, ...extra, ...next,
    }) });
    const scene = mountScene(element(exhibit), options);
    const only = (match: (object: Object3D) => boolean) => {
      const found = scene.objects(match);
      if (found.length !== 1) throw new Error(`Cần đúng một vật thể, thấy ${found.length}`);
      return found[0];
    };
    return {
      ...scene, update: (current: MuseumDisplay | null, next?: Partial<SlotProps>) => scene.rerender(element(current, next)),
      slot: () => only((object) => object.userData.gallerySlot === SLOT.id),
      hotspot: (id: string) => only((object) => object.userData.hotspotId === id),
      fallbacks: () => scene.objects((object) => object.userData.artifactFallback).map((object) => object.userData.isLoading as boolean),
      models: () => scene.objects((object) => object.userData.modelLoaded),
    };
  }
  const ready = (scene?: Group) => ({ status: 'ready', asset: { scene, scenes: [], normalization: normalizeModel(scene ?? makeScene()) } as unknown as LoadedModel }) as const;
  const makeScene = () => new Group().add(new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial()));
  const statue = place(makeDisplay('tượng', { model: makeModel('sum') }));

  describe('chọn trong cảnh 3D', () => {
    it('chạm vào hiện vật thì mở; kéo để nhìn quanh rồi nhả trên hiện vật thì không', () => {
      const click = pointerHandler(mount(place(makeDisplay('a'))).slot(), 'onClick');
      click({ delta: 40 });
      expect(onSelect).not.toHaveBeenCalled();
      click({ delta: 2 });
      expect(onSelect.mock.calls).toEqual([['a']]);
    });

    it('bục trống không mở gì, nhưng vẫn chắn để không bấm xuyên sang hiện vật phía sau', () => {
      const view = mount(null);
      expect(pointerHandler(view.slot(), 'onClick')().stopPropagation).toHaveBeenCalledTimes(1);
      expect(onSelect).not.toHaveBeenCalled();
      pointerHandler(view.slot(), 'onPointerOver')();
      expect(view.canvas.style.cursor ?? '').toBe('');
    });

    it('rê chuột vào hiện vật thì con trỏ thành bàn tay, rời ra hoặc hiện vật bị gỡ thì về như cũ', () => {
      const view = mount(place(makeDisplay('a')));
      pointerHandler(view.slot(), 'onPointerOver')();
      expect(view.canvas.style.cursor).toBe('pointer');
      pointerHandler(view.slot(), 'onPointerOut')();
      expect(view.canvas.style.cursor).toBe('');
      pointerHandler(view.slot(), 'onPointerOver')();
      view.update(null);
      expect(view.canvas.style.cursor).toBe('');
      view.update(place(makeDisplay('b')));
      expect(view.canvas.style.cursor).toBe('');
    });

    it('chạm điểm chú ý mở đúng câu chuyện; điểm mặc định của hiện vật thường thì mở chi tiết', () => {
      const story = mount(place(makeDisplay('a', { hotspots: [{ id: 'mắt', label: 'Mắt', body: '' }, { id: 'tay', label: 'Tay', body: '' }] })));
      const tap = pointerHandler(story.hotspot('tay'), 'onClick');
      tap({ delta: 40 });
      expect(onSelectHotspot).not.toHaveBeenCalled();
      expect(tap({ delta: 1 }).stopPropagation).toHaveBeenCalledTimes(1);
      expect(onSelectHotspot.mock.calls).toEqual([['a', 'tay']]);
      pointerHandler(mount(place(makeDisplay('b'))).hotspot('b:default'), 'onClick')();
      expect(onSelect.mock.calls).toEqual([['b']]);
    });
  });

  describe('mô hình', () => {
    it('đang tải thì có khối giữ chỗ, xong thì thay bằng mô hình, tải lỗi thì khối báo lỗi', () => {
      const view = mount(statue, { modelState: { status: 'loading' } });
      expect(view.fallbacks()).toEqual([true]);
      view.update(statue, { modelState: ready(makeScene()) });
      expect(view.fallbacks()).toEqual([]);
      expect(view.models()).toHaveLength(1);
      view.update(statue, { modelState: { status: 'error' } as SlotProps['modelState'] });
      expect(view.fallbacks()).toEqual([false]);
    });

    it('mô hình tải được nhưng dựng lỗi: chỉ mô hình đó bị thay, hiện vật vẫn chọn được, thử lại thì dựng lại', () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const view = mount(statue, { modelState: ready() });
      expect(onRenderError).toHaveBeenCalledTimes(1);
      expect(view.fallbacks()).toEqual([false]);
      pointerHandler(view.hotspot('tượng:default'), 'onClick')();
      expect(onSelect.mock.calls).toEqual([['tượng']]);
      view.update(statue, { modelState: ready(makeScene()), renderAttempt: 1 });
      expect(view.fallbacks()).toEqual([]);
      expect(view.models()).toHaveLength(1);
    });

    it('hai bục dùng chung một tệp: mỗi bục có bản riêng, tệp gốc không bị kéo vào cảnh', () => {
      const scene = makeScene(), shared = ready(scene);
      const first = mount(statue, { modelState: shared }), second = mount(statue, { modelState: shared });
      expect(first.models()).toHaveLength(1);
      expect(second.models()).toHaveLength(1);
      expect(scene.parent).toBeNull();
    });
  });

  it('độ chi tiết: đứng xa dùng bản nhẹ, lại gần hoặc đang chọn thì dùng bản đầy đủ của đúng tệp', () => {
    const onLodChange = vi.fn();
    const lodSet = { normalization: normalizeModel(makeScene()), thresholds: { lod0Pixels: 400, lod1Pixels: 200, hysteresis: 0.1 } } as unknown as ModelLodSet;
    const view = mount(statue, { lodSet, onLodChange }, { position: [0, 1.7, 30] });
    const level = () => { view.frames(1); return onLodChange.mock.lastCall; };
    expect(level()).toEqual(['sum', 2, 'tượng']);
    view.update(statue, { isSelected: true });
    expect(level()).toEqual(['sum', 0, 'tượng']);
    view.update(statue);
    view.camera.position.z = SLOT.position[2] + 4;
    expect(level()).toEqual(['sum', 0, 'tượng']);
  });
});
