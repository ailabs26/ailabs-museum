import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Euler, Matrix4, Vector3, type InstancedMesh, type Material, type Vector3Tuple } from 'three';

export type Placement = { position: Vector3Tuple; yaw?: number; roll?: number; size?: Vector3Tuple };

export function Instances({ placements, material, children, decorative }: { placements: Placement[]; material: Material; children?: ReactNode; decorative?: boolean }) {
  const meshRef = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = meshRef.current!;
    const matrix = new Matrix4(), euler = new Euler(), scale = new Vector3();
    placements.forEach(({ position, yaw = 0, roll = 0, size = [1, 1, 1] }, i) => {
      matrix.makeRotationFromEuler(euler.set(0, yaw, roll)).scale(scale.set(...size)).setPosition(...position);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [placements]);
  return <instancedMesh ref={meshRef} args={[undefined, undefined, placements.length]} material={material} receiveShadow
    {...(decorative && { raycast: () => {}, userData: { xrIgnore: true } })}>
    {children ?? <boxGeometry />}
  </instancedMesh>;
}
