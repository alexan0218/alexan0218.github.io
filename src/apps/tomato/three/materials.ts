import * as THREE from 'three';
import { rng, skinColor } from '../model';

/** Shared materials. Faces carry their own colors (vertex colors); materials set how they take the light. */

const flat = (roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0, ...extra });

export const potMat = flat(0.82);
export const soilMat = flat(1);
export const woodMat = flat(0.66);
/**
 * Leaves and petals are thin: light coming through from behind lights their back faces too (a cheap
 * translucency: the diffuse term uses |N·L| instead of max(N·L, 0)).
 */
function translucent(m: THREE.MeshStandardMaterial, amount: number) {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_physical_pars_fragment>',
      THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
        `float dotNLraw = dot( geometryNormal, directLight.direction );
        float dotNL = dotNLraw > 0.0 ? dotNLraw : -dotNLraw * ${amount.toFixed(2)};`,
      ),
    );
  };
  m.customProgramCacheKey = () => `translucent-${amount}`;
  return m;
}
export const plantMat = translucent(flat(0.68, { side: THREE.DoubleSide }), 0.6);
export const flowerMat = translucent(flat(0.55, { side: THREE.DoubleSide }), 0.7);
export const corkMat = flat(0.92);

const skins = new Map<number, THREE.MeshPhysicalMaterial>();
/** Waxy tomato skin. Shared per ripeness step, so a jar of ripe tomatoes is one material. */
export function skinMaterial(ripeness: number): THREE.MeshPhysicalMaterial {
  const key = Math.round(ripeness * 40);
  let m = skins.get(key);
  if (!m) {
    const [r, g, b] = skinColor(key / 40);
    m = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace),
      vertexColors: true,
      roughness: 0.5,
      metalness: 0,
      clearcoat: 0.2,
      clearcoatRoughness: 0.4,
    });
    skins.set(key, m);
  }
  return m;
}

/**
 * Clear glass without a second render pass. Light passing through is premultiplied (so reflections stay bright
 * however clear the glass is), and edges turn more reflective and opaque at grazing angles (Fresnel).
 */
