import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { G, M, mk, glow, basic, mulberry, noise2, clamp, lerp, smooth, angleLerp } from './util.js';
import { buildTower, buildCastle, buildPortal, ENEMY_DEFS, animateEnemy } from './models.js';
import { THEMES, MAPS, TOWERS, towerStats, genWave, hpMul, GW, GH, T } from './data.js';
import { Sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const gx2x = (gx) => (gx - GW / 2 + 0.5) * T;
const gy2z = (gy) => (gy - GH / 2 + 0.5) * T;
const x2gx = (x) => Math.floor(x / T + GW / 2);
const z2gy = (z) => Math.floor(z / T + GH / 2);
const V3 = THREE.Vector3;

// ============================== renderer ==============================
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 600);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.4, 0.65, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// lights
const hemi = new THREE.HemisphereLight(0xbfdcff, 0x4a6a35, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
sun.position.set(-22, 38, 16);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 22, bottom: -22, near: 5, far: 110 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
scene.add(sun); scene.add(sun.target);

// sky dome
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, sunDir: { value: new V3(-0.4, 0.6, 0.3).normalize() }, sunCol: { value: new THREE.Color() } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 bot; uniform vec3 sunDir; uniform vec3 sunCol;
    void main(){ float h = clamp(vP.y*1.6+0.12,0.0,1.0); vec3 c = mix(bot, top, pow(h,0.8));
      float s = max(dot(normalize(vP), sunDir),0.0); c += sunCol*(pow(s,40.0)*0.8 + pow(s,6.0)*0.18);
      gl_FragColor = vec4(c,1.0); }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), skyMat);
sky.renderOrder = -10; scene.add(sky);

// ============================== audio ==============================
const sfx = new Sfx();

// ============================== state ==============================
const save = (() => {
  try { return Object.assign({ stars: [0, 0, 0], best: 0 }, JSON.parse(localStorage.getItem('castleDefense.v1') || '{}')); }
  catch { return { stars: [0, 0, 0], best: 0 }; }
})();
const persist = () => { try { localStorage.setItem('castleDefense.v1', JSON.stringify(save)); } catch { } };

const S = {
  mode: 'menu', // menu | play | over
  mapIdx: 0, endless: false, map: null, theme: null,
  gold: 0, lives: 0, maxLives: 0, wave: 0, totalWaves: 0,
  speed: 1, paused: false, auto: false, autoT: 0,
  queue: [], waveT: 0, waveActive: false, waveBonusPaid: true,
  tiles: [], towers: [], enemies: [], projs: [], fx: [],
  placing: null, selected: null, ability: null, hoverTile: null, hoverWorld: new V3(),
  time: 0, shake: 0, kills: 0, leaked: 0,
  cd: { meteor: 0, freeze: 0 },
  path: null,
};
const world = new THREE.Group(); scene.add(world);
let castle = null, portal = null, ambient = null;
const dynamic = new THREE.Group(); scene.add(dynamic); // towers, enemies, projectiles live here

// ============================== particles ==============================
const PN = 1400;
const pGeo = G.ico(0.5, 0);
const pMat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
const pMesh = new THREE.InstancedMesh(pGeo, pMat, PN);
pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
pMesh.setColorAt(0, new THREE.Color(1, 1, 1));
pMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
pMesh.frustumCulled = false;
scene.add(pMesh);
const P = {
  pos: new Float32Array(PN * 3), vel: new Float32Array(PN * 3), life: new Float32Array(PN), max: new Float32Array(PN),
  s0: new Float32Array(PN), s1: new Float32Array(PN), col: new Float32Array(PN * 3), grav: new Float32Array(PN), drag: new Float32Array(PN),
  next: 0,
};
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V3(), _p = new V3(), _c = new THREE.Color();
const ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
for (let i = 0; i < PN; i++) pMesh.setMatrixAt(i, ZERO_M);
function emit(pos, n, o = {}) {
  const col = new THREE.Color(o.color ?? 0xffffff);
  for (let k = 0; k < n; k++) {
    const i = P.next; P.next = (P.next + 1) % PN;
    const sp = (o.speed ?? 3) * (0.35 + Math.random() * 0.65);
    let dx = Math.random() * 2 - 1, dy = Math.random() * 2 - 1, dz = Math.random() * 2 - 1;
    const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    if (o.up) dy = Math.abs(dy) * o.up + 0.2;
    if (o.flat) dy *= 0.2;
    const sx = o.spread ?? 0;
    P.pos[i * 3] = pos.x + (Math.random() - 0.5) * sx; P.pos[i * 3 + 1] = pos.y + (Math.random() - 0.5) * sx * 0.5; P.pos[i * 3 + 2] = pos.z + (Math.random() - 0.5) * sx;
    P.vel[i * 3] = dx * sp + (o.vx ?? 0); P.vel[i * 3 + 1] = dy * sp + (o.vy ?? 0); P.vel[i * 3 + 2] = dz * sp + (o.vz ?? 0);
    P.life[i] = P.max[i] = (o.life ?? 0.6) * (0.6 + Math.random() * 0.6);
    P.s0[i] = (o.size ?? 0.2) * (0.7 + Math.random() * 0.6); P.s1[i] = (o.size1 ?? 0) * P.s0[i] / Math.max(0.0001, (o.size ?? 0.2));
    const br = o.bright ?? 1.4;
    P.col[i * 3] = col.r * br; P.col[i * 3 + 1] = col.g * br; P.col[i * 3 + 2] = col.b * br;
    P.grav[i] = o.grav ?? 0; P.drag[i] = o.drag ?? 1.5;
  }
}
function updateParticles(dt) {
  for (let i = 0; i < PN; i++) {
    if (P.life[i] <= 0) continue;
    P.life[i] -= dt;
    if (P.life[i] <= 0) { pMesh.setMatrixAt(i, ZERO_M); continue; }
    const k = 1 - Math.min(1, P.drag[i] * dt);
    P.vel[i * 3] *= k; P.vel[i * 3 + 1] = P.vel[i * 3 + 1] * k - P.grav[i] * dt; P.vel[i * 3 + 2] *= k;
    P.pos[i * 3] += P.vel[i * 3] * dt; P.pos[i * 3 + 1] += P.vel[i * 3 + 1] * dt; P.pos[i * 3 + 2] += P.vel[i * 3 + 2] * dt;
    const t = P.life[i] / P.max[i];
    const sz = lerp(P.s1[i], P.s0[i], t);
    _p.set(P.pos[i * 3], P.pos[i * 3 + 1], P.pos[i * 3 + 2]); _s.setScalar(sz);
    _m.compose(_p, _q, _s); pMesh.setMatrixAt(i, _m);
    const f = Math.pow(t, 0.6);
    _c.setRGB(P.col[i * 3] * f, P.col[i * 3 + 1] * f, P.col[i * 3 + 2] * f); pMesh.setColorAt(i, _c);
  }
  pMesh.instanceMatrix.needsUpdate = true; pMesh.instanceColor.needsUpdate = true;
}

// ============================== effects helpers ==============================
function ring(pos, r0, r1, life, color, o = {}) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48), basic(color, { add: true, o: o.o ?? 0.9, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.copy(pos); m.position.y = o.y ?? 0.15; m.scale.setScalar(r0);
  dynamic.add(m);
  S.fx.push({ t: 0, life, update(dt) { this.t += dt; const k = this.t / life; const e = 1 - Math.pow(1 - k, 2); m.scale.setScalar(lerp(r0, r1, e)); m.material.opacity = (o.o ?? 0.9) * (1 - k); if (k >= 1) { dynamic.remove(m); m.geometry.dispose(); m.material.dispose(); return false; } return true; } });
}
function segMesh(a, b, mat, r = 0.05) {
  const m = new THREE.Mesh(G.cyl(r, r, 1, 5), mat);
  const d = new V3().subVectors(b, a); const len = d.length() || 0.001;
  m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, len, 1);
  m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
  return m;
}
function bolt(a, b, color = 0xc9a8ff, life = 0.28, width = 0.06) {
  const grp = new THREE.Group(); const mat = basic(color, { add: true, o: 1 });
  const n = 9; let prev = a.clone(); const dir = new V3().subVectors(b, a);
  const perp1 = new V3(-dir.z, 0, dir.x).normalize(); const perp2 = new V3(0, 1, 0);
  for (let i = 1; i <= n; i++) {
    const t = i / n; const pt = new V3().copy(a).addScaledVector(dir, t);
    if (i < n) { const amp = 0.45 * Math.sin(Math.PI * t) + 0.1; pt.addScaledVector(perp1, (Math.random() - 0.5) * 2 * amp).addScaledVector(perp2, (Math.random() - 0.5) * 2 * amp); }
    grp.add(segMesh(prev, pt, mat, width)); prev = pt;
  }
  dynamic.add(grp);
  S.fx.push({ t: 0, update(dt) { this.t += dt; const k = this.t / life; mat.opacity = 1 - k; grp.scale.set(1, 1, 1); if (k >= 1) { dynamic.remove(grp); grp.children.forEach(c => c.geometry && 0); mat.dispose(); return false; } return true; } });
}
function popText(pos, text, cls = '') {
  const el = document.createElement('div');
  el.className = 'pop ' + cls; el.textContent = text;
  const v = pos.clone().project(camera);
  el.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + 'px';
  el.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px';
  if (v.z > 1) return;
  $('pops').appendChild(el);
  setTimeout(() => el.remove(), 900);
}
let popCount = 0;
function shake(a) { S.shake = Math.min(1.2, S.shake + a); }

// ============================== world building ==============================
function clearGroup(g) {
  while (g.children.length) {
    const c = g.children[0]; g.remove(c);
    c.traverse?.((o) => { if (o.isInstancedMesh) o.dispose(); });
  }
}

function terrainH(x, z) {
  const dx = Math.max(0, Math.abs(x) - 34), dz = Math.max(0, Math.abs(z) - 17);
  const d = Math.hypot(dx, dz);
  const n = noise2(x * 1.3, z * 1.3);
  return -0.62 + smooth(0, 34, d) * (10 + 9 * n) + (n * 0.5 + 0.2) * smooth(0, 8, d);
}

