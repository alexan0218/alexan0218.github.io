import { useFrame, type ThreeEvent } from '@react-three/fiber';
import {
  ConvexHullCollider,
  CuboidCollider,
  CylinderCollider,
  RigidBody,
  useBeforePhysicsStep,
  type CollisionEnterPayload,
  type RapierRigidBody,
} from '@react-three/rapier';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { rng, type Session } from '../model';
import { knock, plop, pop } from '../sound';
import { corkGeometry, JAR, jarGeometry, jarInnerRadius, tomatoHull } from './lowpoly';
import { blobMat, corkMat, glassBack, glassFront, useGlassEnvironment } from './materials';
import { wake } from './pace';
import { TomatoMesh } from './TomatoMesh';

const CENTER = new THREE.Vector3(0, JAR.center, 0);
const UP = new THREE.Quaternion();
const MAX_SPIN = 7; // rad/s, keeps the walls from outrunning the tomatoes
const CORK_Y = JAR.lipY - 0.18;
/** Where the first tomatoes in a jar drop (radians from the front). */
const FRONT = [0.75, -0.8, -1.6, 1.4, 0.1, -2.6, 2.5];

// ---------- colliders ----------

interface Seg {
  pos: [number, number, number];
  rot: [number, number, number, number];
  half: [number, number, number];
}

/** Thin boxes laid along the inner profile of the jar (walls, shoulder, neck), facing inward. */
function ringSegments(): Seg[] {
  const segs: Seg[] = [];
  const N = 28;
  const T = 0.045; // half thickness
  const s0 = JAR.shoulderStart;
  const step = (JAR.neckY - s0) / 3;
  const rings: [number, number][] = [
    [JAR.floor, s0],
    [s0, s0 + step],
    [s0 + step, s0 + step * 2],
    [s0 + step * 2, JAR.neckY],
    [JAR.neckY, JAR.lipY],
  ];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (const [y0, y1] of rings) {
    const r0 = jarInnerRadius(y0 + 1e-4);
    const r1 = jarInnerRadius(y1 - 1e-4);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const radial = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const around = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      const p0 = radial.clone().multiplyScalar(r0).setY(y0);
      const p1 = radial.clone().multiplyScalar(r1).setY(y1);
      const along = p1.clone().sub(p0);
      const len = along.length();
      along.normalize();
      const out = new THREE.Vector3().crossVectors(along, around).normalize();
      if (out.dot(radial) < 0) out.negate();
      const mid = p0.clone().add(p1).multiplyScalar(0.5).addScaledVector(out, T);
      const rm = (r0 + r1) / 2 + T;
      m.makeBasis(around, along, out);
      q.setFromRotationMatrix(m);
      segs.push({ pos: mid.toArray() as Seg['pos'], rot: q.toArray() as Seg['rot'], half: [((Math.PI * rm) / N) * 1.25, len / 2 + 0.01, T] });
    }
  }
  return segs;
}

const JarColliders = memo(function JarColliders() {
  const segs = useMemo(ringSegments, []);
  return (
    <>
      <CylinderCollider args={[0.05, JAR.bodyR]} position={[0, JAR.floor - 0.05, 0]} friction={0.9} />
      {segs.map((s, i) => (
        <CuboidCollider key={i} args={s.half} position={s.pos} quaternion={s.rot} friction={0.6} restitution={0.1} />
      ))}
      {/* the cork keeps everything inside */}
      <CylinderCollider args={[0.09, JAR.neckInner + 0.02]} position={[0, JAR.lipY - 0.06, 0]} />
    </>
  );
});

// ---------- visuals ----------

/** Faceted glass: inner faces first, then the outer ones over whatever is inside. */
export function JarGlass() {
  useGlassEnvironment();
  const geo = jarGeometry();
  return (
    <>
      <mesh geometry={geo} material={glassBack} renderOrder={1} />
      <mesh geometry={geo} material={glassFront} renderOrder={3} />
    </>
  );
}

