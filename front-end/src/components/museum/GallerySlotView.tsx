import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import type { Group, PerspectiveCamera } from 'three';
import { projectedModelPixels, selectModelLod } from '@/helpers/modelLod';
import type { ModelLodLevel, ModelLodSet } from '@/helpers/modelLod';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import type { LoadedModel, ModelLoadState } from '@/helpers/roomModelAssets';
import { getArtifactHotspots } from '@/helpers/artifactHotspots';
import type { SelectHotspot } from '@/helpers/hotspotStory';
import { ArtifactFallback3D } from './ArtifactFallback3D';
import { ArtifactHotspot } from './ArtifactHotspot';
import { ArtifactModel } from './ArtifactModel';
import { ArtifactModelBoundary } from './ArtifactModelBoundary';
import { ExhibitLabel } from './ExhibitLabel';
import { ExhibitPlaceholder } from './ExhibitPlaceholder';
import { ExhibitMount } from './ExhibitMount';
import type { PedestalKind } from './GalleryPedestal';

export interface ExhibitRenderProps {
  isSearchMatch?: boolean; isSearchTarget?: boolean;
  isSelected: boolean; isXrHovered?: boolean; onSelect: (id: string) => void; modelState?: ModelLoadState;
  activeHotspotId?: string; xrHoveredHotspotId?: string; onSelectHotspot?: SelectHotspot;
  renderAttempt?: number; hasRenderError?: boolean; onRenderError: () => void;
  lodSet?: ModelLodSet; isFocused?: boolean; onLodChange?: (checksum: string, level: ModelLodLevel, consumerId: string) => void;
  onRetainModel?: (asset: LoadedModel) => (() => void) | undefined;
}

/** Nội dung hiện vật trên bục: chỉ mount khi vị trí này có hiện vật. Model lỗi/đang tải vẫn giữ bục. */
function ExhibitContent({ display, isHovered, isSelected, isSearchMatch, isSearchTarget, isXrHovered = false, xrHoveredHotspotId, onSelect,
  activeHotspotId, onSelectHotspot, modelState, renderAttempt = 0, hasRenderError = false, onRenderError, onRetainModel }:
  ExhibitRenderProps & { display: MuseumDisplay; isHovered: boolean }) {
  const { baseY, scale, footprintRadius: radius } = display.presentation!;
  const wall = display.presentation?.mode === 'wall';
  const ringY = display.presentation?.mode === 'suspended' ? baseY - .19 : 0;
  return <>
    <group position-y={ringY} scale={wall ? .28 : 1}>
      {(isSearchMatch || isSearchTarget) && <group userData={{ searchMatch: !!isSearchMatch, searchTarget: !!isSearchTarget, exhibitId: display.id, xrIgnore: true }}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 0]} raycast={() => {}}>
          <ringGeometry args={[radius + .26, radius + .34, 40]} />
          <meshBasicMaterial color={isSearchTarget ? '#87551e' : '#17665b'} depthWrite={false} />
        </mesh>
        {isSearchTarget && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} raycast={() => {}}>
          <ringGeometry args={[radius + .42, radius + .5, 40, 1, 0, Math.PI * 1.7]} />
          <meshBasicMaterial color="#87551e" depthWrite={false} />
        </mesh>}
    </group>}
    {(isHovered || isSelected) && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.009, 0]} raycast={() => {}} userData={{ xrIgnore: true }}>
      <ringGeometry args={[radius + .08, radius + .15, 32]} />
      <meshBasicMaterial color={isSelected ? '#b89b5e' : '#b69761'} transparent opacity={isSelected ? .65 : .4} depthWrite={false} />
    </mesh>}
    </group>
    {display.model ? <group position={[0, baseY, 0]} rotation-y={display.presentation?.yaw ?? 0} scale={scale}>{modelState?.status === 'ready' ?
      <ArtifactModelBoundary key={`${display.model.checksumSha256}:${renderAttempt}`} onError={onRenderError} fallback={<ArtifactFallback3D wall={wall} artifactId={display.id} />}>
        <ArtifactModel asset={modelState.asset} artifactId={display.id} onRetain={onRetainModel} />
      </ArtifactModelBoundary> :
      <ArtifactFallback3D wall={wall} artifactId={display.id} isLoading={modelState?.status !== 'error'} />
    }</group> : <ExhibitPlaceholder shape={display.shape} color={display.color} isSelected={isSelected} isHovered={isHovered} />}
    <ExhibitLabel title={display.title} isSelected={isSelected || isHovered} mount={display.presentation!} />
    {getArtifactHotspots(display, !hasRenderError && modelState?.status === 'ready' ? modelState.asset.normalization : undefined).map(hotspot =>
      <ArtifactHotspot key={hotspot.id} hotspot={hotspot} artifactTitle={display.title}
        isSelected={isSelected && (hotspot.isDefault || !onSelectHotspot || hotspot.id === activeHotspotId)}
        isXrHovered={isXrHovered && (hotspot.id === xrHoveredHotspotId || (hotspot.isDefault && !xrHoveredHotspotId))}
        isStoryActive={isSelected && !hotspot.isDefault && hotspot.id === activeHotspotId}
        onSelect={() => {
          if (!hotspot.isDefault && onSelectHotspot) onSelectHotspot(display.id, hotspot.id);
          else onSelect(display.id);
        }} />)}
  </>;
}