function buildWorld(mapIdx) {
  clearGroup(world);
  const map = MAPS[mapIdx], th = THEMES[map.theme];
  S.map = map; S.theme = th;
  const rnd = mulberry(1234 + mapIdx * 77);
  // atmosphere
  scene.fog = new THREE.Fog(th.fog, 70, 240);
  skyMat.uniforms.top.value.set(th.skyTop); skyMat.uniforms.bot.value.set(th.skyBot); skyMat.uniforms.sunCol.value.set(th.sun);
  hemi.color.set(th.hemiSky); hemi.groundColor.set(th.hemiGround); hemi.intensity = th.hemi;
  sun.color.set(th.sun); sun.intensity = th.sunI;
  bloom.strength = th.bloom; renderer.toneMappingExposure = th.exposure;

  // ---- tiles ----
  S.tiles = Array.from({ length: GH }, () => Array.from({ length: GW }, () => ({ path: false, blocked: false, tower: null })));
  const wp = map.pts;
  const pathExt = [];
  for (let i = 0; i < wp.length - 1; i++) {
    const [ax, ay] = wp[i], [bx, by] = wp[i + 1];
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    for (let k = 0; k <= n; k++) {
      const x = ax + Math.sign(bx - ax) * k, y = ay + Math.sign(by - ay) * k;
      S.tiles[y][x].path = true;
    }
  }
  const sy = wp[0][1], ey = wp[wp.length - 1][1];
  pathExt.push([-2, sy], [-1, sy], [GW, ey], [GW + 1, ey]);
  // path world points
  const P0 = [[gx2x(-1.3), gy2z(sy)], ...wp.map(([x, y]) => [gx2x(x), gy2z(y)]), [gx2x(GW + 0.35), gy2z(ey)]];
  const segs = []; let total = 0;
  for (let i = 0; i < P0.length - 1; i++) {
    const [ax, az] = P0[i], [bx, bz] = P0[i + 1]; const len = Math.hypot(bx - ax, bz - az);
    segs.push({ ax, az, bx, bz, len, c: total, dx: (bx - ax) / len, dz: (bz - az) / len }); total += len;
  }
  S.path = { segs, total };

  // decor tiles
  const decorTiles = [];
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const t = S.tiles[y][x]; if (t.path) continue;
    const border = (x === 0 || y === 0 || x === GW - 1 || y === GH - 1);
    // distance to path
    let near = 99;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= GH || xx >= GW) continue;
      if (S.tiles[yy][xx].path) near = Math.min(near, Math.max(Math.abs(dx), Math.abs(dy)));
    }
    const p = border ? 0.55 : (near >= 2 ? 0.2 : 0.045);
    if (rnd() < p) { t.blocked = true; decorTiles.push([x, y]); }
  }

  // ---- ground tiles (instanced) ----
  const tileList = [];
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) tileList.push([x, y, S.tiles[y][x].path]);
  for (const [x, y] of pathExt) tileList.push([x, y, true]);
  const tileMesh = new THREE.InstancedMesh(G.box(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true }), tileList.length);
  tileMesh.castShadow = false; tileMesh.receiveShadow = true;
  const gA = new THREE.Color(th.grassA), gB = new THREE.Color(th.grassB), pc = new THREE.Color(th.path), pc2 = new THREE.Color(th.path2);
  tileList.forEach(([x, y, isPath], i) => {
    const h = isPath ? 0.5 : 0.62, top = isPath ? -0.12 : 0;
    _p.set(gx2x(x), top - h / 2, gy2z(y)); _s.set(T * 0.992, h, T * 0.992); _m.compose(_p, _q.identity(), _s);
    tileMesh.setMatrixAt(i, _m);
    const col = isPath ? _c.copy(pc).lerp(pc2, rnd()) : _c.copy(gA).lerp(gB, ((x + y) % 2) * 0.5 + rnd() * 0.5);
    const v = 0.93 + rnd() * 0.14; col.multiplyScalar(v);
    if (!isPath && S.tiles[y]?.[x]?.blocked) col.multiplyScalar(0.86);
    tileMesh.setColorAt(i, col);
  });
  world.add(tileMesh);

  // path pebbles
  const pebN = 260, peb = new THREE.InstancedMesh(G.dode(0.12), M(th.path2), pebN);
  const pathOnly = tileList.filter(t => t[2]);
  for (let i = 0; i < pebN; i++) {
    const t = pathOnly[Math.floor(rnd() * pathOnly.length)];
    _p.set(gx2x(t[0]) + (rnd() - 0.5) * 1.8, -0.1, gy2z(t[1]) + (rnd() - 0.5) * 1.8);
    _s.set(0.5 + rnd() * 0.9, 0.3 + rnd() * 0.4, 0.5 + rnd() * 0.9); _q.setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3));
    _m.compose(_p, _q, _s); peb.setMatrixAt(i, _m);
    peb.setColorAt(i, _c.set(th.path).multiplyScalar(0.8 + rnd() * 0.3));
  }
  _q.identity(); peb.receiveShadow = true; world.add(peb);

  // ---- terrain ----
  const SEG = 110, SIZE = 420;
  const tg = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); tg.rotateX(-Math.PI / 2);
  const tp = tg.attributes.position, tc = new Float32Array(tp.count * 3);
  const oc = new THREE.Color(th.outer), rc = new THREE.Color(th.rock), sc = new THREE.Color(th.peak);
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i); const h = terrainH(x, z); tp.setY(i, h);
    const hh = h + 0.62; const col = _c.copy(oc).lerp(rc, smooth(3, 12, hh)).lerp(sc, smooth(11, 17, hh));
    const v = 0.9 + noise2(x * 3, z * 3) * 0.15; tc[i * 3] = col.r * v; tc[i * 3 + 1] = col.g * v; tc[i * 3 + 2] = col.b * v;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(tc, 3)); tg.computeVertexNormals();
  const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  terrain.receiveShadow = true; world.add(terrain);

  // ---- trees / rocks ----
  const trees = [];
  const addTree = (x, z, s) => trees.push({ x, z, s, y: terrainH(x, z) + (Math.abs(x) < 34 && Math.abs(z) < 17 ? 0.62 : 0) });
  const rocks = [];
  const addRock = (x, z, s) => rocks.push({ x, z, s, y: terrainH(x, z) + (Math.abs(x) < 34 && Math.abs(z) < 17 ? 0.62 : 0) });
  const crystals = [], lava = [];
  for (const [x, y] of decorTiles) {
    const r = rnd(), cx = gx2x(x) + (rnd() - 0.5) * 0.8, cz = gy2z(y) + (rnd() - 0.5) * 0.8;
    if (r < 0.55) { addTree(cx, cz, 0.9 + rnd() * 0.5); if (rnd() < 0.4) addTree(cx + 0.7, cz - 0.6, 0.6 + rnd() * 0.3); }
    else if (r < 0.85) { addRock(cx, cz, 0.7 + rnd() * 0.7); if (rnd() < 0.5) addRock(cx - 0.6, cz + 0.5, 0.4 + rnd() * 0.3); }
    else if (th.special === 'lava') lava.push([gx2x(x), gy2z(y)]);
    else if (th.special === 'ice') crystals.push([cx, cz, 0.8 + rnd() * 0.7]);
    else addRock(cx, cz, 1.1);
  }
  // outer forest + rocks
  for (let i = 0; i < 700; i++) {
    const x = (rnd() - 0.5) * 300, z = (rnd() - 0.5) * 300;
    if (Math.abs(x) < 24 && Math.abs(z) < 16) continue;
    if (Math.abs(z) < 5 && Math.abs(x) < 30) continue;
    const h = terrainH(x, z) + 0.62; if (h > 11) continue;
    if (rnd() < th.treeDensity) addTree(x, z, 1.0 + rnd() * 0.9); else addRock(x, z, 0.8 + rnd() * 1.6);
  }
  buildTrees(trees, th, rnd);
  buildRocks(rocks, th, rnd);
  for (const [x, z] of lava) {
    const m = mk(G.box(1.8, 0.1, 1.8), glow(0xff5a14, 1.6), world, x, -0.03, z, false);
    for (let k = 0; k < 4; k++) mk(G.dode(0.3 + rnd() * 0.2), M(0x1d1614), world, x + (rnd() - 0.5) * 1.5, 0.1, z + (rnd() - 0.5) * 1.5);
  }
  for (const [x, z, s] of crystals) {
    const c = mk(G.oct(0.5), glow(0x7fd8ff, 1.3, { t: true, o: 0.9 }), world, x, 0.7 * s, z, false);
    c.scale.set(s, s * 2.2, s); c.rotation.y = rnd() * 3;
  }
  // grass tufts / flowers
  const tuftN = 700, tuft = new THREE.InstancedMesh(G.cone(0.07, 0.4, 4), M(0xffffff), tuftN);
  const buildable = []; for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const t = S.tiles[y][x]; if (!t.path) buildable.push([x, y]); }
  for (let i = 0; i < tuftN; i++) {
    const t = buildable[Math.floor(rnd() * buildable.length)];
    _p.set(gx2x(t[0]) + (rnd() - 0.5) * 1.9, 0.12, gy2z(t[1]) + (rnd() - 0.5) * 1.9);
    _s.setScalar(0.6 + rnd() * 0.9); _q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.4, rnd() * 3, (rnd() - 0.5) * 0.4));
    _m.compose(_p, _q, _s); tuft.setMatrixAt(i, _m);
    tuft.setColorAt(i, _c.set(th.tuft).multiplyScalar(0.8 + rnd() * 0.5));
  }
  _q.identity(); world.add(tuft);
  if (th.flowers) {
    const fN = 160, fl = new THREE.InstancedMesh(G.sph(0.09, 6), M(0xffffff, { e: 0x222222 }), fN);
    const fc = [0xffffff, 0xffd84a, 0xff7aa8, 0x9ad0ff];
    for (let i = 0; i < fN; i++) {
      const t = buildable[Math.floor(rnd() * buildable.length)];
      _p.set(gx2x(t[0]) + (rnd() - 0.5) * 1.9, 0.2, gy2z(t[1]) + (rnd() - 0.5) * 1.9); _s.setScalar(1); _m.compose(_p, _q, _s);
      fl.setMatrixAt(i, _m); fl.setColorAt(i, _c.set(fc[Math.floor(rnd() * 4)]));
    }
    world.add(fl);
  }

  // ---- castle & portal ----
  castle = buildCastle(th.castle);
  castle.position.set(gx2x(GW + 0.35) + 1.95, 0, gy2z(ey)); world.add(castle);
  portal = buildPortal();
  portal.position.set(gx2x(-1.3) - 0.9, 0, gy2z(sy)); world.add(portal);
  const pl = new THREE.PointLight(0xb040ff, 18, 14); pl.position.set(0, 2.5, 0); portal.add(pl);
  const cl = new THREE.PointLight(0xffb060, 10, 12); cl.position.set(-1.8, 2.8, 0); castle.add(cl);

  // ---- ambient particles ----
  buildAmbient(th, rnd);
  clearGroup(dynamic);
  S.towers = []; S.enemies = []; S.projs = []; S.fx = [];
  for (let i = 0; i < PN; i++) { P.life[i] = 0; pMesh.setMatrixAt(i, ZERO_M); }
  fitCamera(true);
}