export function Cork(props: { position?: [number, number, number] }) {
  return <mesh geometry={corkGeometry()} material={corkMat} castShadow receiveShadow position={props.position ?? [0, CORK_Y, 0]} />;
}

// ---------- tomatoes in the jar ----------

interface Resting {
  session: Session;
  spawn: [number, number, number];
  vel?: [number, number, number];
}

type Kind = { kind: 'jar' } | { kind: 'fruit'; r: number };

/** The jar's motion, so a knock can tell how hard the glass met a tomato. */
interface JarMotion {
  v: THREE.Vector3;
  w: THREE.Vector3;
  center: THREE.Vector3;
}

const TomatoBody = memo(function TomatoBody({ r, register, motion }: { r: Resting; register: (id: string, b: RapierRigidBody | null) => void; motion: JarMotion }) {
  const hull = useMemo(() => tomatoHull(r.session.seed, r.session.radius), [r.session.seed, r.session.radius]);
  // Dropped upright-ish; a low center of mass (like a real tomato's flat bottom) makes them settle that way,
  // crowns up, until a shake tumbles them.
  const rot = useMemo(() => {
    const g = rng(r.session.seed ^ 77);
    return [(g() - 0.5) * 0.3, g() * Math.PI * 2, (g() - 0.5) * 0.3] as [number, number, number];
  }, [r.session.seed]);
  const mass = useMemo(() => {
    const R = r.session.radius;
    const m = (4 / 3) * Math.PI * R ** 3;
    const I = 0.4 * m * R * R;
    return { mass: m, centerOfMass: { x: 0, y: -0.38 * R, z: 0 }, principalAngularInertia: { x: I, y: I, z: I }, angularInertiaLocalFrame: { x: 0, y: 0, z: 0, w: 1 } };
  }, [r.session.radius]);
  const onHit = ({ target, other }: CollisionEnterPayload) => {
    const me = target.rigidBody;
    const them = other.rigidBody;
    if (!me || !them) return;
    const kind = them.userData as Kind | undefined;
    const p = me.translation();
    const v = me.linvel();
    const mine = new THREE.Vector3(v.x, v.y, v.z);
    if (kind?.kind === 'jar') {
      // Velocity of the glass where the tomato is.
      const at = new THREE.Vector3(p.x, p.y, p.z).sub(motion.center);
      const glass = motion.v.clone().add(motion.w.clone().cross(at));
      knock('glass', mine.sub(glass).length(), r.session.radius);
    } else if (kind?.kind === 'fruit' && me.handle < them.handle) {
      const o = them.linvel();
      knock('fruit', mine.sub(new THREE.Vector3(o.x, o.y, o.z)).length(), Math.max(r.session.radius, kind.r));
    }
    wake(1500);
  };
  return (
    <RigidBody
      ref={(b) => register(r.session.id, b)}
      colliders={false}
      position={r.spawn}
      rotation={rot}
      linearVelocity={r.vel}
      userData={{ kind: 'fruit', r: r.session.radius } satisfies Kind}
      onCollisionEnter={onHit}
      ccd
      linearDamping={0.15}
      angularDamping={0.6}
      canSleep
    >
      <ConvexHullCollider args={[hull]} massProperties={mass} friction={0.85} restitution={0.22} />
      <TomatoMesh seed={r.session.seed} radius={r.session.radius} ripeness={r.session.ripeness} />
    </RigidBody>
  );
});

// ---------- harvest animation ----------

