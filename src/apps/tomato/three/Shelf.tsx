import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { TONE_MAPPING } from './grade';
import { hasFruit, rng, type Session } from '../model';
import { Cork, JarGlass } from './Jar';
import { cached, color, displace, facet, JAR, vary } from './lowpoly';
import { blobMat, woodMat, wallMaterial } from './materials';
import { Lights } from './Scene';
import { TomatoMesh } from './TomatoMesh';

export interface Slot {
  day: string;
  label: string;
  sessions: Session[];
  today: boolean;
  future?: boolean;
}

/** A walnut plank with chamfered, slightly uneven faces. */
function plankGeometry(width: number) {
  return cached(`plank:${width.toFixed(2)}`, () => {
    const box = new THREE.BoxGeometry(width, 0.12, 0.8, Math.max(4, Math.round(width * 3)), 1, 2);
    const g = displace(
      box,
      (p, r) => {
        p.y += (r() - 0.5) * 0.012;
        p.z += (r() - 0.5) * 0.02;
      },
      91,
    );
    const walnut = color('#5a3a24');
    return facet(g, ({ n, r }) => vary(walnut, r, 0.14, n.y > 0.5 ? color('#7a5236') : color('#3a2416'), 0.4), 92);
  });
}

/** A wooden bracket under the plank. */
function bracketGeometry() {
  return cached('bracket', () => {
    const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, -0.42)]);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.035, 0, -0.2);
    const walnut = color('#4a2f1d');
    return facet(g, ({ r }) => vary(walnut, r, 0.12), 93);
  });
}

/** Day label drawn into a texture (no DOM inside the canvas). */
function Label({ text, count, tone, big }: { text: string; count: number; tone: 'today' | 'normal' | 'empty' | 'future'; big: boolean }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const color = tone === 'today' ? getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ffb23e' : '#d8cfc2';
    ctx.globalAlpha = tone === 'future' ? 0.3 : tone === 'empty' ? 0.55 : 1;
    ctx.font = `500 ${big ? 38 : 30}px "Geist Variable", system-ui, sans-serif`;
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
    <mesh position={[0, -0.075, 0.415]}>
      <planeGeometry args={[0.9, 0.18]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** Static resting spots for a shelf jar (no physics on the shelf). */
function pack(sessions: Session[]) {
  const sorted = sessions.filter(hasFruit).sort((a, b) => b.radius - a.radius);
  const r = rng(sessions.length * 31 + (sessions[0]?.seed ?? 0));
  const perLayer = 4;
  return sorted.map((s, i) => {
    const layer = Math.floor(i / perLayer);
    const k = i % perLayer;
    const ang = k * 2.39996 + layer * 0.9 + r() * 0.3;
    const rad = k === 0 && layer % 2 === 0 ? 0 : Math.max(0, JAR.innerR - s.radius - 0.03) * (0.75 + r() * 0.25);
    const y = Math.min(JAR.shoulderStart - s.radius, JAR.floor + s.radius * 0.85 + layer * 0.36);
    return { s, pos: [Math.cos(ang) * rad, y, Math.sin(ang) * rad] as [number, number, number], rot: [r() * 0.6, r() * 6, r() * 0.6] as [number, number, number] };
  });
}

const shadowMat = blobMat(0.55);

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
            <TomatoMesh key={s.id} seed={s.seed} radius={s.radius} ripeness={s.ripeness} detail={1} shadows={false} position={pos} rotation={rot} />
          ))}
          <JarGlass />
          <Cork />
          <mesh material={shadowMat} rotation={[-Math.PI / 2, 0, 0]} position={[0.05, 0.003, -0.04]} scale={[1.7, 1.5, 1]}>
            <planeGeometry />
          </mesh>
          <mesh position={[0, 1.05, 0]}>
            <cylinderGeometry args={[0.7, 0.7, 2.3, 12]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      )}
      <Label big={big} text={slot.label} count={slot.sessions.filter(hasFruit).length} tone={slot.today ? 'today' : slot.future ? 'future' : has ? 'normal' : 'empty'} />
    </group>
  );
}

function Fit({ w, h }: { w: number; h: number }) {
  const { camera, size, invalidate } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / Math.max(1, size.height);
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const d = Math.max(h / (2 * t), w / (2 * t * aspect)) * 1.06 + 0.5;
    cam.position.set(0, h / 2 + d * 0.09, d);
    cam.lookAt(0, h / 2 - 0.05, 0);
    cam.updateProjectionMatrix();
    invalidate();
  }, [camera, size, w, h, invalidate]);
  return null;
}

/** A week of jars on two walnut shelves. Drawn on demand: nothing moves here unless hovered. */
export function ShelfScene({ rows, onOpen, compact = false }: { rows: Slot[][]; onOpen: (day: string) => void; compact?: boolean }) {
  const cols = Math.max(...rows.map((r) => r.length), 1);
  const gap = compact ? 0.78 : 1.0;
  const scale = compact ? 0.5 : 0.62;
  const rowH = compact ? 1.55 : 1.85;
  const width = cols * gap + 0.4;
  const height = rows.length * rowH;
  const wall = useMemo(() => wallMaterial(), []);
  return (
    <Canvas frameloop="demand" dpr={Math.min(1.5, window.devicePixelRatio)} camera={{ fov: 30, near: 0.1, far: 60 }} gl={{ antialias: true, toneMapping: TONE_MAPPING }}>
      <Fit w={width} h={height} />
      <Lights shadows={false} />
      <mesh material={wall} position={[0, height / 2, -0.7]}>
        <planeGeometry args={[30, 16]} />
      </mesh>
      {rows.map((row, ri) => {
        const y = height - (ri + 1) * rowH + 0.3;
        return (
          <group key={ri} position={[0, y, 0]}>
            <mesh geometry={plankGeometry(width)} material={woodMat} position={[0, -0.06, 0.0]} />
            {[-1, 1].map((side) => (
              <mesh key={side} geometry={bracketGeometry()} material={woodMat} position={[side * (width / 2 - 0.35), -0.12, -0.3]} />
            ))}
            {row.map((slot, ci) => (
              <ShelfJar key={slot.day} slot={slot} onOpen={onOpen} scale={scale} big={compact} position={[(ci - (cols - 1) / 2) * gap, 0, 0]} />
            ))}
          </group>
        );
      })}
    </Canvas>
  );
}