function buildTrees(list, th, rnd) {
  const parts = th.tree === 'pine' ? [
    { geo: G.cyl(0.12, 0.17, 0.9, 5), y: 0.45, sx: 1, sy: 1, c: 0x5a3b22 },
    { geo: G.cone(0.85, 1.2, 7), y: 1.3, sx: 1, sy: 1, c: th.leaf, snow: false },
    { geo: G.cone(0.65, 1.1, 7), y: 2.0, sx: 1, sy: 1, c: th.leaf },
    { geo: G.cone(0.45, 1.0, 7), y: 2.7, sx: 1, sy: 1, c: th.leaf2 },
  ] : th.tree === 'dead' ? [
    { geo: G.cyl(0.08, 0.2, 2.6, 5), y: 1.3, sx: 1, sy: 1, c: th.leaf },
    { geo: G.cone(0.14, 1.1, 4), y: 2.2, sx: 1, sy: 1, c: th.leaf2, rz: 0.7, ox: 0.35 },
    { geo: G.cone(0.12, 0.9, 4), y: 1.7, sx: 1, sy: 1, c: th.leaf2, rz: -0.8, ox: -0.3 },
  ] : [
    { geo: G.cyl(0.13, 0.2, 0.9, 5), y: 0.45, sx: 1, sy: 1, c: 0x6a4527 },
    { geo: G.ico(0.85, 0), y: 1.35, sx: 1, sy: 0.9, c: th.leaf },
    { geo: G.ico(0.6, 0), y: 2.05, sx: 1, sy: 0.9, c: th.leaf2, ox: 0.1 },
  ];
  for (const part of parts) {
    const im = new THREE.InstancedMesh(part.geo, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), list.length);
    im.castShadow = true; im.receiveShadow = true;
    list.forEach((t, i) => {
      const yaw = (t.x * 13.1 + t.z * 7.7) % 6.28;
      _p.set(t.x + (part.ox ?? 0) * t.s, t.y + part.y * t.s, t.z);
      _q.setFromEuler(new THREE.Euler(0, yaw, part.rz ?? 0));
      _s.set(t.s * part.sx, t.s * part.sy, t.s * part.sx); _m.compose(_p, _q, _s);
      im.setMatrixAt(i, _m);
      im.setColorAt(i, _c.set(part.c).multiplyScalar(0.8 + ((t.x * 3.3 + t.z * 1.9) % 1 + 1) % 1 * 0.4));
    });
    _q.identity(); world.add(im);
  }
}
function buildRocks(list, th, rnd) {
  const im = new THREE.InstancedMesh(G.dode(0.7), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), Math.max(1, list.length));
  im.castShadow = true; im.receiveShadow = true;
  list.forEach((r, i) => {
    _p.set(r.x, r.y + 0.25 * r.s, r.z); _q.setFromEuler(new THREE.Euler(rnd() * 2, rnd() * 6, rnd() * 2));
    _s.set(r.s * (0.9 + rnd() * 0.6), r.s * (0.55 + rnd() * 0.4), r.s * (0.9 + rnd() * 0.5)); _m.compose(_p, _q, _s);
    im.setMatrixAt(i, _m); im.setColorAt(i, _c.set(th.rock).multiplyScalar(0.7 + rnd() * 0.5));
  });
  im.count = list.length; _q.identity(); world.add(im);
}

function buildAmbient(th, rnd) {
  const N = 320, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (rnd() - 0.5) * 70; pos[i * 3 + 1] = rnd() * 14; pos[i * 3 + 2] = (rnd() - 0.5) * 44;
    vel[i * 3] = (rnd() - 0.5); vel[i * 3 + 1] = rnd(); vel[i * 3 + 2] = (rnd() - 0.5);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: th.ambientColor, size: th.ambient === 'snow' ? 0.22 : 0.18, transparent: true, opacity: 0.9, blending: th.ambient === 'snow' ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; world.add(pts);
  ambient = { pts, pos, vel, kind: th.ambient, N };
}
function updateAmbient(dt, t) {
  if (!ambient) return; const { pos, vel, N, kind } = ambient;
  for (let i = 0; i < N; i++) {
    const k = i * 3;
    if (kind === 'snow') { pos[k] += (Math.sin(t * 0.7 + i) * 0.5 + 0.6) * dt; pos[k + 1] -= (0.9 + vel[k + 1]) * dt; pos[k + 2] += Math.cos(t * 0.5 + i) * 0.3 * dt; if (pos[k + 1] < 0) pos[k + 1] = 14; if (pos[k] > 36) pos[k] = -36; }
    else if (kind === 'ember') { pos[k] += (Math.sin(t + i) * 0.5) * dt; pos[k + 1] += (0.8 + vel[k + 1] * 1.5) * dt; pos[k + 2] += Math.cos(t * 0.8 + i) * 0.3 * dt; if (pos[k + 1] > 14) pos[k + 1] = 0; }
    else { pos[k] += Math.sin(t * 0.6 + i * 1.7) * 0.5 * dt; pos[k + 1] += Math.sin(t * 0.9 + i) * 0.35 * dt; pos[k + 2] += Math.cos(t * 0.5 + i * 0.7) * 0.5 * dt; if (pos[k + 1] < 0.3) pos[k + 1] = 0.3; if (pos[k + 1] > 5) pos[k + 1] = 5; }
  }
  ambient.pts.geometry.attributes.position.needsUpdate = true;
  if (kind === 'firefly') ambient.pts.material.opacity = 0.65 + Math.sin(t * 3) * 0.25;
}

// ============================== camera ==============================
const cam = { yaw: 0, pitch: 0.82, zoom: 1, dist: 60, tYaw: 0 };
function fitCamera(snap) {
  const w = innerWidth, h = innerHeight; const aspect = w / h;
  camera.aspect = aspect; camera.updateProjectionMatrix();
  const vf = THREE.MathUtils.degToRad(camera.fov), hf = 2 * Math.atan(Math.tan(vf / 2) * aspect);
  const needW = 58, needH = 36;
  const dW = (needW / 2) / Math.tan(hf / 2), dH = (needH / 2) / Math.tan(vf / 2) * 0.74;
  cam.dist = Math.max(dW, dH) * 0.97;
}
function updateCamera(dt, t) {
  const menu = S.mode === 'menu';
  const yaw = menu ? Math.sin(t * 0.12) * 0.35 : cam.yaw;
  const pitch = menu ? 0.5 : cam.pitch;
  const d = cam.dist * cam.zoom * (menu ? 0.92 : 1);
  const tx = menu ? 0 : 1.5;
  camera.position.set(tx + Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, 2 + Math.cos(yaw) * Math.cos(pitch) * d);
  const sh = S.shake;
  if (sh > 0.001) camera.position.add(new V3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh));
  S.shake *= Math.pow(0.0008, dt);
  camera.lookAt(tx, 0, 1);
}

// ============================== path helpers ==============================
function pathPos(d, out) {
  const { segs, total } = S.path; d = clamp(d, 0, total);
  let s = segs[segs.length - 1];
  for (let i = 0; i < segs.length; i++) if (d <= segs[i].c + segs[i].len) { s = segs[i]; break; }
  const k = d - s.c; out.x = s.ax + s.dx * k; out.z = s.az + s.dz * k; out.dx = s.dx; out.dz = s.dz; return out;
}
const _pp = { x: 0, z: 0, dx: 0, dz: 0 };

// ============================== enemies ==============================
const barBg = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.65, depthTest: false, depthWrite: false });
const barFgMat = new THREE.MeshBasicMaterial({ color: 0x5fe05f, depthTest: false, depthWrite: false });
const barGeo = new THREE.PlaneGeometry(1, 1); barGeo.translate(0.5, 0, 0);
const iceMat = basic(0x9fe6ff, { add: true, o: 0.35 });

