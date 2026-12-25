import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber/native';
import { Object3D, PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GALLERY_LIGHTING_PRESET as PRESET, GALLERY_SLOT_TARGETS, getGalleryAccents, getGallerySpots } from './galleryLighting';
import { useGallerySurfaces } from './GallerySurfaces';
import type { PresentedGallery } from './galleryPresentation';
import type { QualityProfile } from './performanceTier';

export function MuseumLighting({ layout, quality }: { layout: PresentedGallery; quality: QualityProfile }) {
  const { theme } = useGallerySurfaces();
  const { tier, shadowMapSize: shadowSize } = quality;
  const targets = useMemo(() => layout.mode === 'slotted' ? GALLERY_SLOT_TARGETS
    : layout.displays.filter(display => !display.isOutsideRoom).map(display => ({
      id: display.id,
      position: display.position,
      targetY: display.presentation?.size ? display.presentation.baseY + display.presentation.size[1] / 2 : undefined,
      isHero: display.presentation?.mode ? !!display.presentation.isFocal : !!display.model || display.shape === 'torus',
    })), [layout]);
  const spots = useMemo(() => getGallerySpots(tier, targets).map(spot => {
    const target = new Object3D(); target.position.set(...spot.target); return { ...spot, object: target };
  }), [tier, targets]);
  const accents = useMemo(() => getGalleryAccents(tier, targets), [tier, targets]);
  const { gl, scene } = useThree();
  const supportsEnvironment = gl.extensions?.has('EXT_color_buffer_float') || gl.extensions?.has('EXT_color_buffer_half_float');
  useLayoutEffect(() => {
    if (!supportsEnvironment) return;
    const generator = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const environment = generator.fromScene(room, .04);
    generator.dispose();
    room.dispose();
    const previous = scene.environment, intensity = scene.environmentIntensity;
    scene.environment = environment.texture;
    scene.environmentIntensity = PRESET.environmentIntensity;
    return () => {
      scene.environment = previous;
      scene.environmentIntensity = intensity;
      environment.dispose();
    };
  }, [gl, scene, supportsEnvironment]);
  return <>
    <ambientLight color={PRESET.ambient.color} intensity={PRESET.ambient.intensity + (supportsEnvironment ? 0 : PRESET.environmentIntensity)} />
    <hemisphereLight args={[theme.light, PRESET.hemisphere.ground, PRESET.hemisphere.intensity]} />
    {/* L1 — nguồn đổ bóng duy nhất. */}
    <directionalLight position={PRESET.key.position} color={theme.light} intensity={PRESET.key.intensity}
      key={shadowSize} castShadow={quality.enableShadows} shadow-mapSize-width={shadowSize || 512} shadow-mapSize-height={shadowSize || 512}
      shadow-camera-left={-24} shadow-camera-right={24} shadow-camera-top={24} shadow-camera-bottom={-24}
      shadow-camera-near={.1} shadow-camera-far={60} shadow-bias={-.00025} shadow-normalBias={.035} shadow-radius={3} />
    {/* L2 — đèn chiếu hiện vật, không đổ bóng. */}
    {spots.map(spot => <group key={spot.id}>
      <primitive object={spot.object} />
      <spotLight position={spot.position} target={spot.object} color={theme.light} intensity={spot.intensity}
        angle={spot.angle} penumbra={spot.penumbra} distance={spot.distance} decay={2} />
    </group>)}
    {/* L4 — hắt tường phụ jade/xanh lam, không đổ bóng. */}
    {accents.map(accent => <pointLight key={accent.id} position={accent.position} color={theme.accent}
      intensity={accent.intensity} distance={accent.distance} decay={2} />)}
  </>;
}
