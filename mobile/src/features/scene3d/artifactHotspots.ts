import { Euler, Vector3 } from 'three';
import type { ModelNormalization } from './glbValidation';
import {
  ARTIFACT_BASE_Y,
  MUSEUM_ROOM_SIZE,
  type MuseumDisplay,
  type MuseumHotspotData,
} from './museumTypes';

export { ARTIFACT_BASE_Y } from './museumTypes';

export const FALLBACK_MODEL_BOUNDS = {
  center: [0, 0.5, 0],
  size: [0.8, 1, 0.8],
  radius: Math.hypot(0.8, 1, 0.8) / 2,
} as const;

export interface ArtifactHotspot {
  id: string;
  artifactId: string;
  label: string;
  body: string;
  position: [number, number, number];
  isDefault: boolean;
}

function toMountPoint(display: MuseumDisplay, point: readonly [number, number, number]): ArtifactHotspot['position'] {
  const { baseY = ARTIFACT_BASE_Y, scale = 1, yaw = 0 } = display.presentation ?? {};
  const [x, y, z] = point;
  return [
    (x * Math.cos(yaw) + z * Math.sin(yaw)) * scale,
    baseY + y * scale,
    (z * Math.cos(yaw) - x * Math.sin(yaw)) * scale,
  ];
}

export function getArtifactFocusBounds(display: MuseumDisplay, normalization?: ModelNormalization) {
  const [x, y, z] = display.position;
  const [dx, dy, dz] = toMountPoint(display, (normalization ?? FALLBACK_MODEL_BOUNDS).center);
  const center: ArtifactHotspot['position'] = [x + dx, y + dy, z + dz];
  const radius = (normalization ?? FALLBACK_MODEL_BOUNDS).radius * (display.presentation?.scale ?? 1);
  return { center, radius };
}

function getAuthoredPosition(
  display: MuseumDisplay,
  source?: ArtifactHotspot['position'],
  normalization?: ModelNormalization,
): ArtifactHotspot['position'] | null {
  if (!source || (display.model && !normalization)) return null;

  let position: ArtifactHotspot['position'] = [...source];
  if (normalization && display.model) {
    const point = new Vector3(...source);
    if (normalization.rotation) point.applyEuler(new Euler(...normalization.rotation));
    point.add(new Vector3(...normalization.offset)).multiplyScalar(normalization.scale);
    position = toMountPoint(display, point.toArray());
  }
  const x = position[0] + display.position[0];
  const y = position[1] + display.position[1];
  const z = position[2] + display.position[2];
  if (
    ![x, y, z].every(Number.isFinite) ||
    Math.abs(x) > MUSEUM_ROOM_SIZE.width / 2 - 0.2 ||
    Math.abs(z) > MUSEUM_ROOM_SIZE.depth / 2 - 0.2 ||
    y < 0.2 ||
    y > MUSEUM_ROOM_SIZE.height - 0.2
  )
    return null;

  return position;
}

/** Gallery groups translate the normalized point by the resolved display position. */
export function getHotspotWorldTarget(
  display: MuseumDisplay,
  hotspotId: string,
  normalization?: ModelNormalization,
): ArtifactHotspot['position'] | null {
  if (display.isOutsideRoom) return null;
  const source = display.hotspots?.find((hotspot) => hotspot.id === hotspotId)?.position;
  const position = getAuthoredPosition(display, source, normalization);
  return (
    position && [
      position[0] + display.position[0],
      position[1] + display.position[1],
      position[2] + display.position[2],
    ]
  );
}

/** Annotation transforms mirror the gallery model; defaults never depend on failed geometry. */
export function getArtifactHotspots(
  display: MuseumDisplay,
  normalization?: ModelNormalization,
): ArtifactHotspot[] {
  const stories = display.hotspots?.length ? display.hotspots : undefined;
  const annotations: readonly MuseumHotspotData[] = stories ?? [
    { id: `${display.id}:default`, label: display.title, body: display.description },
  ];
  const { baseY = ARTIFACT_BASE_Y, scale = 1 } = display.presentation ?? {};
  const top = display.model
    ? baseY + (normalization ?? FALLBACK_MODEL_BOUNDS).size[1] * scale
    : display.shape === 'torus'
      ? 3.16
      : 2.4;
  return annotations.map((annotation, index) => {
    const position = getAuthoredPosition(display, annotation.position, normalization) ?? [
      (index - (annotations.length - 1) / 2) * Math.min(0.42, 1.2 / annotations.length),
      Math.min(top + 0.22, MUSEUM_ROOM_SIZE.height - display.position[1] - 0.2),
      0,
    ];
    return {
      id: annotation.id,
      artifactId: display.id,
      label: annotation.label || display.title,
      body: annotation.body,
      position,
      isDefault: !stories,
    };
  });
}