function spawnEnemy(type, waveNo) {
  const def = ENEMY_DEFS[type];
  const mult = hpMul(waveNo, S.mapIdx, S.endless);
  const e = {
    type, def, hp: def.hp * mult, maxHp: def.hp * mult, d: 0, phase: Math.random() * 6, off: (Math.random() - 0.5) * (def.boss ? 0.3 : 1.0),
    slowT: 0, slowAmt: 0, frozenT: 0, flash: 0, dying: 0, alive: true, reward: Math.round(def.reward * (1 + 0.035 * (waveNo - 1))),
    pos: new V3(), group: new THREE.Group(), yaw: 0, burnT: 0,
  };
  e.model = def.build(); e.model.scale.setScalar(def.scale); e.group.add(e.model);
  e.model.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  // health bar
  e.bar = new THREE.Group();
  const bw = def.boss ? 2.0 : 1.0;
  const bg = new THREE.Mesh(barGeo, barBg); bg.scale.set(bw + 0.06, 0.2, 1); bg.position.x = -bw / 2 - 0.03; bg.renderOrder = 20;
  const fg = new THREE.Mesh(barGeo, barFgMat.clone()); fg.scale.set(bw, 0.14, 1); fg.position.set(-bw / 2, 0, 0.001); fg.renderOrder = 21;
  e.bar.add(bg, fg); e.fg = fg; e.bw = bw;
  dynamic.add(e.group); dynamic.add(e.bar);
  pathPos(0, _pp); placeEnemy(e);
  S.enemies.push(e);
  if (def.boss) { sfx.play('boss'); banner('⚠ БОСС: ' + def.name, 'boss'); shake(0.4); }
  return e;
}
function placeEnemy(e) {
  pathPos(e.d, _pp);
  e.pos.set(_pp.x - _pp.dz * e.off, e.def.flying ? e.def.height : 0, _pp.z + _pp.dx * e.off);
  e.group.position.copy(e.pos);
  e.yaw = Math.atan2(_pp.dx, _pp.dz); e.model.rotation.y = e.yaw;
}
function enemyCenter(e, out) { return out.copy(e.pos).setY(e.pos.y + e.def.scale * 0.8 + (e.def.flying ? 0 : 0)); }

function damageEnemy(e, dmg, o = {}) {
  if (!e.alive || e.dying) return;
  let eff = o.pierce ? dmg : Math.max(dmg * 0.25, dmg - e.def.armor);
  e.hp -= eff; e.flash = 0.1;
  if (S.mode === 'play' && (eff >= 25 || o.crit) && popCount < 24) { popCount++; popText(enemyCenter(e, new V3()).setY(e.pos.y + e.def.hbar), Math.round(eff) + '', o.crit ? 'crit' : 'dmg'); setTimeout(() => popCount--, 600); }
  if (e.hp <= 0) killEnemy(e);
}
function killEnemy(e) {
  e.alive = false; e.dying = 0.01;
  S.gold += e.reward; S.kills++;
  popText(new V3(e.pos.x, e.pos.y + e.def.hbar + 0.3, e.pos.z), '+' + e.reward, 'gold');
  const c = enemyCenter(e, new V3());
  emit(c, e.def.boss ? 60 : 14, { color: e.def.boss ? 0xffd34a : 0xffe08a, speed: e.def.boss ? 9 : 4, life: 0.7, size: 0.22, size1: 0, grav: 6, up: 1 });
  emit(c, 8, { color: 0xffd34a, speed: 3.5, life: 0.9, size: 0.12, grav: 9, up: 1.5 });
  if (e.def.boss) { shake(0.9); ring(e.pos, 1, 9, 0.7, 0xffd34a); }
  sfx.play(e.def.boss ? 'bossdie' : 'die');
  uiDirty = true;
}
function removeEnemy(e) { dynamic.remove(e.group); dynamic.remove(e.bar); e.fg.material.dispose(); }

function updateEnemies(dt) {
  const th = S.time;
  for (let i = S.enemies.length - 1; i >= 0; i--) {
    const e = S.enemies[i];
    if (e.dying) {
      e.dying += dt; const k = e.dying / 0.35;
      e.group.scale.set(1 + k * 0.3, Math.max(0.01, 1 - k), 1 + k * 0.3); e.group.position.y = e.pos.y - k * 0.1; e.bar.visible = false;
      if (k >= 1) { removeEnemy(e); S.enemies.splice(i, 1); }
      continue;
    }
    // status
    e.slowT = Math.max(0, e.slowT - dt); if (e.slowT <= 0) e.slowAmt = 0;
    e.frozenT = Math.max(0, e.frozenT - dt);
    e.flash = Math.max(0, e.flash - dt);
    let spd = e.def.speed * (e.frozenT > 0 ? 0 : 1 - e.slowAmt);
    if (e.burnT > 0) { e.burnT -= dt; damageEnemy(e, e.maxHp * 0.01 * dt * 3, { pierce: true }); if (!e.alive) continue; if (Math.random() < dt * 14) emit(enemyCenter(e, new V3()), 1, { color: 0xff7a1a, speed: 1.5, life: 0.4, size: 0.18, up: 1 }); }
    e.d += spd * dt; e.phase += spd * dt * (e.def.flying ? 2.2 : 3.6) / e.def.scale;
    placeEnemy(e);
    animateEnemy(e.model, e.phase, spd > 0.01 ? 1 : 0, th);
    // visuals
    const pulse = e.flash > 0 ? 1.12 : 1;
    e.group.scale.setScalar(pulse);
    if (e.frozenT > 0) {
      if (!e.ice) { e.ice = new THREE.Mesh(G.box(1, 1, 1), iceMat); e.ice.renderOrder = 3; e.group.add(e.ice); }
      e.ice.visible = true; e.ice.scale.set(1.1 * e.def.scale, 1.7 * e.def.scale, 1.1 * e.def.scale); e.ice.position.y = 0.8 * e.def.scale;
    } else if (e.ice) e.ice.visible = false;
    if (e.slowT > 0 && Math.random() < dt * 8) emit(new V3(e.pos.x, e.pos.y + 0.2, e.pos.z), 1, { color: 0x9fe6ff, speed: 1.0, life: 0.6, size: 0.13, up: 1 });
    if (e.def.boss && spd > 0.05 && Math.floor(e.phase / Math.PI) !== Math.floor((e.phase - spd * dt * 3.6 / e.def.scale) / Math.PI)) { emit(new V3(e.pos.x, 0.1, e.pos.z), 6, { color: 0xb59468, speed: 2, life: 0.5, size: 0.35, flat: true, bright: 0.5 }); shake(0.08); }
    // health bar
    e.bar.position.set(e.pos.x, e.pos.y + e.def.hbar, e.pos.z); e.bar.quaternion.copy(camera.quaternion);
    const r = clamp(e.hp / e.maxHp, 0, 1); e.fg.scale.x = Math.max(0.001, e.bw * r);
    e.fg.material.color.setHSL(r * 0.33, 0.8, 0.5);
    e.bar.visible = r < 0.999;
    // reached the castle
    if (e.d >= S.path.total - 0.05) {
      S.lives = Math.max(0, S.lives - e.def.life); S.leaked++;
      e.alive = false; removeEnemy(e); S.enemies.splice(i, 1);
      shake(0.7); sfx.play('leak'); flash('hit');
      emit(new V3(castle.position.x - 2, 2.2, castle.position.z), 20, { color: 0xff3a2a, speed: 5, life: 0.7, size: 0.3, up: 1 });
      popText(new V3(castle.position.x - 2, 4, castle.position.z), '-' + e.def.life + ' ❤', 'dmg');
      uiDirty = true;
      if (S.lives <= 0) endGame(false);
    }
  }
}

// ============================== towers ==============================
function worldOfTile(gx, gy) { return new V3(gx2x(gx), 0, gy2z(gy)); }

function rebuildTowerModel(tw) {
  if (tw.group) dynamic.remove(tw.group);
  const info = buildTower(tw.type, tw.level);
  tw.info = info; tw.group = info.group; tw.head = info.head;
  tw.group.position.copy(tw.pos); dynamic.add(tw.group);
}

function canBuild(gx, gy) {
  const t = S.tiles[gy]?.[gx]; return !!t && !t.path && !t.blocked && !t.tower;
}
function placeTower(type, gx, gy) {
  const c = TOWERS[type]; if (!canBuild(gx, gy)) return false;
  if (S.gold < c.cost) { toast('Не хватает золота', 'warn'); sfx.play('deny'); return false; }
  S.gold -= c.cost;
  const tw = { type, level: 1, gx, gy, pos: worldOfTile(gx, gy), cd: 0.3, target: null, mode: 'first', invested: c.cost, phase: Math.random() * 6, flash: 0, kills: 0, aim: 0 };
  rebuildTowerModel(tw);
  S.tiles[gy][gx].tower = tw; S.towers.push(tw);
  buildFx(tw, 1);
  sfx.play('build'); uiDirty = true;
  return tw;
}
function buildFx(tw, lvl) {
  const p = tw.pos.clone(); p.y = 0.3;
  emit(p, 24, { color: lvl > 1 ? 0xffd34a : 0xd8c8a8, speed: 4, life: 0.7, size: 0.3, up: 0.8, flat: true, bright: lvl > 1 ? 1.5 : 0.5, grav: -1 });
  ring(tw.pos, 0.8, 3.2, 0.5, lvl > 1 ? 0xffd34a : 0xffffff, { o: 0.7 });
  const rise = tw.group.position; tw.group.scale.set(1, 0.2, 1);
  let t = 0; S.fx.push({ update(dt) { t += dt; const k = Math.min(1, t / 0.35); const e = 1 - Math.pow(1 - k, 3); tw.group.scale.set(1, 0.2 + 0.8 * e + Math.sin(k * Math.PI) * 0.12, 1); if (k >= 1) { tw.group.scale.set(1, 1, 1); return false; } return true; } });
}
function upgradeTower(tw) {
  const c = TOWERS[tw.type]; if (tw.level >= 5) return;
  const cost = c.up[tw.level - 1];
  if (S.gold < cost) { toast('Не хватает золота', 'warn'); sfx.play('deny'); return; }
  S.gold -= cost; tw.invested += cost; tw.level++;
  rebuildTowerModel(tw); buildFx(tw, tw.level); sfx.play('upgrade'); uiDirty = true;
  if (tw.level === 5) toast(`${c.name}: максимальный уровень!`, 'good');
}
function sellTower(tw) {
  const v = Math.floor(tw.invested * 0.7); S.gold += v;
  dynamic.remove(tw.group); S.tiles[tw.gy][tw.gx].tower = null; S.towers.splice(S.towers.indexOf(tw), 1);
  emit(tw.pos.clone().setY(1), 20, { color: 0xffd34a, speed: 4, life: 0.8, size: 0.2, up: 1, grav: 8 });
  popText(tw.pos.clone().setY(2), '+' + v, 'gold'); sfx.play('sell');
  S.selected = null; uiDirty = true;
}