/**
 * Một vị trí trưng bày: bục luôn có; hiện vật (nếu có) mới nhận hover/chọn theo exhibit id.
 * Bục trống vẫn chắn tia chọn để không bấm xuyên qua bục vào hiện vật phía sau, nhưng không mở chi tiết nào.
 */
export function GallerySlotView({ position, pedestal, exhibit, slotId, presentation, ...content }: ExhibitRenderProps & {
  position: readonly [number, number, number]; pedestal: PedestalKind; exhibit: MuseumDisplay | null; slotId?: string; presentation: NonNullable<MuseumDisplay['presentation']>;
}) {
  const groupRef = useRef<Group>(null);
  const lodLevel = useRef<ModelLodLevel>();
  const worldCenter = useRef(new Vector3());
  useEffect(() => { lodLevel.current = undefined; }, [exhibit?.id, exhibit?.model?.checksumSha256]);
  useFrame(({ camera, gl, size }) => {
    if (!content.lodSet || !exhibit?.model || !groupRef.current) return;
    const { center, radius } = content.lodSet.normalization;
    const { baseY, scale } = presentation;
    groupRef.current.localToWorld(worldCenter.current.set(center[0] * scale, center[1] * scale + baseY, center[2] * scale));
    const perspective = camera as PerspectiveCamera;
    // Native XR cameras have per-eye projections. Full detail protects inspection there.
    const pixels = perspective.isPerspectiveCamera ? projectedModelPixels(radius * scale, camera.position.distanceTo(worldCenter.current),
      perspective.getEffectiveFOV(), size.height, gl.getPixelRatio()) : Infinity;
    const level = selectModelLod(pixels, lodLevel.current ?? 2, content.isSelected || !!content.isFocused || gl.xr.isPresenting, content.lodSet.thresholds);
    lodLevel.current = level;
    // The room owner deduplicates demand, including after owner replacement or a reused slot.
    content.onLodChange?.(exhibit.model.checksumSha256, level, exhibit.id);
  });
  const [isPointerHovered, setIsHovered] = useState(false);
  const isHovered = !!exhibit && (isPointerHovered || !!content.isXrHovered);
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    if (!isHovered) return;
    canvas.style.cursor = 'pointer';
    return () => { canvas.style.cursor = ''; };
  }, [canvas, isHovered]);
  const exhibitId = exhibit?.id;
  useEffect(() => { if (!exhibitId) setIsHovered(false); }, [exhibitId]);
  return (
    <group ref={groupRef} position={[position[0], position[1], position[2]]} userData={exhibit ? { artifactId: exhibit.id, gallerySlot: slotId } : { gallerySlot: slotId }}
      onPointerOver={(event) => { event.stopPropagation(); if (exhibit) setIsHovered(true); }}
      onPointerOut={() => setIsHovered(false)}
      onClick={(event) => { if (event.delta > 5) return; event.stopPropagation(); if (exhibit) content.onSelect(exhibit.id); }}>
      <ExhibitMount x={position[0]} kind={pedestal} presentation={presentation} />
      {exhibit && <ExhibitContent display={exhibit} isHovered={isHovered} {...content} />}
    </group>
  );
}
