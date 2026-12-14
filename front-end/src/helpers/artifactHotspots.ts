import { ARTIFACT_BASE_Y, MUSEUM_ROOM_SIZE } from '@/interfaces/museumScene';
import type { MuseumDisplay } from '@/interfaces/museumScene';
import { normalizedPoint, type ModelNormalization } from './modelNormalization';

export const FALLBACK_MODEL_BOUNDS = { center: [0, 0.5, 0], size: [0.8, 1, 0.8], radius: Math.hypot(0.8, 1, 0.8) / 2 } as const;
export interface ArtifactHotspot {
  id: string; artifactId: string; label: string; body: string; position: [number, number, number]; isDefault: boolean;
}

export function getArtifactFocusBounds(display: MuseumDisplay, normalization?: ModelNormalization) {
  const { baseY = ARTIFACT_BASE_Y, scale = 1 } = display.presentation ?? {};
  const bounds = normalization ?? FALLBACK_MODEL_BOUNDS;
  const [x, y, z] = bounds.center;
  const yaw = display.presentation?.yaw ?? 0;
  const center: MuseumDisplay['position'] = [
    display.position[0] + (x * Math.cos(yaw) + z * Math.sin(yaw)) * scale,
    display.position[1] + baseY + y * scale,
    display.position[2] + (z * Math.cos(yaw) - x * Math.sin(yaw)) * scale,
  ];
  return { center, radius: bounds.radius * scale };
}

function getAuthoredPosition(display: MuseumDisplay, source?: ArtifactHotspot['position'], normalization?: ModelNormalization): ArtifactHotspot['position'] | null {
  if (!source || (display.model && !normalization)) return null;
  const { baseY = ARTIFACT_BASE_Y, scale = 1 } = display.presentation ?? {};
  let position: ArtifactHotspot['position'] = [...source];
  if (normalization && display.model) {
    const point = normalizedPoint(source, normalization).multiplyScalar(scale);
    const yaw = display.presentation?.yaw ?? 0;
    position = [point.x * Math.cos(yaw) + point.z * Math.sin(yaw), baseY + point.y,
      point.z * Math.cos(yaw) - point.x * Math.sin(yaw)];
  }
  const [x, y, z] = position.map((value, axis) => value + display.position[axis]);
  if (![x, y, z].every(Number.isFinite) || Math.abs(x) > MUSEUM_ROOM_SIZE.width / 2 - 0.2
    || Math.abs(z) > MUSEUM_ROOM_SIZE.depth / 2 - 0.2 || y < 0.2 || y > MUSEUM_ROOM_SIZE.height - 0.2) return null;
  return position;
}

/** Gallery groups translate the normalized point by the resolved display position. */
export function getHotspotWorldTarget(display: MuseumDisplay, hotspotId: string, normalization?: ModelNormalization): ArtifactHotspot['position'] | null {
  if (display.isOutsideRoom) return null;
  const position = getAuthoredPosition(display, display.hotspots?.find(hotspot => hotspot.id === hotspotId)?.position, normalization);
  return position && [position[0] + display.position[0], position[1] + display.position[1], position[2] + display.position[2]];
}

/** Annotation transforms mirror ArtifactModel; defaults never depend on failed geometry. */
export function getArtifactHotspots(display: MuseumDisplay, normalization?: ModelNormalization): ArtifactHotspot[] {
  const stories = display.hotspots?.length ? display.hotspots : undefined;
  const annotations = stories ?? [{ id: `${display.id}:default`, label: display.title, body: display.description }];
  const { baseY = ARTIFACT_BASE_Y, scale = 1 } = display.presentation ?? {};
  const top = display.model ? baseY + (normalization ?? FALLBACK_MODEL_BOUNDS).size[1] * scale : display.shape === 'torus' ? 3.16 : 2.4;
  return annotations.map((annotation, index) => {
    const position = getAuthoredPosition(display, annotation.position, normalization)
      ?? [(index - (annotations.length - 1) / 2) * Math.min(0.42, 1.2 / annotations.length),
        Math.min(top + 0.22, MUSEUM_ROOM_SIZE.height - display.position[1] - 0.2), 0];
    return { id: annotation.id, artifactId: display.id, label: annotation.label || display.title, body: annotation.body, position, isDefault: !stories };
  });
}