function pickTarget(tw, st) {
  let best = null, bs = -Infinity; const r2 = st.range * st.range;
  for (const e of S.enemies) {
    if (!e.alive || e.dying) continue;
    if (tw.type === 'cannon' && e.def.flying) continue;
    const dx = e.pos.x - tw.pos.x, dz = e.pos.z - tw.pos.z; if (dx * dx + dz * dz > r2) continue;
    let s;
    switch (tw.mode) {
      case 'strong': s = e.hp; break;
      case 'weak': s = -e.hp; break;
      case 'last': s = -e.d; break;
      default: s = e.d;
    }
    if (s > bs) { bs = s; best = e; }
  }
  return best;
}

const _mz = new V3();
function updateTowers(dt, t) {
  for (const tw of S.towers) {
    const st = towerStats(tw.type, tw.level);
    tw.cd -= dt; tw.flash = Math.max(0, tw.flash - dt * 4);
    if (tw.info.anim) tw.info.anim(t, dt, tw);
    // recoil recovery
    for (const b of tw.info.barrels) b.position.z = lerp(b.position.z, 0, 1 - Math.pow(0.001, dt));
    if (tw.type === 'archer') tw.head.position.z = lerp(tw.head.position.z, 0, 1 - Math.pow(0.001, dt));
    let tg = tw.target;
    if (!tg || !tg.alive || tg.dying || tg.pos.distanceToSquared(tw.pos) > (st.range + 0.5) ** 2 || (tw.type === 'cannon' && tg.def.flying)) tg = tw.target = null;
    if (!tg || tw.mode !== 'first' || (tw.retarget = (tw.retarget || 0) - dt) < 0) { tg = tw.target = pickTarget(tw, st); tw.retarget = 0.25; }
    if (tg && tw.info.rotates) {
      const want = Math.atan2(tg.pos.x - tw.pos.x, tg.pos.z - tw.pos.z);
      tw.head.rotation.y = angleLerp(tw.head.rotation.y, want, 1 - Math.pow(0.0001, dt));
    }
    if (tg && tw.cd <= 0) {
      const aimed = !tw.info.rotates || Math.abs(((tw.head.rotation.y - Math.atan2(tg.pos.x - tw.pos.x, tg.pos.z - tw.pos.z) + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) < 0.35;
      if (aimed) { fire(tw, tg, st); tw.cd = st.rate; }
    }
  }
}

function muzzlePos(tw, out, barrel = 0) {
  const m = (tw.info.barrels[barrel] && tw.info.barrels[barrel].userData.muzzle) || tw.info.muzzle;
  tw.group.updateWorldMatrix(true, true);
  return m.getWorldPosition(out);
}

function fire(tw, tg, st) {
  tw.flash = 1;
  if (tw.type === 'archer') {
    const shots = 1 + (tw.level >= 3 ? 1 : 0) + (tw.level >= 5 ? 1 : 0);
    for (let i = 0; i < shots; i++) { let w = i * 0.09; S.projs.push({ update(dt) { w -= dt; if (w > 0) return true; if (tw.group.parent && tg.alive) shootArrow(tw, tg, st); return false; } }); }
    tw.head.position.z = -0.1; sfx.play('arrow');
  } else if (tw.type === 'cannon') {
    const bi = (tw.shotN = (tw.shotN || 0) + 1) % Math.max(1, tw.info.barrels.length);
    shootCannon(tw, tg, st, bi); tw.info.barrels[bi].position.z = -0.4; sfx.play('cannon');
  } else if (tw.type === 'frost') { shootFrost(tw, tg, st); sfx.play('frost'); }
  else if (tw.type === 'tesla') { shootTesla(tw, tg, st); sfx.play('tesla'); }
}

// ----- projectiles -----
function shootArrow(tw, tg, st) {
  const from = muzzlePos(tw, new V3());
  const g = new THREE.Group();
  mk(G.cyl(0.025, 0.025, 0.7, 4), M(0xd9bd80), g, 0, 0, 0, false);
  mk(G.cone(0.06, 0.18, 4), M(0xcfd3d8, { m: 0.8 }), g, 0, 0.42, 0, false);
  mk(G.box(0.14, 0.12, 0.01), M(accentOf(tw)), g, 0, -0.3, 0, false);
  g.position.copy(from); dynamic.add(g);
  const crit = Math.random() < 0.12 + tw.level * 0.02;
  const dmg = st.dmg * (crit ? 2 : 1);
  const v = new V3();
  S.projs.push({
    update(dt) {
      const tp = tg.alive ? enemyCenter(tg, new V3()) : (this.last || from);
      if (tg.alive) this.last = tp;
      v.subVectors(tp, g.position); const dist = v.length();
      const stp = 30 * dt;
      if (dist <= stp + 0.2) {
        if (tg.alive) { damageEnemy(tg, dmg, { crit }); emit(tp, 4, { color: 0xffe9a0, speed: 3, life: 0.25, size: 0.1 }); sfx.play('hit'); }
        dynamic.remove(g); return false;
      }
      v.multiplyScalar(1 / dist); g.position.addScaledVector(v, stp);
      g.quaternion.setFromUnitVectors(new V3(0, 1, 0), v);
      return true;
    }
  });
}
function accentOf(tw) { return [0x58c46a, 0x4aa3ff, 0xb070ff, 0xff9c3a, 0xffd34a][tw.level - 1]; }

function shootCannon(tw, tg, st, bi) {
  const from = muzzlePos(tw, new V3(), bi);
  emit(from, 12, { color: 0xffb060, speed: 5, life: 0.35, size: 0.28, size1: 0.0 });
  emit(from, 8, { color: 0x888888, speed: 2, life: 0.8, size: 0.35, up: 1, bright: 0.45 });
  const dist = from.distanceTo(tg.pos); const flight = clamp(dist / 11, 0.45, 1.3);
  // predict
  const aheadD = tg.def.speed * (1 - tg.slowAmt) * flight * (tg.frozenT > 0 ? 0 : 1);
  const saveD = tg.d; tg.d = Math.min(S.path.total, tg.d + aheadD); const tmp = { x: 0, z: 0, dx: 0, dz: 0 }; pathPos(tg.d, tmp);
  const to = new V3(tmp.x - tmp.dz * tg.off, 0.2, tmp.z + tmp.dx * tg.off); tg.d = saveD;
  const ball = mk(G.sph(0.24, 10), M(0x1b1b1f, { m: 0.7, r: 0.4 }), dynamic, from.x, from.y, from.z);
  let t = 0; const arc = 2.2 + dist * 0.18;
  S.projs.push({
    update(dt) {
      t += dt / flight; const k = Math.min(1, t);
      ball.position.set(lerp(from.x, to.x, k), lerp(from.y, to.y, k) + Math.sin(k * Math.PI) * arc, lerp(from.z, to.z, k));
      if (Math.random() < 0.7) emit(ball.position, 1, { color: 0xff9a3a, speed: 0.4, life: 0.3, size: 0.17 });
      if (k >= 1) { dynamic.remove(ball); explode(to, st.splash, st.dmg, tw); return false; }
      return true;
    }
  });
}
function explode(p, radius, dmg, tw) {
  emit(p.clone().setY(0.5), 30, { color: 0xff8a2a, speed: 7, life: 0.55, size: 0.5, size1: 0, up: 1 });
  emit(p.clone().setY(0.6), 16, { color: 0x555555, speed: 3.5, life: 1.1, size: 0.6, size1: 1.2, up: 1, bright: 0.5, grav: -1 });
  emit(p.clone().setY(0.3), 18, { color: 0xffe09a, speed: 9, life: 0.4, size: 0.14, flat: true });
  ring(p, 0.5, radius * 1.05, 0.4, 0xffa040);
  shake(0.12); sfx.play('boom');
  for (const e of S.enemies) {
    if (!e.alive || e.dying || e.def.flying) continue;
    const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); if (d > radius) continue;
    damageEnemy(e, dmg * (1 - 0.45 * d / radius));
  }
}
function shootFrost(tw, tg, st) {
  const from = muzzlePos(tw, new V3());
  const orb = mk(G.ico(0.2, 1), glow(0x8fe8ff, 2.2), dynamic, from.x, from.y, from.z, false);
  emit(from, 8, { color: 0x9fe6ff, speed: 3, life: 0.4, size: 0.18 });
  S.projs.push({
    update(dt) {
      const tp = tg.alive ? enemyCenter(tg, new V3()) : (this.last || from); if (tg.alive) this.last = tp;
      const v = new V3().subVectors(tp, orb.position); const dist = v.length(); const stp = 17 * dt;
      if (Math.random() < 0.9) emit(orb.position, 1, { color: 0x9fe6ff, speed: 0.5, life: 0.4, size: 0.2 });
      if (dist <= stp + 0.2) {
        dynamic.remove(orb); emit(tp, 14, { color: 0xbdf3ff, speed: 4, life: 0.5, size: 0.16 }); ring(new V3(tp.x, 0.2, tp.z), 0.4, 1.4 + (tw.level >= 4 ? 1 : 0), 0.35, 0x9fe6ff, { o: 0.6 });
        const targets = tw.level >= 4 ? S.enemies.filter(e => e.alive && !e.dying && e.pos.distanceTo(tg.pos) < 2.4) : [tg];
        for (const e of targets) { if (!e.alive) continue; damageEnemy(e, st.dmg); e.slowT = st.slowT; e.slowAmt = Math.max(e.slowAmt, e.def.boss ? st.slow * 0.6 : st.slow); }
        sfx.play('hit'); return false;
      }
      orb.position.addScaledVector(v, stp / dist); orb.rotation.y += dt * 8; return true;
    }
  });
}
function shootTesla(tw, tg, st) {
  const from = muzzlePos(tw, new V3());
  const hit = new Set(); let cur = tg, prev = from, dmg = st.dmg, n = 0;
  while (cur && n < st.chain) {
    hit.add(cur); const cp = enemyCenter(cur, new V3());
    bolt(prev, cp, n === 0 ? 0xd9c2ff : 0xb98cff, 0.3, n === 0 ? 0.07 : 0.05);
    damageEnemy(cur, dmg, { pierce: true }); emit(cp, 8, { color: 0xc9a8ff, speed: 4, life: 0.3, size: 0.13 });
    prev = cp; dmg *= 0.82; n++;
    let nx = null, nd = st.jump; for (const e of S.enemies) { if (!e.alive || e.dying || hit.has(e)) continue; const d = e.pos.distanceTo(cur.pos); if (d < nd) { nd = d; nx = e; } }
    cur = nx;
  }
  tw.flash = 1;
}

function updateProjs(dt) {
  for (let i = S.projs.length - 1; i >= 0; i--) if (!S.projs[i].update(dt)) S.projs.splice(i, 1);
  for (let i = S.fx.length - 1; i >= 0; i--) if (!S.fx[i].update(dt)) S.fx.splice(i, 1);
}

// ============================== abilities ==============================
const ABIL = { meteor: { cd: 38, name: 'Метеорит' }, freeze: { cd: 50, name: 'Ледяная буря' } };
function castMeteor(target) {
  S.cd.meteor = ABIL.meteor.cd; sfx.play('meteor');
  const from = new V3(target.x - 16, 34, target.z - 10);
  const g = new THREE.Group();
  mk(G.ico(1.1, 1), glow(0xff6a1a, 2.4), g, 0, 0, 0, false);
  mk(G.ico(1.5, 0), basic(0xff9a3a, { add: true, o: 0.35 }), g, 0, 0, 0, false);
  g.position.copy(from); dynamic.add(g);
  let t = 0; const dur = 0.95;
  S.projs.push({
    update(dt) {
      t += dt / dur; const k = Math.min(1, t); g.position.lerpVectors(from, target, k * k);
      emit(g.position, 4, { color: 0xff8a2a, speed: 2, life: 0.6, size: 0.7, size1: 0 }); emit(g.position, 1, { color: 0x444444, speed: 1, life: 1.0, size: 0.8, size1: 1.4, bright: 0.4 });
      if (k >= 1) {
        dynamic.remove(g); const p = target.clone();
        emit(p.clone().setY(0.6), 90, { color: 0xff7a1a, speed: 12, life: 0.9, size: 0.7, up: 1, grav: 3 });
        emit(p.clone().setY(0.6), 40, { color: 0xffe9a0, speed: 16, life: 0.5, size: 0.3, flat: true });
        emit(p.clone().setY(1), 30, { color: 0x555555, speed: 5, life: 1.8, size: 1.0, size1: 2, up: 1, bright: 0.5, grav: -0.5 });
        ring(p, 1, 7.5, 0.6, 0xff8a2a); ring(p, 0.5, 5, 0.45, 0xffe09a); shake(1.0); sfx.play('boom');
        for (const e of S.enemies) { if (!e.alive || e.dying) continue; const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); if (d < 4.2) { damageEnemy(e, 260 * (1 - 0.35 * d / 4.2) * (e.def.boss ? 0.7 : 1), { pierce: true }); e.burnT = 3; } }
        return false;
      }
      return true;
    }
  });
}
function castFreeze() {
  S.cd.freeze = ABIL.freeze.cd; sfx.play('freeze');
  const c = new V3(0, 0.2, 0);
  ring(c, 1, 46, 1.0, 0x9fe6ff, { o: 0.8 }); ring(c, 1, 36, 1.2, 0xffffff, { o: 0.5 }); shake(0.3);
  flash('freeze');
  for (const e of S.enemies) { if (!e.alive || e.dying) continue; e.frozenT = e.def.boss ? 2.2 : 4.0; damageEnemy(e, 30, { pierce: true }); emit(enemyCenter(e, new V3()), 10, { color: 0xbdf3ff, speed: 3, life: 0.7, size: 0.2 }); }
}

