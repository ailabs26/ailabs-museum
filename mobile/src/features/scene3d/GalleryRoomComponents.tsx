import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber/native';
import { Mesh, Texture, type Object3D } from 'three';
import type { MuseumDisplay } from './museumTypes';
import { getSlotPresentation, type PresentedGallery } from './galleryPresentation';
import { ExhibitLabel } from './ExhibitLabel';
import { ExhibitMount } from './ExhibitMount';
import { ExhibitPlaceholder } from './ExhibitPlaceholder';
import type { PedestalKind } from './GalleryPedestal';
import { GALLERY_PICK_TARGET } from './galleryPicking';
import { ArtifactHotspot3D } from './ArtifactHotspot3D';
import { getArtifactHotspots } from './artifactHotspots';
import type { HotspotStorySelection } from './hotspotStory';
import { QUALITY_PROFILES, type QualityProfile } from './performanceTier';
import { getReadyDisplayAsset, type RoomModelState } from './roomModelManager';

/** Uses only owned declarative resources, anchored on the existing exhibit pedestal. */
function ArtifactFallback3D({ wall, isLoading = false }: { wall?: boolean; isLoading?: boolean }) {
  if (wall) return <group userData={{ artifactFallback: true, isLoading }}>
    <mesh position={[0, .36, 0]}><boxGeometry args={[1.8, .72, .06]} /><meshStandardMaterial color="#282829" /></mesh>
  </group>;
  const color = isLoading ? '#85745b' : '#a45b28';
  return <group userData={{ artifactFallback: true, isLoading }}>
    <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.34, 0.035, 8, 24]} /><meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
    <mesh position={[0, 0.5, 0]}>
      <octahedronGeometry args={[0.38, 0]} /><meshStandardMaterial color="#d1c7b4" roughness={0.8} metalness={0.1} />
    </mesh>
    <mesh position={[0, 0.5, 0]}>
      <octahedronGeometry args={[0.4, 0]} /><meshBasicMaterial color={color} wireframe />
    </mesh>
  </group>;
}

function ClonedModelInstance({ scene, quality }: { scene: Object3D; quality: QualityProfile }) {
  const { gl } = useThree();
  // Clone nhẹ phân cấp để cùng một GLB (chung checksum) có thể hiển thị trên nhiều bục khác nhau.
  const instance = useMemo(() => scene.clone(true), [scene]);
  useLayoutEffect(() => {
    const limit = Math.max(1, Math.min(quality.anisotropy, gl.capabilities.getMaxAnisotropy()));
    instance.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.castShadow = quality.enableShadows;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        for (const texture of Object.values(material)) {
          if (texture instanceof Texture && texture.anisotropy !== limit) {
            texture.anisotropy = limit;
            texture.needsUpdate = true;
          }
        }
      }
    });
  }, [gl, instance, quality]);
  return <primitive name="gallery-model" object={instance} />;
}

export function GalleryRoomDisplays3D({
  layout,
  modelStates,
  selectedExhibitId,
  activeHotspotSelection,
  quality = QUALITY_PROFILES.balanced,
}: {
  layout: PresentedGallery;
  modelStates: ReadonlyMap<string, RoomModelState>;
  selectedExhibitId: string | null;
  activeHotspotSelection?: HotspotStorySelection | null;
  quality?: QualityProfile;
}) {
  const renderExhibit = (exhibit: MuseumDisplay) => {
    const isSelected = exhibit.id === selectedExhibitId;
    const { baseY, scale, yaw = 0, mode, footprintRadius: radius } = exhibit.presentation!;
    const state = modelStates.get(exhibit.id);
    const asset = getReadyDisplayAsset(exhibit, state);
    const normalization = asset?.normalization;
    const hotspots = getArtifactHotspots(exhibit, normalization);
    const ringY = mode === 'suspended' ? baseY - .19 : 0;
    return (
      <>
        {isSelected && (
          <group position-y={ringY} scale={mode === 'wall' ? .28 : 1}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, .009, 0]} raycast={() => {}}>
              <ringGeometry args={[radius + .08, radius + .15, 32]} />
              <meshBasicMaterial color="#b89b5e" transparent opacity={.65} depthWrite={false} />
            </mesh>
          </group>
        )}
        {exhibit.model ? (
          <group name="model-mount" position={[0, baseY, 0]} rotation-y={yaw} scale={scale}>
            {asset && normalization ? (
              <group scale={normalization.scale}>
                <group position={normalization.offset}>
                  <group rotation={normalization.rotation}>
                    <ClonedModelInstance scene={asset.scene} quality={quality} />
                  </group>
                </group>
              </group>
            ) : (
              <ArtifactFallback3D wall={mode === 'wall'} isLoading={state?.status !== 'error'} />
            )}
          </group>
        ) : (
          <ExhibitPlaceholder shape={exhibit.shape} color={exhibit.color} isSelected={isSelected} />
        )}
        <ExhibitLabel id={exhibit.id} isSelected={isSelected} mount={exhibit.presentation!} />
        {hotspots.map((hotspot) => (
          <ArtifactHotspot3D
            key={hotspot.id}
            hotspot={hotspot}
            active={
              isSelected &&
              (hotspot.isDefault ||
                (activeHotspotSelection?.exhibitId === exhibit.id &&
                  activeHotspotSelection.hotspotId === hotspot.id))
            }
          />
        ))}
      </>
    );
  };

  if (layout.mode === 'slotted') {
    return (
      <group name="gallery-slotted-layout">
        {layout.slots.map(({ slot, exhibit }) => (
          <group
            key={slot.id}
            name={`slot-${slot.id}`}
            position={[slot.position[0], slot.position[1], slot.position[2]]}
            userData={exhibit ? { [GALLERY_PICK_TARGET]: { exhibitId: exhibit.id } } : {}}
          >
            <ExhibitMount kind={slot.plinthKind} x={slot.position[0]}
              presentation={exhibit?.presentation ?? getSlotPresentation(slot)} />
            {exhibit ? renderExhibit(exhibit) : null}
          </group>
        ))}
      </group>
    );
  }

  return (
    <group name="gallery-legacy-layout">
      {layout.displays.filter(exhibit => !exhibit.isOutsideRoom).map((exhibit) => {
        const isCenterpiece = Boolean(exhibit.model) || exhibit.shape === 'torus';
        const kind: PedestalKind = isCenterpiece
          ? 'hero'
          : exhibit.shape === 'sphere' || exhibit.shape === 'cylinder'
            ? 'standard'
            : 'square';
        return (
          <group
            key={exhibit.id}
            name={`exhibit-${exhibit.id}`}
            position={exhibit.position}
            userData={{ [GALLERY_PICK_TARGET]: { exhibitId: exhibit.id } }}
          >
            <ExhibitMount kind={kind} x={exhibit.position[0]} presentation={exhibit.presentation!} />
            {renderExhibit(exhibit)}
          </group>
        );
      })}
    </group>
  );
}