export interface HarvestJob {
  session: Session;
  /** Where the fruit starts (world), i.e. on the vine. */
  from: THREE.Vector3;
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/**
 * Snip → cork pops → arc over the mouth → squeeze through the neck (squash radially, stretch
 * vertically, roughly keeping volume) → spring back once inside → hand off to physics.
 */
function Harvest({ job, base, pileTop, onLand, onCork, onDone }: { job: HarvestJob; base: THREE.Vector3; pileTop: number; onLand: (pos: THREE.Vector3) => void; onCork: (lift: number) => void; onDone: () => void }) {
  const g = useRef<THREE.Group>(null);
  const t0 = useRef<number | null>(null);
  const scale = useRef({ s: new THREE.Vector3(1, 1, 1), v: new THREE.Vector3() });
  const landed = useRef(false);
  const popped = useRef(false);
  const R = job.session.radius;
  const start = useMemo(() => job.from.clone().sub(base), [job.from, base]);
  const above = useMemo(() => new THREE.Vector3(0, JAR.lipY + R * 1.1 + 0.22, 0), [R]);
  const ctrl = useMemo(() => new THREE.Vector3((start.x + above.x) / 2, Math.max(start.y, above.y) + 0.35, 0.15), [start, above]);
  const handY = useMemo(() => Math.max(JAR.floor + R + 0.02, Math.min(JAR.shoulderStart - R * 1.05, pileTop + R + 0.05)), [R, pileTop]);
  const FLY = 1.0;
  const DROP = 1.5;
  const slow = useMemo(() => Number(/[?&]slowmo=(\d+(?:\.\d+)?)/.exec(location.search)?.[1] ?? 1), []);
  const tmp = new THREE.Vector3();

  useFrame(({ clock }, dt) => {
    if (!g.current) return;
    wake(600);
    t0.current ??= clock.elapsedTime;
    const t = (clock.elapsedTime - t0.current) / slow;
    // cork: pops at 0.15s, returns after the fruit is through
    if (t > 0.15 && !popped.current) {
      popped.current = true;
      pop();
    }
    let pos: THREE.Vector3;
    let target = new THREE.Vector3(1, 1, 1);
    if (t < FLY) {
      const u = easeInOut(t / FLY);
      pos = tmp.set(0, 0, 0).addScaledVector(start, (1 - u) ** 2).addScaledVector(ctrl, 2 * (1 - u) * u).addScaledVector(above, u * u);
      g.current.rotation.set(0, u * 1.2, 0);
      onCork(Math.min(1, Math.max(0, (t - 0.15) / 0.25)));
    } else {
      const u = Math.min(1, (t - FLY) / DROP);
      const e = easeInOut(u);
      const y = above.y + (handY - above.y) * e;
      pos = tmp.set(0, y, 0);
      // Squeeze: fit within the narrowest inner radius over the fruit's height.
      let sx = 1;
      for (let k = 0; k < 3; k++) {
        const sy = Math.min(2.6, 1 / (sx * sx));
        let minR = Infinity;
        for (let j = -4; j <= 4; j++) {
          const yy = y + (j / 4) * R * sy * 0.9;
          if (yy > JAR.lipY + 0.02 || yy < JAR.floor) continue;
          minR = Math.min(minR, jarInnerRadius(yy));
        }
        sx = minR === Infinity ? 1 : Math.min(1, (minR * 0.96) / R);
      }
      target = new THREE.Vector3(sx, Math.min(2.6, 1 / (sx * sx)), sx);
      // Cork goes back once the fruit is below the neck.
      const passed = y + R < JAR.neckY;
      onCork(passed ? Math.max(0, 1 - (t - FLY - DROP * 0.55) / 0.35) : 1);
      if (u >= 1 && !landed.current) {
        landed.current = true;
        plop();
        onLand(pos.clone().add(base));
      }
      if (u >= 1 && t > FLY + DROP + 0.4) onDone();
    }
    // Underdamped spring on scale: jelly overshoot as it pops back out.
    const sc = scale.current;
    const k = 260;
    const c = 11;
    const acc = target.clone().sub(sc.s).multiplyScalar(k).addScaledVector(sc.v, -c);
    sc.v.addScaledVector(acc, Math.min(dt, 1 / 30));
    sc.s.addScaledVector(sc.v, Math.min(dt, 1 / 30));
    g.current.position.copy(pos);
    g.current.scale.copy(sc.s);
    g.current.visible = !landed.current;
  });

  return (
    <group ref={g} position={start}>
      <TomatoMesh seed={job.session.seed} radius={R} ripeness={job.session.ripeness} />
    </group>
  );
}

// ---------- the jar ----------

export interface JarHandle {
  bodies: () => { id: string; local: [number, number, number] }[];
}

export function Jar({
  base,
  sessions,
  harvest,
  interactive,
  tilt,
  onHarvested,
  onHarvestStart,
  onInteract,
}: {
  base: THREE.Vector3;
  sessions: Session[];
  harvest: HarvestJob | null;
  interactive: boolean;
  tilt: { beta: number; gamma: number } | null;
  onHarvested?: (id: string) => void;
  onHarvestStart?: () => void;
  onInteract?: () => void;
}) {
  const body = useRef<RapierRigidBody>(null);
  const cork = useRef<THREE.Mesh>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const corkLift = useRef(0);
  const st = useRef({
    q: new THREE.Quaternion(),
    qT: new THREE.Quaternion(),
    off: new THREE.Vector3(),
    offT: new THREE.Vector3(),
    base: base.clone(),
    drag: null as null | { x: number; y: number; q: THREE.Quaternion },
    prevP: null as THREE.Vector3 | null,
    prevQ: new THREE.Quaternion(),
  });
  const motion = useRef<JarMotion>({ v: new THREE.Vector3(), w: new THREE.Vector3(), center: new THREE.Vector3() }).current;
  const bodies = useRef(new Map<string, RapierRigidBody>());
  const register = useMemo(() => (id: string, b: RapierRigidBody | null) => (b ? bodies.current.set(id, b) : bodies.current.delete(id)), []);

  // Tomatoes resting in the jar. New ones (on mount, or another day's jar) drop in one by one;
  // a harvested tomato is added by the harvest animation itself.
  const [resting, setResting] = useState<Resting[]>([]);
  const [settled, setSettled] = useState(false);
  const known = useRef(new Set<string>());
  const sessionKey = sessions.map((s) => s.id).join(',');
  useEffect(() => {
    const knownIds = known.current;
    const ids = new Set(sessions.map((s) => s.id));
    setResting((cur) => cur.filter((r) => ids.has(r.session.id) || r.session.id === harvest?.session.id));
    for (const id of [...known.current]) if (!ids.has(id) && id !== harvest?.session.id) known.current.delete(id);
    const list = sessions.filter((s) => !known.current.has(s.id));
    wake(2500);
    if (!list.length) {
      setSettled(true);
      return;
    }
    setSettled(false);
    list.forEach((s) => known.current.add(s.id));
    let i = 0;
    const r = rng(list.length * 9973 + (list[0]?.seed ?? 0));
    const timer = setInterval(() => {
      const s = list[i++];
      wake(2500);
      if (!s) {
        clearInterval(timer);
        setTimeout(() => setSettled(true), 500);
        return;
      }
      const R = s.radius;
      // The first few land toward the front, left and right, so the jar doesn't hide them behind each other.
      const k = known.current.size - list.length + i - 1;
      const ang = Math.PI / 2 + (FRONT[k] ?? (r() - 0.5) * Math.PI * 2);
      const rad = (0.55 + r() * 0.35) * Math.max(0, JAR.innerR - R - 0.04);
      const local = new THREE.Vector3(Math.cos(ang) * rad, Math.min(1.25, JAR.shoulderStart - R - 0.05), Math.sin(ang) * rad);
      const world = local.applyQuaternion(st.current.q).add(st.current.base).add(st.current.off);
      setResting((cur) => [...cur.filter((x) => x.session.id !== s.id), { session: s, spawn: world.toArray() as [number, number, number], vel: [0, -1, 0] }]);
    }, 90);
    return () => {
      clearInterval(timer);
      list.slice(i).forEach((s) => knownIds.delete(s.id));
    };
  }, [sessionKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Harvest runs once the jar is upright and the existing tomatoes have settled.
  const [job, setJob] = useState<HarvestJob | null>(null);
  useEffect(() => {
    if (!harvest || !settled) return;
    st.current.qT.copy(UP);
    st.current.offT.set(0, 0, 0);
    const t = setTimeout(() => {
      setJob(harvest);
      onHarvestStart?.();
    }, 350);
    return () => clearTimeout(t);
  }, [harvest, settled]); // eslint-disable-line react-hooks/exhaustive-deps

  const pileTop = useMemo(() => {
    // Rough fill height from tomato volume (packing ~0.58).
    const v = resting.reduce((a, r) => a + (4 / 3) * Math.PI * r.session.radius ** 3 * 0.85, 0);
    return JAR.floor + v / (Math.PI * JAR.innerR ** 2 * 0.58);
  }, [resting]);

  const canDrag = interactive && !job && settled;

  // Kinematic pose: spring toward the drag/tilt target, rotating about the jar's middle.
  useBeforePhysicsStep((world) => {
    const b = body.current;
    if (!b) return;
    const s = st.current;
    const dt = world.timestep || 1 / 60;
    s.base.lerp(base, 0.08);
    if (!s.drag) {
      if (canDrag && tilt) {
        const e = new THREE.Euler(THREE.MathUtils.clamp(tilt.beta, -1.3, 1.3), 0, THREE.MathUtils.clamp(-tilt.gamma, -1.3, 1.3));
        s.qT.setFromEuler(e);
        wake(300);
      } else s.qT.copy(UP);
      s.offT.set(0, 0, 0);
    }
    // Keep the jar out of the plant: it may tip far to the right or toward you, but only a little to the left.
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(s.qT);
    const lean = Math.acos(THREE.MathUtils.clamp(up.y, -1, 1));
    const flat = Math.hypot(up.x, up.z);
    const maxLean = 1.15 - 0.6 * (flat > 1e-4 ? Math.max(0, -up.x / flat) : 0);
    if (lean > maxLean) s.qT.copy(UP.clone().slerp(s.qT, maxLean / lean));
    s.offT.x = Math.max(-0.08, s.offT.x);
    const k = s.drag ? 16 : 5;
    const angle = s.q.angleTo(s.qT);
    const alpha = angle > 1e-5 ? Math.min(1 - Math.exp(-k * dt), (MAX_SPIN * dt) / angle) : 1;
    s.q.slerp(s.qT, alpha);
    s.off.lerp(s.offT, 1 - Math.exp(-k * dt));
    const p = s.base.clone().add(s.off).add(CENTER).sub(CENTER.clone().applyQuaternion(s.q));
    // Track the jar's motion for knocks.
    const c = s.base.clone().add(s.off).add(CENTER);
    if (s.prevP) {
      motion.v.copy(c).sub(s.prevP).divideScalar(dt);
      const dq = s.q.clone().multiply(s.prevQ.clone().invert());
      const ang = 2 * Math.acos(Math.min(1, Math.abs(dq.w)));
      const axis = new THREE.Vector3(dq.x, dq.y, dq.z);
      motion.w.copy(axis.lengthSq() > 1e-12 ? axis.normalize().multiplyScalar((Math.sign(dq.w) || 1) * (ang / dt)) : axis.set(0, 0, 0));
    }
    motion.center.copy(c);
    s.prevP = c;
    s.prevQ.copy(s.q);
    if (angle > 0.002 || s.off.lengthSq() > 1e-5) wake(800);
    b.setNextKinematicTranslation(p);
    b.setNextKinematicRotation(s.q);
  });

  useFrame(() => {
    if (cork.current) {
      const l = corkLift.current;
      cork.current.position.set(l * 0.32, CORK_Y + l * 0.55 + Math.sin(l * Math.PI) * 0.15, 0);
      cork.current.rotation.set(0, 0, -l * 0.9);
    }
    // The soft shadow stays on the table under the jar's middle, fainter as it lifts.
    const b = body.current;
    if (shadow.current && b) {
      const t = b.translation();
      const r = b.rotation();
      const c = CENTER.clone().applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w)).add(new THREE.Vector3(t.x, t.y, t.z));
      shadow.current.position.set(c.x + 0.06, 0.004, c.z - 0.05);
      const lift = Math.max(0, t.y);
      (shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.24 * Math.max(0, 1 - lift * 2.5);
    }
  });

  // Debug hook for tests: tomato positions in the jar's local frame.
  useEffect(() => {
    if (!/[?&]debug=1/.test(location.search)) return;
    const w = window as unknown as { __tomatoJar?: JarHandle };
    w.__tomatoJar = {
      bodies: () => {
        const b = body.current;
        if (!b) return [];
        const t = b.translation();
        const r = b.rotation();
        const inv = new THREE.Quaternion(r.x, r.y, r.z, r.w).invert();
        return [...bodies.current.entries()].map(([id, tb]) => {
          const p = tb.translation();
          const local = new THREE.Vector3(p.x - t.x, p.y - t.y, p.z - t.z).applyQuaternion(inv);
          return { id, local: local.toArray() as [number, number, number] };
        });
      },
    };
    return () => {
      delete w.__tomatoJar;
    };
  }, []);

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    if (!canDrag) return;
    e.stopPropagation();
    (e.target as unknown as Element).setPointerCapture?.(e.pointerId);
    st.current.drag = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, q: st.current.q.clone() };
    wake(1500);
    onInteract?.();
  };
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const d = st.current.drag;
    if (!d) return;
    const dx = e.nativeEvent.clientX - d.x;
    const dy = e.nativeEvent.clientY - d.y;
    const len = Math.hypot(dx, dy);
    if (len > 0.5) {
      // Drag sideways to tip left/right, up/down to tip toward/away from you.
      const axis = new THREE.Vector3(dy, 0, -dx).normalize();
      st.current.qT.setFromAxisAngle(axis, len * 0.009).multiply(d.q);
    }
    st.current.offT.set(dx * 0.0022, -dy * 0.0022, 0).clampLength(0, 0.4);
    wake(1500);
  };
  const onUp = (e: ThreeEvent<PointerEvent>) => {
    if (!st.current.drag) return;
    (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
    st.current.drag = null;
    wake(2500);
  };

  const shadowMat = useMemo(() => blobMat(0.24), []);

  return (
    <>
      <RigidBody ref={body} type="kinematicPosition" colliders={false} position={base.toArray()} userData={{ kind: 'jar' } satisfies Kind}>
        <JarColliders />
        <JarGlass />
        <mesh ref={cork} geometry={corkGeometry()} material={corkMat} castShadow receiveShadow position={[0, CORK_Y, 0]} />
        {/* generous invisible grab area */}
        <mesh
          position={[0, 1.05, 0]}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onPointerOver={() => canDrag && (document.body.style.cursor = 'grab')}
          onPointerOut={() => (document.body.style.cursor = '')}
        >
          <cylinderGeometry args={[0.85, 0.85, 2.5, 16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </RigidBody>
      <mesh ref={shadow} material={shadowMat} rotation={[-Math.PI / 2, 0, 0]} position={[base.x, 0.004, base.z]} scale={[1.5, 1.35, 1]} renderOrder={0}>
        <planeGeometry />
      </mesh>
      {resting.map((r) => (
        <TomatoBody key={r.session.id} r={r} register={register} motion={motion} />
      ))}
      {job && (
        <group position={st.current.base.toArray()}>
          <Harvest
            key={job.session.id}
            job={job}
            base={st.current.base}
            pileTop={pileTop}
            onCork={(l) => (corkLift.current = l)}
            onLand={(p) => {
              known.current.add(job.session.id);
              setResting((cur) => [...cur.filter((x) => x.session.id !== job.session.id), { session: job.session, spawn: p.toArray() as [number, number, number], vel: [0, -1.2, 0] }]);
            }}
            onDone={() => {
              corkLift.current = 0;
              setJob(null);
              onHarvested?.(job.session.id);
            }}
          />
        </group>
      )}
    </>
  );
}
