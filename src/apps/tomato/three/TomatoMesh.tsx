import { forwardRef } from 'react';
import type * as THREE from 'three';
import type { ThreeElements } from '@react-three/fiber';
import { calyxGeometry, tomatoGeometry } from './lowpoly';
import { plantMat, skinMaterial } from './materials';

/** A faceted tomato with its calyx, scaled to `radius`. Origin is the tomato's center. */
export const TomatoMesh = forwardRef<THREE.Group, { seed: number; radius: number; ripeness: number; detail?: number; shadows?: boolean } & ThreeElements['group']>(
  function TomatoMesh({ seed, radius, ripeness, detail = 2, shadows = true, ...rest }, ref) {
    return (
      <group ref={ref} {...rest}>
        <group scale={radius}>
          <mesh geometry={tomatoGeometry(seed, detail)} material={skinMaterial(ripeness)} castShadow={shadows} receiveShadow={shadows} />
          <mesh geometry={calyxGeometry(seed)} material={plantMat} castShadow={shadows} />
        </group>
      </group>
    );
  },
);
