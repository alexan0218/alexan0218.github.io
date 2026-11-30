import { useMemo, forwardRef } from 'react';
import * as THREE from 'three';
import type { ThreeElements } from '@react-three/fiber';
import { skinColor } from '../model';
import { calyxGeometry, tomatoGeometry } from './geometry';

const calyxMat = new THREE.MeshStandardMaterial({ color: '#4f8a2f', roughness: 0.7, side: THREE.DoubleSide });

export function skinMaterial(ripeness: number) {
  const [r, g, b] = skinColor(ripeness);
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace),
    vertexColors: true,
    roughness: 0.38,
    clearcoat: 0.9,
    clearcoatRoughness: 0.18,
  });
}

/** A unit tomato scaled to `radius`. Origin is the tomato's center. */
export const TomatoMesh = forwardRef<THREE.Group, { seed: number; radius: number; ripeness: number; detail?: number } & ThreeElements['group']>(
  function TomatoMesh({ seed, radius, ripeness, detail = 5, ...rest }, ref) {
    const geo = useMemo(() => tomatoGeometry(seed, detail), [seed, detail]);
    const calyx = useMemo(() => calyxGeometry(seed), [seed]);
    const key = Math.round(ripeness * 50);
    const mat = useMemo(() => skinMaterial(key / 50), [key]);
    return (
      <group ref={ref} {...rest}>
        <group scale={radius}>
          <mesh geometry={geo} material={mat} castShadow />
          <mesh geometry={calyx} material={calyxMat} castShadow />
        </group>
      </group>
    );
  },
);
