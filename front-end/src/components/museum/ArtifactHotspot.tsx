import { useEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { BackSide } from 'three';
import type { ArtifactHotspot as Hotspot } from '@/helpers/artifactHotspots';
import { ArtifactCaption } from './ArtifactCaption';
import { usePublicT } from '@/core/i18n/public-locale';

export function ArtifactHotspot({ hotspot, artifactTitle, isSelected, isStoryActive, isXrHovered = false, onSelect }: {
  isXrHovered?: boolean;
  hotspot: Hotspot; artifactTitle: string; isSelected: boolean; isStoryActive: boolean; onSelect: () => void;
}) {
  const t = usePublicT();
  const [isPointerHovered, setIsHovered] = useState(false);
  const isHovered = isPointerHovered || isXrHovered;
  const canvas = useThree(state => state.gl.domElement);
  useEffect(() => {
    if (!isHovered) return;
    canvas.style.cursor = 'pointer'; return () => { canvas.style.cursor = ''; };
  }, [canvas, isHovered]);
  return <group position={hotspot.position}
    userData={{ hotspotId: hotspot.id, artifactId: hotspot.artifactId, hotspotActive: isStoryActive }}
    onPointerOver={event => { event.stopPropagation(); setIsHovered(true); }} onPointerOut={() => setIsHovered(false)}
    onClick={event => { event.stopPropagation(); if (event.delta <= 5) onSelect(); }}>
    {/* Keep the visual marker small while retaining a forgiving pointer and controller target. */}
    <mesh><sphereGeometry args={[.15, 8, 6]} /><meshBasicMaterial visible={false} /></mesh>
    <mesh scale={isStoryActive ? 1.35 : isHovered ? 1.2 : 1}>
      <sphereGeometry args={[hotspot.isDefault ? .055 : .085, 12, 8]} /><meshBasicMaterial color={isSelected ? '#25645c' : isHovered ? '#b69761' : '#e9c481'} />
    </mesh>
    {isStoryActive && <mesh raycast={() => {}}>
      <sphereGeometry args={[0.14, 12, 8]} /><meshBasicMaterial side={BackSide} color="#f7f3ea" />
    </mesh>}
    {isHovered && <ArtifactCaption title={artifactTitle} subtitle={hotspot.isDefault ? t('ui.artifact.select-to-explore', 'Chọn để khám phá') : hotspot.label} position={[0, 0.4, 0]} />}
  </group>;
}
