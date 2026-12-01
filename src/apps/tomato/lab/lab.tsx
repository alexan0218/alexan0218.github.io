/**
 * Dev-only lab: the Tomato app alone, at the reference render's window size, in a fixed state. Used to compare
 * renders against the design reference (see shoot.mjs). Not part of the build.
 *
 *   /src/apps/tomato/lab/index.html?shot=ref        running, 18:42 left of 25 min, four tomatoes in the jar
 *   /src/apps/tomato/lab/index.html?shot=ripening   the same, with the fruit far enough along to be orange
 *   &w=1288&h=828                                    window content size (default: the reference's)
 */
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '@/index.css';
import Tomato from '../Tomato';
import { dayKey, MIN, SEC, type Session } from '../model';
import { useFocus, useJars } from '../store';
import { Canvas } from '@react-three/fiber';
import { Lights } from '../three/Scene';
import { flowerGeometry, leafGeometry } from '../three/lowpoly';
import { flowerMat, plantMat } from '../three/materials';
import { TomatoMesh } from '../three/TomatoMesh';

const q = new URLSearchParams(location.search);
const shot = q.get('shot') ?? 'ref';
const W = Number(q.get('w') ?? 1288);
const H = Number(q.get('h') ?? 828);

const now = Date.now();
// Dropped in this order: the reference has two at the bottom, one on the right and the big one on top.
const jar: [number, number][] = [
  [0.23, 303],
  [0.155, 404],
  [0.24, 202],
  [0.27, 101],
];
const sessions: Session[] = jar.map(([radius, seed], i) => ({
  id: `lab${i}`,
  start: now - (5 - i) * 40 * MIN,
  end: now - (5 - i) * 40 * MIN + 25 * MIN,
  focusMs: 25 * MIN,
  setMs: 25 * MIN,
  seed,
  radius,
  ripeness: 1,
  completed: true,
  reason: 'done',
}));
// A week of jars for the shelf: a few tomatoes on most days before today.
const week: Record<string, Session[]> = {};
if (shot === 'shelf') {
  const d0 = new Date(now);
  const monday = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - ((d0.getDay() + 6) % 7));
  for (let i = 0; i < 7; i++) {
    const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i, 9);
    if (day.getTime() > now) break;
    const n = [3, 5, 2, 6, 4, 1, 3][i];
    week[dayKey(day)] = Array.from({ length: n }, (_, k) => ({
      id: `w${i}-${k}`,
      start: day.getTime() + k * 40 * MIN,
      end: day.getTime() + k * 40 * MIN + 25 * MIN,
      focusMs: 25 * MIN,
      setMs: (15 + ((k * 7 + i * 5) % 40)) * MIN,
      seed: 1000 + i * 31 + k,
      radius: 0.16 + ((k * 13 + i * 7) % 10) * 0.012,
      ripeness: k % 4 === 3 ? 0.55 : 1,
      completed: k % 4 !== 3,
      reason: k % 4 === 3 ? 'stopped' : 'done',
    }));
  }
}
useJars.setState({ loaded: true, days: shot === 'empty' ? {} : shot === 'shelf' ? week : { [dayKey(now)]: sessions } });

const setMs = 25 * MIN;
const banked = shot === 'ripening' ? setMs * 0.86 : setMs - (18 * MIN + 42 * SEC);
useFocus.setState({
  status: shot === 'idle' || shot === 'empty' || shot === 'shelf' ? 'idle' : 'running',
  setMs,
  sessionStart: now - banked,
  startedAt: now,
  banked,
  lastSeen: now,
  seed: 7,
  speed: 0,
  debug: false,
  pendingHarvest: null,
  notice: null,
});

function Parts() {
  // Close-ups of single models under the scene's lights, for shaping them.
  const leaf = leafGeometry({ base: [0, 0, 0], tip: [0.5, -0.05, 0.05], roll: 0.9, size: 1, seed: 61 });
  return (
    <Canvas camera={{ fov: 26, position: [0.35, 0.5, 2.2] }} gl={{ antialias: true }} onCreated={({ camera }) => camera.lookAt(0.35, 0.05, 0)}>
      <color attach="background" args={['#1a1817']} />
      <Lights shadows={false} />
      <mesh geometry={leaf} material={plantMat} position={[-0.25, 0.25, 0]} />
      <mesh geometry={leaf} material={plantMat} position={[0.4, 0.25, 0]} rotation={[0, Math.PI, 0]} />
      <TomatoMesh seed={7} radius={0.22} ripeness={0.6} position={[0.15, -0.2, 0]} />
      <TomatoMesh seed={101} radius={0.22} ripeness={1} position={[0.7, -0.2, 0]} />
      <mesh geometry={flowerGeometry(9, 1)} material={flowerMat} position={[0.95, 0.3, 0]} scale={2} />
    </Canvas>
  );
}

createRoot(document.getElementById('root')!).render(
  <div style={{ width: W, height: H, position: 'relative', overflow: 'hidden', containerType: 'inline-size' }}>
    {shot === 'parts' ? <Parts /> : <Tomato />}
  </div>,
);