// ============================== waves / game flow ==============================
function waveCount() { return S.endless ? Infinity : S.map.waves; }
function startWave() {
  if (S.mode !== 'play' || S.queue.length) return;
  if (S.wave >= waveCount()) return;
  if (S.enemies.some(e => e.alive) && S.waveActive) { S.gold += 10 + S.wave * 2; popText(new V3(0, 3, 0), 'Бонус за досрочный вызов', 'gold'); }
  S.wave++; S.queue = genWave(S.wave, S.mapIdx, S.endless).map(x => ({ ...x })); S.waveT = 0; S.waveActive = true; S.waveBonusPaid = false; S.autoT = 0;
  sfx.play('horn'); banner(`Волна ${S.wave}` + (S.endless ? '' : ` / ${S.map.waves}`), 'wave');
  uiDirty = true; hideTip();
}
function updateWaves(dt) {
  if (S.queue.length) {
    S.waveT += dt;
    while (S.queue.length && S.queue[0].t <= S.waveT) { const q = S.queue.shift(); spawnEnemy(q.type, S.wave); }
    if (!S.queue.length) uiDirty = true;
  }
  const alive = S.enemies.some(e => e.alive);
  if (S.waveActive && !S.queue.length && !alive) {
    S.waveActive = false;
    if (!S.waveBonusPaid) {
      S.waveBonusPaid = true; const b = 25 + S.wave * 6; S.gold += b; popText(new V3(0, 3, 0), `Волна пройдена  +${b}`, 'gold'); sfx.play('coin');
      if (S.endless) { save.best = Math.max(save.best, S.wave); persist(); }
    }
    if (!S.endless && S.wave >= S.map.waves) { endGame(true); return; }
    uiDirty = true;
  }
  if (S.auto && !S.waveActive && !S.queue.length && S.wave < waveCount()) { S.autoT += dt; if (S.autoT > 4) startWave(); }
}
function endGame(win) {
  if (S.mode === 'over') return;
  S.mode = 'over';
  let stars = 0;
  if (win) {
    const r = S.lives / S.maxLives; stars = r >= 0.9 ? 3 : r >= 0.5 ? 2 : 1;
    save.stars[S.mapIdx] = Math.max(save.stars[S.mapIdx], stars); persist();
  } else if (S.endless) { save.best = Math.max(save.best, S.wave - 1); persist(); }
  sfx.play(win ? 'win' : 'lose');
  setTimeout(() => showResult(win, stars), win ? 900 : 700);
}

function startGame(mapIdx, endless) {
  S.mapIdx = mapIdx; S.endless = endless;
  buildWorld(mapIdx); const m = S.map;
  Object.assign(S, { mode: 'play', gold: m.gold, lives: m.lives, maxLives: m.lives, wave: 0, queue: [], waveActive: false, speed: 1, paused: false, selected: null, placing: null, ability: null, kills: 0, leaked: 0, autoT: 0 });
  S.cd.meteor = 8; S.cd.freeze = 15;
  document.body.classList.remove('menu');
  $('menu').classList.add('hide'); $('result').classList.add('hide'); $('hud').classList.remove('hide');
  cam.yaw = 0; cam.zoom = 1;
  uiDirty = true; buildTowerBar(); hideTip();
  if (!tipSeen()) { showHelp(); }
  sfx.startMusic();
}

// ============================== UI ==============================
let uiDirty = true;
function buildTowerBar() {
  const bar = $('towerbar'); bar.innerHTML = '';
  Object.entries(TOWERS).forEach(([k, c], i) => {
    const b = document.createElement('button'); b.className = 'tcard'; b.dataset.type = k;
    b.innerHTML = `<span class="hot">${i + 1}</span><span class="ic">${c.icon}</span><span class="nm">${c.name}</span><span class="cost">🪙 ${c.cost}</span>`;
    b.title = c.desc;
    b.onclick = () => selectPlacing(S.placing === k ? null : k);
    bar.appendChild(b);
  });
}
function selectPlacing(k) {
  S.placing = k; S.selected = null; S.ability = null; uiDirty = true; sfx.play('click');
  if (ghost.group) { dynamic.remove(ghost.group); ghost.group = null; ghost.type = null; }
  if (k) showTip(TOWERS[k]);
  else hideTip();
}
function showTip(c) { const t = $('tip'); t.innerHTML = `<b>${c.icon} ${c.name}</b> — ${c.desc}`; t.classList.remove('hide'); }
function hideTip() { $('tip').classList.add('hide'); }
function toast(msg, cls = '') {
  const el = document.createElement('div'); el.className = 'toast ' + cls; el.textContent = msg; $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 1800);
}
function banner(text, cls = '') {
  const b = $('banner'); b.textContent = text; b.className = 'show ' + cls; clearTimeout(banner.t);
  banner.t = setTimeout(() => b.className = '', 1700);
}
function flash(cls) { const f = $('flash'); f.className = ''; void f.offsetWidth; f.className = cls; }

