import { Canvas, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { rng, type Session } from '../model';
import { JAR } from './geometry';
import { corkGeo, corkMat, JarGlass } from './Jar';
import { TomatoMesh } from './TomatoMesh';

export interface Slot {
  day: string;
  label: string;
  sessions: Session[];
  today: boolean;
  future?: boolean;
}

const plankMat = new THREE.MeshStandardMaterial({ color: '#3b2b22', roughness: 0.8 });

/** Day label drawn into a texture (no DOM overlays inside the canvas). */
function Label({ text, count, tone, big }: { text: string; count: number; tone: 'today' | 'normal' | 'empty' | 'future'; big: boolean }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const color = tone === 'today' ? getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ffb23e' : '#cfc8bd';
    ctx.globalAlpha = tone === 'future' ? 0.25 : tone === 'empty' ? 0.5 : 1;
    ctx.font = `500 ${big ? 40 : 30}px "Geist Variable", system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    const label = count ? `${text}  ` : text;
    const w = ctx.measureText(label).width;
    const badge = count ? ctx.measureText(String(count)).width + 22 : 0;
    let x = (c.width - w - badge) / 2;
    ctx.fillStyle = color;
    ctx.fillText(label, x, 34);
    if (count) {
      x += w;
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.roundRect(x, 14, badge, 38, 19);
      ctx.fill();
      ctx.fillStyle = '#f3eee6';
      ctx.fillText(String(count), x + 11, 34);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [text, count, tone, big]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh position={[0, -0.02, 0.56]} rotation={[-0.35, 0, 0]}>
      <planeGeometry args={[0.9, 0.18]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** Static resting spots for a shelf jar (no physics on the shelf). */
function pack(sessions: Session[]) {
  const sorted = [...sessions].sort((a, b) => b.radius - a.radius);
  const r = rng(sessions.length * 31 + (sessions[0]?.seed ?? 0));
  const perLayer = 5;
  return sorted.map((s, i) => {
    const layer = Math.floor(i / perLayer);
    const k = i % perLayer;
    const ang = k * 2.39996 + layer * 0.9 + r() * 0.3;
    const rad = k === 0 && layer % 2 === 0 ? 0 : Math.max(0, JAR.innerR - s.radius - 0.03) * (0.75 + r() * 0.25);
    const y = Math.min(JAR.shoulderStart - s.radius, JAR.floor + s.radius + layer * 0.24);
    return { s, pos: [Math.cos(ang) * rad, y, Math.sin(ang) * rad] as [number, number, number], rot: [r() * 0.6, r() * 6, r() * 0.6] as [number, number, number] };
  });
}

function ShelfJar({ slot, onOpen, position, scale, big }: { slot: Slot; onOpen: (d: string) => void; position: [number, number, number]; scale: number; big: boolean }) {
  const [hover, setHover] = useState(false);
  const packed = useMemo(() => pack(slot.sessions), [slot.sessions]);
  const has = slot.sessions.length > 0;
  return (
    <group position={position}>
      {has && (
        <group
          scale={scale * (hover ? 1.05 : 1)}
          onClick={(e) => {
            e.stopPropagation();
            onOpen(slot.day);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHover(true);
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            setHover(false);
            document.body.style.cursor = '';
          }}
        >
          {packed.map(({ s, pos, rot }) => (
            <TomatoMesh key={s.id} seed={s.seed} radius={s.radius} ripeness={s.ripeness} detail={3} position={pos} rotation={rot} />
          ))}
          <JarGlass cheap />
          <mesh geometry={corkGeo} material={corkMat()} position={[0, JAR.lipY - 0.03, 0]} />
          <mesh position={[0, 0.8, 0]}>
            <cylinderGeometry args={[0.65, 0.65, 1.7, 12]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      )}
      <Label big={big} text={slot.label} count={slot.sessions.length} tone={slot.today ? 'today' : slot.future ? 'future' : has ? 'normal' : 'empty'} />
    </group>
  );
}

function Fit({ w, h }: { w: number; h: number }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / Math.max(1, size.height);
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const d = Math.max(h / (2 * t), w / (2 * t * aspect)) + 0.4;
    cam.position.set(0, h / 2 + d * 0.2, d);
    cam.lookAt(0, h / 2 - 0.3, 0);
    cam.updateProjectionMatrix();
  }, [camera, size, w, h]);
  return null;
}

export function ShelfScene({ rows, onOpen, compact = false }: { rows: Slot[][]; onOpen: (day: string) => void; compact?: boolean }) {
  const cols = Math.max(...rows.map((r) => r.length), 1);
  const gap = compact ? 1.0 : 0.95;
  const scale = compact ? 0.78 : 0.62;
  const rowH = 1.35;
  const width = cols * gap + 0.3;
  const height = rows.length * rowH;
  return (
    <Canvas dpr={[1, 1.5]} camera={{ fov: 30, near: 0.1, far: 60 }} gl={{ alpha: true, antialias: true }}>
      <Fit w={width} h={height} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[-2, 4, 4]} intensity={2} color="#fff1dd" />
      <pointLight position={[3, 2, 1]} intensity={4} color="#ffb23e" distance={10} />
      <Environment resolution={64} frames={1}>
        <Lightformer form="rect" intensity={2} position={[0, 4, 3]} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={1} color="#ffcf8a" position={[-5, 1, 0]} rotation-y={Math.PI / 2} scale={[5, 1, 1]} />
      </Environment>
      {rows.map((row, ri) => {
        const y = height - (ri + 1) * rowH + 0.2;
        return (
          <group key={ri} position={[0, y, 0]}>
            <mesh position={[0, -0.05, 0]}>
              <boxGeometry args={[width, 0.1, 1.1]} />
              <primitive object={plankMat} attach="material" />
            </mesh>
            {row.map((slot, ci) => (
              <ShelfJar key={slot.day} slot={slot} onOpen={onOpen} scale={scale} big={compact} position={[(ci - (cols - 1) / 2) * gap, 0, 0]} />
            ))}
          </group>
        );
      })}
    </Canvas>
  );
}
