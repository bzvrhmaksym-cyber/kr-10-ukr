import * as THREE from 'three';

// ---------- geometry cache ----------
const geoCache = new Map();
function cached(key, make) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}
export const G = {
  box: (w, h, d) => cached(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)),
  cyl: (rt, rb, h, s = 12) => cached(`c${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s)),
  cone: (r, h, s = 8) => cached(`n${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s)),
  sph: (r, s = 12) => cached(`s${r},${s}`, () => new THREE.SphereGeometry(r, s, Math.max(4, Math.ceil(s * 0.7)))),
  oct: (r) => cached(`o${r}`, () => new THREE.OctahedronGeometry(r)),
  ico: (r, d = 0) => cached(`i${r},${d}`, () => new THREE.IcosahedronGeometry(r, d)),
  dode: (r) => cached(`d${r}`, () => new THREE.DodecahedronGeometry(r)),
  torus: (r, t, rs = 8, ts = 24) => cached(`t${r},${t},${rs},${ts}`, () => new THREE.TorusGeometry(r, t, rs, ts)),
  plane: (w, h) => cached(`p${w},${h}`, () => new THREE.PlaneGeometry(w, h)),
};

// ---------- material cache ----------
const matCache = new Map();
export function M(color, o = {}) {
  const key = color + JSON.stringify(o);
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: o.r ?? 0.8,
      metalness: o.m ?? 0.05,
      flatShading: o.flat ?? true,
      emissive: o.e ?? 0x000000,
      emissiveIntensity: o.ei ?? 1,
      transparent: o.t ?? false,
      opacity: o.o ?? 1,
      side: o.side ?? THREE.FrontSide,
    });
    matCache.set(key, m);
  }
  return m;
}
export function glow(color, intensity = 1.6, o = {}) {
  // emissive material for bloom (per call: not cached so it can animate)
  return new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: intensity, roughness: 0.3, metalness: 0,
    flatShading: true, transparent: o.t ?? false, opacity: o.o ?? 1,
  });
}
export function basic(color, o = {}) {
  return new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: o.o ?? 1,
    blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: false, side: o.side ?? THREE.FrontSide, depthTest: o.depthTest ?? true,
  });
}

export function mk(geo, mat, parent, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

// ---------- rng / noise ----------
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function noise2(x, z) {
  return (Math.sin(x * 0.21 + Math.cos(z * 0.17) * 1.7) + Math.sin(z * 0.19 - x * 0.13) +
    Math.sin((x + z) * 0.071) * 1.6 + Math.sin(x * 0.043 - z * 0.057) * 2) / 5.6;
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function angleLerp(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * t;
}