const cache = {};
function setText(id, v) { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } }
function updateUI() {
  setText('v-lives', S.lives); setText('v-gold', Math.floor(S.gold));
  setText('v-wave', S.wave + (S.endless ? '' : ' / ' + S.map.waves));
  // wave button
  const btn = $('btnWave');
  const finished = !S.endless && S.wave >= S.map.waves;
  const can = !S.queue.length && !finished && S.mode === 'play';
  btn.disabled = !can; btn.classList.toggle('pulse', can && !S.waveActive);
  const nextN = S.wave + 1;
  setText('wave-label', finished ? 'Последняя волна!' : (S.waveActive ? `Вызвать волну ${nextN} досрочно (+${10 + S.wave * 2}🪙)` : `Начать волну ${nextN} ▶`));
  // preview
  const pv = $('preview');
  if (can && !finished) {
    const counts = {}; genWave(nextN, S.mapIdx, S.endless).forEach(x => counts[x.type] = (counts[x.type] || 0) + 1);
    const html = Object.entries(counts).map(([k, n]) => `<span class="pchip" title="${ENEMY_DEFS[k].name}">${ENEMY_DEFS[k].icon}×${n}${ENEMY_DEFS[k].flying ? '<i>✈</i>' : ''}</span>`).join('');
    if (cache.pv !== html) { cache.pv = html; pv.innerHTML = html; }
    pv.classList.remove('hide');
  } else pv.classList.add('hide');
  // tower cards
  document.querySelectorAll('.tcard').forEach(b => { const c = TOWERS[b.dataset.type]; b.classList.toggle('off', S.gold < c.cost); b.classList.toggle('sel', S.placing === b.dataset.type); });
  // abilities
  for (const k of ['meteor', 'freeze']) {
    const b = $('ab-' + k); const cd = S.cd[k];
    b.classList.toggle('ready', cd <= 0); b.classList.toggle('sel', S.ability === k);
    setText('cd-' + k, cd > 0 ? Math.ceil(cd) + 'с' : '');
    b.style.setProperty('--p', (cd > 0 ? (1 - cd / ABIL[k].cd) : 1) * 100 + '%');
  }
  $('btnSpeed').textContent = '⏩ x' + S.speed; $('btnPause').textContent = S.paused ? '▶' : '⏸'; $('btnAuto').classList.toggle('on', S.auto);
  $('btnSfx').textContent = sfx.muted ? '🔇' : '🔊'; $('btnMusic').style.opacity = sfx.musicOn ? 1 : 0.45;
  updatePanel();
}
function updatePanel() {
  const p = $('panel'); const tw = S.selected;
  if (!tw) { p.classList.add('hide'); cache.panel = null; return; }
  const c = TOWERS[tw.type], st = towerStats(tw.type, tw.level), nx = tw.level < 5 ? towerStats(tw.type, tw.level + 1) : null;
  const cost = tw.level < 5 ? c.up[tw.level - 1] : 0;
  const row = (n, a, b) => `<div class="row"><span>${n}</span><b>${a}${b ? ` <i class="up">→ ${b}</i>` : ''}</b></div>`;
  const f1 = (v) => (Math.round(v * 10) / 10);
  let rows = row('Урон', Math.round(st.dmg), nx && Math.round(nx.dmg)) + row('Скорость', f1(1 / st.rate) + '/с', nx && f1(1 / nx.rate) + '/с') + row('Дальность', f1(st.range), nx && f1(nx.range));
  if (tw.type === 'cannon') rows += row('Взрыв', f1(st.splash), nx && f1(nx.splash));
  if (tw.type === 'frost') rows += row('Замедление', Math.round(st.slow * 100) + '%', nx && Math.round(nx.slow * 100) + '%');
  if (tw.type === 'tesla') rows += row('Цепь', st.chain + ' цели', nx && nx.chain + '');
  if (tw.type === 'archer') rows += row('Стрелы', 1 + (tw.level >= 3) + (tw.level >= 5) + '', nx && (1 + (tw.level + 1 >= 3) + (tw.level + 1 >= 5)) + '');
  const modes = { first: 'Первый', strong: 'Сильный', weak: 'Слабый', last: 'Последний' };
  const key = [tw.type, tw.level, tw.mode, S.gold >= cost].join();
  if (cache.panel !== key) {
    cache.panel = key;
    p.innerHTML = `<div class="ph"><span class="ic">${c.icon}</span><div><b>${c.name}</b><div class="stars">${'★'.repeat(tw.level)}${'☆'.repeat(5 - tw.level)}</div></div><button class="x" id="pClose">✕</button></div>${rows}
      <button class="mode" id="pMode">🎯 Цель: ${modes[tw.mode]}</button>
      <div class="btns"><button id="pUp" class="up" ${tw.level >= 5 || S.gold < cost ? 'disabled' : ''}>${tw.level >= 5 ? 'МАКС. УРОВЕНЬ' : `⬆ Улучшить · 🪙 ${cost}`}</button><button id="pSell" class="sell">Продать +${Math.floor(tw.invested * 0.7)}</button></div>`;
    $('pClose').onclick = () => { S.selected = null; uiDirty = true; };
    $('pMode').onclick = () => { const ks = Object.keys(modes); tw.mode = ks[(ks.indexOf(tw.mode) + 1) % 4]; sfx.play('click'); uiDirty = true; };
    $('pUp').onclick = () => upgradeTower(tw);
    $('pSell').onclick = () => sellTower(tw);
  }
  p.classList.remove('hide');
}

function showHelp() {
  $('help').classList.remove('hide'); S.paused = true;
}
function closeHelp() { $('help').classList.add('hide'); S.paused = false; try { localStorage.setItem('castleDefense.tipSeen', '1'); } catch { } tipSeenMem = true; uiDirty = true; }
let tipSeenMem = false;
function tipSeen() { if (tipSeenMem) return true; try { return !!localStorage.getItem('castleDefense.tipSeen'); } catch { return false; } }

function showResult(win, stars) {
  const r = $('result'); r.classList.remove('hide');
  const nextOk = win && S.mapIdx < MAPS.length - 1 && !S.endless;
  r.innerHTML = `<div class="card big ${win ? 'win' : 'lose'}">
    <h1>${win ? '🏆 ПОБЕДА!' : '💀 ЗАМОК ПАЛ'}</h1>
    ${win ? `<div class="starsbig">${'★'.repeat(stars)}${'<span class="dim">★</span>'.repeat(3 - stars)}</div>` : ''}
    <p>${S.endless ? `Вы продержались <b>${Math.max(0, S.wave - (win ? 0 : 1))}</b> волн · рекорд <b>${save.best}</b>` : `Волн отражено: <b>${win ? S.map.waves : S.wave - 1}</b>`}</p>
    <p>Убито монстров: <b>${S.kills}</b> · Осталось жизней: <b>${S.lives}</b></p>
    <div class="btns"><button id="rAgain" class="primary">↻ Играть снова</button>${nextOk ? '<button id="rNext" class="primary">Следующая карта ▶</button>' : ''}<button id="rMenu">☰ В меню</button></div></div>`;
  $('rAgain').onclick = () => startGame(S.mapIdx, S.endless);
  if (nextOk) $('rNext').onclick = () => startGame(S.mapIdx + 1, false);
  $('rMenu').onclick = toMenu;
}

let menuSel = 0, menuEndless = false;
function toMenu() {
  S.mode = 'menu'; S.paused = false; $('result').classList.add('hide'); $('hud').classList.add('hide'); $('help').classList.add('hide');
  document.body.classList.add('menu'); $('menu').classList.remove('hide');
  buildWorld(menuSel); renderMenu();
}
function renderMenu() {
  const box = $('maps'); box.innerHTML = '';
  MAPS.forEach((m, i) => {
    const locked = i > 0 && save.stars[i - 1] === 0;
    const st = save.stars[i];
    const c = document.createElement('div'); c.className = 'mapcard' + (i === menuSel ? ' sel' : '') + (locked ? ' locked' : '');
    c.style.setProperty('--g', THEMES[m.theme].card);
    c.innerHTML = `<div class="mn">${m.name}</div><div class="md">${m.desc}</div><div class="mm"><span>${menuEndless ? '∞' : m.waves} волн</span><span>${'⚔'.repeat(m.diff)}</span></div><div class="mstars">${locked ? '🔒 пройдите предыдущую' : '★'.repeat(st) + '<span class="dim">' + '★'.repeat(3 - st) + '</span>'}</div>`;
    c.onclick = () => { if (locked) { toast('Сначала пройдите предыдущую карту', 'warn'); return; } sfx.play('click'); if (menuSel !== i) { menuSel = i; buildWorld(i); } renderMenu(); };
    box.appendChild(c);
  });
  $('endless').classList.toggle('on', menuEndless);
  $('endless').textContent = (menuEndless ? '☑' : '☐') + ` Бесконечный режим${save.best ? ` (рекорд: ${save.best})` : ''}`;
  $('btnPlay').onclick = () => { sfx.resume(); startGame(menuSel, menuEndless); };
}

// ============================== input ==============================
const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2(); const gplane = new THREE.Plane(new V3(0, 1, 0), 0);
const hoverBox = new THREE.Mesh(G.box(T * 0.96, 0.08, T * 0.96), basic(0x55ff88, { o: 0.55 })); hoverBox.visible = false; scene.add(hoverBox);
const rangeRing = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96), basic(0xffffff, { o: 0.9, add: true, side: THREE.DoubleSide })); rangeRing.rotation.x = -Math.PI / 2; rangeRing.visible = false; scene.add(rangeRing);
const rangeDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 64), basic(0xffffff, { o: 0.1, add: true, side: THREE.DoubleSide })); rangeDisc.rotation.x = -Math.PI / 2; rangeDisc.visible = false; scene.add(rangeDisc);
const abRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), basic(0xff7a2a, { o: 0.9, add: true, side: THREE.DoubleSide })); abRing.rotation.x = -Math.PI / 2; abRing.visible = false; scene.add(abRing);
const ghost = { group: null, type: null };