function glass(side: THREE.Side, opacity: number, edge: number, shine: number) {
  const m = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    vertexColors: true,
    metalness: 0,
    roughness: 0.04,
    ior: 1.5,
    specularIntensity: 1,
    envMapIntensity: 2.2,
    transparent: true,
    side,
    depthWrite: false,
    // The grade's shadow lift would add to every pixel behind the glass (its output is premultiplied).
    toneMapped: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
      float fres = pow(1.0 - facing, 4.0);
      float alpha = clamp(${opacity.toFixed(3)} + fres * ${edge.toFixed(3)}, 0.0, 1.0);
      vec3 spec = outgoingLight - totalDiffuse;
      // No diffuse: clear glass only reflects (each flat facet catches its own piece of the room), with a faint
      // cool sheen where it turns away.
      // Facets differ a little in how much they reflect (vertex color), so the cut lattice reads.
      float facetK = 0.3 + (vColor.r - 0.6) * 3.5;
      gl_FragColor = vec4(spec * ${shine.toFixed(2)} * facetK * (1.0 + fres * 1.5) + vec3(0.75, 0.78, 0.8) * fres * 0.035, alpha);`,
    );
  };
  m.customProgramCacheKey = () => `glass-${side}-${opacity}-${edge}-${shine}`;
  return m;
}

/**
 * What the glass reflects: a dark room with a scatter of small bright panels (drawn on a canvas, mapped as an
 * equirectangular environment). Against it each flat facet is either lit or dark, which gives the cut-crystal
 * look; a soft overall gray keeps the glass from vanishing.
 */
function glassEnvironment(): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#2a2826');
  sky.addColorStop(0.5, '#141312');
  sky.addColorStop(1, '#0a0908');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  const r = rng(1207);
  const panel = (u: number, v: number, w: number, h: number, k: number, warm = 0) => {
    const g = Math.round(255 * Math.min(1, k));
    ctx.fillStyle = `rgb(${g},${Math.round(g * (1 - warm * 0.08))},${Math.round(g * (1 - warm * 0.2))})`;
    ctx.fillRect((u - w / 2) * W, (v - h / 2) * H, w * W, h * H);
  };
  ctx.filter = 'blur(3px)';
  // u: 0.5 is +x (right), 0.75 is +z (toward the camera); v: 0 is straight up.
  panel(0.66, 0.1, 0.3, 0.08, 1, 1); // the big softbox overhead
  panel(0.53, 0.38, 0.025, 0.36, 1); // a tall window strip on the right
  panel(0.55, 0.27, 0.13, 0.17, 1, 1); // the key light's box, upper right
  panel(0.62, 0.2, 0.06, 0.06, 1, 0.5); // a second, smaller one beside it
  panel(0.86, 0.36, 0.02, 0.3, 0.55); // a dimmer strip on the left
  for (let i = 0; i < 30; i++) panel(0.35 + r() * 0.65, 0.1 + r() * 0.5, 0.012 + r() * 0.05, 0.02 + r() * 0.08, 0.15 + r() * 0.5, r());
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const glassBack = glass(THREE.BackSide, 0.025, 0.12, 0.45);
export const glassFront = glass(THREE.FrontSide, 0.035, 0.22, 1.15);
let glassEnv: THREE.Texture | null = null;
/** Give the glass its own environment (needs a DOM canvas, so done on first use). */
export function useGlassEnvironment() {
  glassEnv ??= glassEnvironment();
  glassBack.envMap = glassFront.envMap = glassEnv;
}

// ---------------- room ----------------

/** Walnut desk top, drawn on a canvas: long grain lines, a few darker streaks, fine noise. */
export function woodTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const r = rng(4021);
  ctx.fillStyle = '#5b4434';
  ctx.fillRect(0, 0, W, H);
  // Broad bands of lighter and darker wood.
  for (let i = 0; i < 26; i++) {
    const y = r() * H;
    const h = 10 + r() * 60;
    ctx.fillStyle = r() > 0.5 ? `rgba(104,76,56,${0.12 + r() * 0.18})` : `rgba(34,22,15,${0.12 + r() * 0.2})`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= W; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.004 + i) * 6);
    for (let x = W; x >= 0; x -= 32) ctx.lineTo(x, y + h + Math.sin(x * 0.005 + i * 2) * 6);
    ctx.fill();
  }
  // Fine grain.
  for (let i = 0; i < 520; i++) {
    const y = r() * H;
    const amp = 1 + r() * 4;
    const f = 0.002 + r() * 0.01;
    const ph = r() * 10;
    ctx.strokeStyle = r() > 0.35 ? `rgba(26,16,10,${0.1 + r() * 0.25})` : `rgba(130,98,72,${0.06 + r() * 0.14})`;
    ctx.lineWidth = 0.6 + r() * 1.6;
    ctx.beginPath();
    const x0 = r() * W * 0.5 - 100;
    const len = 300 + r() * W;
    for (let x = x0; x <= x0 + len; x += 16) {
      const yy = y + Math.sin(x * f + ph) * amp;
      if (x === x0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  const img = ctx.getImageData(0, 0, W, H);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * 10;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Soft round shadow for under an object (alpha in the green channel of a gray canvas). */
let blobTex: THREE.CanvasTexture | null = null;
export function blobTexture(): THREE.CanvasTexture {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.25)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
}

export const blobMat = (opacity: number) =>
  new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: blobTexture(), transparent: true, opacity, depthWrite: false, toneMapped: false });

/** Dark studio wall: a faint warm pool of light behind the objects, falling off to near black. */
export function wallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      center: { value: new THREE.Vector2(0.3, 1.9) },
      radius: { value: new THREE.Vector2(3.0, 2.2) },
      inner: { value: new THREE.Color('#29231f') },
      outer: { value: new THREE.Color('#0f0f0f') },
    },
    vertexShader: `varying vec2 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform vec2 center; uniform vec2 radius; uniform vec3 inner; uniform vec3 outer; varying vec2 vWorld;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 d = (vWorld - center) / radius;
        float k = exp(-dot(d, d));
        vec3 c = mix(outer, inner, k);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
      }`,
    toneMapped: false,
  });
}