function pointerToWorld(ev) {
  mouse.set((ev.clientX / innerWidth) * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(mouse, camera); return ray.ray.intersectPlane(gplane, S.hoverWorld);
}
function updateHover(ev) {
  if (S.mode !== 'play') return;
  if (!pointerToWorld(ev)) { S.hoverTile = null; return; }
  const gx = x2gx(S.hoverWorld.x), gy = z2gy(S.hoverWorld.z);
  S.hoverTile = (gx >= 0 && gy >= 0 && gx < GW && gy < GH) ? { gx, gy } : null;
}
let down = null;
canvas.addEventListener('pointerdown', (ev) => { sfx.resume(); down = { x: ev.clientX, y: ev.clientY, yaw: cam.yaw, btn: ev.button, moved: false, touch: ev.pointerType === 'touch' }; canvas.setPointerCapture(ev.pointerId); updateHover(ev); });
canvas.addEventListener('pointermove', (ev) => {
  if (down && (down.btn === 2 || down.btn === 1 || (down.moved || Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 10)) && S.mode === 'play') {
    if (Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 10) down.moved = true;
    if (down.moved) cam.yaw = clamp(down.yaw - (ev.clientX - down.x) * 0.004, -0.6, 0.6);
  }
  if (!down || !down.touch) updateHover(ev);
});
canvas.addEventListener('pointerup', (ev) => {
  const d = down; down = null; if (!d || d.moved || S.mode !== 'play' || d.btn !== 0) return;
  updateHover(ev); onTap(d.touch);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => { cam.zoom = clamp(cam.zoom * (1 + e.deltaY * 0.001), 0.6, 1.25); e.preventDefault(); }, { passive: false });
let lastTap = null;
function onTap(touch) {
  if (S.paused) return;
  if (S.ability === 'meteor') {
    if (!S.hoverTile && !pointerOnGround()) return;
    castMeteor(S.hoverWorld.clone().setY(0)); S.ability = null; uiDirty = true; return;
  }
  const ht = S.hoverTile; if (!ht) { if (!S.placing) { S.selected = null; uiDirty = true; } return; }
  const tile = S.tiles[ht.gy][ht.gx];
  if (S.placing) {
    if (touch && !(lastTap && lastTap.gx === ht.gx && lastTap.gy === ht.gy)) { lastTap = ht; return; } // first tap = preview
    if (tile.tower) { S.placing = null; S.selected = tile.tower; uiDirty = true; return; }
    if (!canBuild(ht.gx, ht.gy)) { toast(tile.path ? 'Нельзя строить на дороге' : 'Тут занято', 'warn'); sfx.play('deny'); return; }
    if (placeTower(S.placing, ht.gx, ht.gy) && S.gold < TOWERS[S.placing].cost) { S.placing = null; hideTip(); }
    lastTap = null; return;
  }
  if (tile.tower) { S.selected = tile.tower; sfx.play('click'); uiDirty = true; cache.panel = null; }
  else { S.selected = null; uiDirty = true; }
}
function pointerOnGround() { return true; }

function updateCursors() {
  const ht = S.hoverTile; hoverBox.visible = rangeRing.visible = rangeDisc.visible = abRing.visible = false;
  if (S.mode !== 'play') return;
  // placing ghost
  if (S.placing && ht) {
    const ok = canBuild(ht.gx, ht.gy); const c = TOWERS[S.placing];
    hoverBox.visible = true; hoverBox.position.set(gx2x(ht.gx), 0.05, gy2z(ht.gy)); hoverBox.material.color.set(ok ? 0x55ff88 : 0xff5555);
    if (ok) {
      if (ghost.type !== S.placing) { if (ghost.group) dynamic.remove(ghost.group); const info = buildTower(S.placing, 1); ghost.group = info.group; ghost.type = S.placing; dynamic.add(ghost.group); }
      ghost.group.visible = true; ghost.group.position.set(gx2x(ht.gx), 0, gy2z(ht.gy));
      const st = towerStats(S.placing, 1); rangeRing.visible = rangeDisc.visible = true; rangeRing.position.copy(ghost.group.position).setY(0.12); rangeRing.scale.setScalar(st.range); rangeDisc.position.copy(rangeRing.position); rangeDisc.scale.setScalar(st.range);
    } else if (ghost.group) ghost.group.visible = false;
  } else if (ghost.group) ghost.group.visible = false;
  if (S.selected) {
    const st = towerStats(S.selected.type, S.selected.level);
    rangeRing.visible = rangeDisc.visible = true; rangeRing.position.copy(S.selected.pos).setY(0.12); rangeRing.scale.setScalar(st.range); rangeDisc.position.copy(rangeRing.position); rangeDisc.scale.setScalar(st.range);
    hoverBox.visible = true; hoverBox.position.set(S.selected.pos.x, 0.05, S.selected.pos.z); hoverBox.material.color.set(0xffd34a);
  }
  if (S.ability === 'meteor' && S.hoverWorld) { abRing.visible = true; abRing.position.set(S.hoverWorld.x, 0.2, S.hoverWorld.z); abRing.scale.setScalar(4.2); }
}

// ============================== buttons / keys ==============================
function setupUI() {
  $('btnWave').onclick = () => { startWave(); sfx.play('click'); };
  $('btnSpeed').onclick = () => { S.speed = S.speed >= 3 ? 1 : S.speed + 1; uiDirty = true; sfx.play('click'); };
  $('btnPause').onclick = () => { S.paused = !S.paused; uiDirty = true; };
  $('btnAuto').onclick = () => { S.auto = !S.auto; uiDirty = true; toast(S.auto ? 'Авто-волны включены' : 'Авто-волны выключены'); };
  $('btnSfx').onclick = () => { sfx.muted = !sfx.muted; sfx.applyMute(); uiDirty = true; };
  $('btnMusic').onclick = () => { sfx.toggleMusic(); uiDirty = true; };
  let menuArm = 0; $('btnMenu').onclick = () => { if (S.mode === 'over') return toMenu(); if (performance.now() - menuArm < 2500) { menuArm = 0; toMenu(); } else { menuArm = performance.now(); toast('Нажмите ☰ ещё раз — выйти в меню (прогресс потеряется)', 'warn'); } };
  $('btnHelp').onclick = showHelp; $('helpOk').onclick = closeHelp;
  $('ab-meteor').onclick = () => { if (S.cd.meteor > 0) { toast('Метеорит перезаряжается', 'warn'); return; } S.ability = S.ability === 'meteor' ? null : 'meteor'; S.placing = null; S.selected = null; if (S.ability) toast('Нажмите на карту, куда упадёт метеорит'); uiDirty = true; };
  $('ab-freeze').onclick = () => { if (S.cd.freeze > 0) { toast('Буря перезаряжается', 'warn'); return; } castFreeze(); uiDirty = true; };
  $('endless').onclick = () => { menuEndless = !menuEndless; sfx.play('click'); renderMenu(); };
  $('btnHow').onclick = () => { $('help').classList.remove('hide'); };
  addEventListener('keydown', (e) => {
    if (S.mode !== 'play') return;
    const k = e.key.toLowerCase();
    if (k === ' ') { startWave(); e.preventDefault(); }
    else if (k >= '1' && k <= '4') selectPlacing(Object.keys(TOWERS)[+k - 1]);
    else if (k === 'escape') { S.placing = null; S.selected = null; S.ability = null; hideTip(); uiDirty = true; }
    else if (k === 'u' && S.selected) upgradeTower(S.selected);
    else if (k === 's' && S.selected) sellTower(S.selected);
    else if (k === 'p') { S.paused = !S.paused; uiDirty = true; }
    else if (k === 'f') { S.speed = S.speed >= 3 ? 1 : S.speed + 1; uiDirty = true; }
    else if (k === 'q') $('ab-meteor').click(); else if (k === 'w') $('ab-freeze').click();
  });
  addEventListener('resize', onResize);
}
function onResize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(w / 2, h / 2); fitCamera();
}

// ============================== main loop ==============================
const clock = new THREE.Clock(); let lastUI = 0;
function frame() {
  requestAnimationFrame(frame);
  let dt = Math.min(clock.getDelta(), 0.1);
  S.time += dt; const t = S.time;
  if (S.mode === 'play' || S.mode === 'over') {
    if (!S.paused) {
      const steps = S.speed; const sdt = dt;
      for (let i = 0; i < steps; i++) {
        const d = sdt; if (S.mode === 'play') { updateWaves(d); S.cd.meteor = Math.max(0, S.cd.meteor - d); S.cd.freeze = Math.max(0, S.cd.freeze - d); }
        updateEnemies(d); updateTowers(d, t); updateProjs(d);
      }
      updateParticles(dt * Math.min(S.speed, 2));
    }
  } else { updateParticles(dt); }
  if (portal) portal.userData.swirl.uniforms.t.value = t;
  if (castle) { castle.userData.flag.rotation.y = Math.sin(t * 3) * 0.25; }
  updateAmbient(dt, t);
  updateCamera(dt, t); updateCursors();
  if (S.mode === 'menu') {
    if (Math.random() < dt * 8 && portal) emit(new V3(portal.position.x, 2.2, portal.position.z + (Math.random() - 0.5) * 3), 1, { color: 0xc060ff, speed: 1.5, life: 1, size: 0.2, up: 1 });
  } else if (portal && Math.random() < dt * 20) emit(new V3(portal.position.x + 0.5, 0.5 + Math.random() * 3.5, portal.position.z + (Math.random() - 0.5) * 3), 1, { color: 0xc060ff, speed: 1, life: 0.9, size: 0.18, vx: 1.5 });
  if (castle && S.mode === 'play' && S.lives < S.maxLives * 0.4 && Math.random() < dt * 6) emit(new V3(castle.position.x + 1 + Math.random() * 2, 6 + Math.random(), castle.position.z + (Math.random() - 0.5) * 3), 1, { color: 0x444444, speed: 1, life: 1.6, size: 0.7, size1: 1.4, up: 1, bright: 0.5 });
  if (uiDirty || t - lastUI > 0.2) { if (S.mode !== 'menu') updateUI(); uiDirty = false; lastUI = t; }
  composer.render();
}

// ============================== boot ==============================
setupUI(); onResize();
buildWorld(0); renderMenu();
document.body.classList.add('menu');
frame();
function simulate(sec, dt = 0.05) {
  for (let t = 0; t < sec && S.mode === 'play'; t += dt) {
    S.time += dt; updateWaves(dt); S.cd.meteor = Math.max(0, S.cd.meteor - dt); S.cd.freeze = Math.max(0, S.cd.freeze - dt);
    updateEnemies(dt); updateTowers(dt, S.time); updateProjs(dt);
  }
}
window.__td = { simulate, S, startGame, placeTower, startWave, upgradeTower, castMeteor, castFreeze, spawnEnemy, cam, camera, scene, toMenu, save };
