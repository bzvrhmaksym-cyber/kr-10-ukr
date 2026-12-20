import * as THREE from 'three';
import { G, M, mk, glow, basic } from './util.js';

const LV_COLORS = [0x58c46a, 0x4aa3ff, 0xb070ff, 0xff9c3a, 0xffd34a];

// =====================================================================
//  TOWERS
// =====================================================================
export function buildTower(type, lvl) {
  const g = new THREE.Group();
  const head = new THREE.Group();
  head.name = 'head';
  g.add(head);
  const accent = LV_COLORS[lvl - 1];
  const info = { head, muzzle: null, rotates: true, anim: null, barrels: [] };

  // plinth
  mk(G.cyl(1.05, 1.2, 0.3, 16), M(0x6c6f75), g, 0, 0.15, 0);
  mk(G.cyl(0.95, 1.05, 0.12, 16), M(0x8a8d94), g, 0, 0.34, 0);

  if (type === 'archer') {
    const h = 1.0 + lvl * 0.32;
    mk(G.cyl(0.62, 0.8, h, 10), M(0xa2a4ab), g, 0, 0.4 + h / 2, 0);
    // wooden bands
    mk(G.cyl(0.66, 0.66, 0.1, 10), M(0x7a5232), g, 0, 0.55, 0);
    mk(G.cyl(0.64, 0.64, 0.1, 10), M(0x7a5232), g, 0, 0.4 + h * 0.62, 0);
    // arrow slits
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + 0.4;
      mk(G.box(0.08, 0.34, 0.08), M(0x1e1e22), g, Math.sin(a) * 0.72, 0.4 + h * 0.4, Math.cos(a) * 0.72).rotation.y = a;
    }
    const top = 0.4 + h;
    mk(G.cyl(0.98, 0.7, 0.2, 10), M(0x7a5232), g, 0, top + 0.1, 0);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      mk(G.box(0.22, 0.28, 0.16), M(0xb0b2b8), g, Math.sin(a) * 0.9, top + 0.34, Math.cos(a) * 0.9).rotation.y = a;
    }
    // banner
    const pole = mk(G.cyl(0.03, 0.03, 0.9, 5), M(0x3b2a1a), g, -0.85, top + 0.5, -0.1);
    mk(G.box(0.02, 0.4, 0.55), M(accent, { e: accent, ei: 0.25 }), g, -0.85, top + 0.75, 0.2);
    head.position.set(0, top + 0.22, 0);
    // crossbow
    mk(G.box(0.16, 0.12, 0.95), M(0x6b4423), head, 0, 0.32, 0.25);
    const arm1 = mk(G.box(0.8, 0.07, 0.08), M(0x4a2f17), head, 0.32, 0.32, 0.62); arm1.rotation.y = 0.5;
    const arm2 = mk(G.box(0.8, 0.07, 0.08), M(0x4a2f17), head, -0.32, 0.32, 0.62); arm2.rotation.y = -0.5;
    mk(G.box(0.03, 0.03, 0.78), M(0xdddddd), head, 0, 0.33, 0.55);
    // arrow loaded
    mk(G.cyl(0.02, 0.02, 0.7, 4), M(0xcaa86a), head, 0, 0.4, 0.5).rotation.x = Math.PI / 2;
    // archer(s)
    const archerAt = (x, z, col) => {
      mk(G.box(0.32, 0.42, 0.26), M(col), head, x, 0.3, z);
      mk(G.sph(0.14, 8), M(0xe8c39a), head, x, 0.62, z);
      mk(G.cone(0.17, 0.2, 8), M(0x2f5d2f), head, x, 0.78, z);
    };
    archerAt(0, -0.25, accent);
    if (lvl >= 3) archerAt(0.42, -0.1, 0x2e5f9a);
    if (lvl >= 5) { archerAt(-0.42, -0.1, 0x9a2e2e); mk(G.cone(0.9, 0.5, 10), M(0xffd34a, { m: 0.6, r: 0.3 }), g, 0, top + 1.55, 0).visible = false; }
    info.muzzle = new THREE.Object3D(); info.muzzle.position.set(0, 0.4, 0.95); head.add(info.muzzle);
  }

  if (type === 'cannon') {
    const r = 0.92 + lvl * 0.03, h = 0.7 + lvl * 0.12;
    mk(G.cyl(r * 0.92, r, h, 14), M(0x5d6068), g, 0, 0.4 + h / 2, 0);
    mk(G.cyl(r + 0.05, r + 0.05, 0.1, 14), M(0x3d3f44), g, 0, 0.55, 0);
    const top = 0.4 + h;
    mk(G.cyl(r + 0.12, r * 0.92, 0.18, 14), M(0x7b7e86), g, 0, top + 0.09, 0);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      mk(G.box(0.24, 0.22, 0.2), M(0x8b8e96), g, Math.sin(a) * (r + 0.02), top + 0.28, Math.cos(a) * (r + 0.02)).rotation.y = a;
    }
    // rivets / gold trim
    mk(G.torus(r + 0.04, 0.04, 6, 20), M(accent, { m: 0.6, r: 0.35, e: accent, ei: 0.15 }), g, 0, 0.4 + h * 0.5, 0).rotation.x = Math.PI / 2;
    head.position.set(0, top + 0.2, 0);
    // carriage
    mk(G.box(0.95, 0.14, 0.95), M(0x5a3a1e), head, 0, 0.0, 0);
    for (const s of [-1, 1]) {
      mk(G.box(0.1, 0.4, 0.8), M(0x6b4423), head, s * 0.42, 0.22, 0);
      const w = mk(G.cyl(0.26, 0.26, 0.09, 12), M(0x3a2a18), head, s * 0.55, 0.1, -0.15); w.rotation.z = Math.PI / 2;
    }
    const n = lvl >= 4 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const bx = n === 1 ? 0 : (i === 0 ? -0.2 : 0.2);
      const barrel = new THREE.Group(); barrel.position.set(bx, 0.42, 0);
      const len = 1.1 + lvl * 0.1, br = 0.19 + lvl * 0.025;
      const tube = mk(G.cyl(br * 0.8, br, len, 14), M(0x1c1d22, { m: 0.7, r: 0.35 }), barrel, 0, 0, len * 0.35);
      tube.rotation.x = Math.PI / 2;
      const ring = mk(G.cyl(br * 0.86, br * 0.86, 0.1, 14), M(accent, { m: 0.7, r: 0.3 }), barrel, 0, 0, len * 0.75); ring.rotation.x = Math.PI / 2;
      mk(G.sph(br * 1.05, 10), M(0x1c1d22, { m: 0.7, r: 0.35 }), barrel, 0, 0, -len * 0.15);
      mk(G.cyl(br * 0.55, br * 0.55, 0.05, 12), M(0x000000), barrel, 0, 0, len * 0.35 + len * 0.5 - 0.02).rotation.x = Math.PI / 2;
      head.add(barrel);
      info.barrels.push(barrel);
      const mz = new THREE.Object3D(); mz.position.set(0, 0, len * 0.9); barrel.add(mz);
      if (i === 0) info.muzzle = mz;
      barrel.userData.muzzle = mz;
    }
    // cannonballs pile
    for (let i = 0; i < 3; i++) mk(G.sph(0.11, 8), M(0x222226, { m: 0.6 }), head, -0.5 + i * 0.12, 0.12, -0.55 - (i % 2) * 0.1);
  }

  if (type === 'frost') {
    const h = 0.8 + lvl * 0.14;
    mk(G.cyl(0.78, 0.95, 0.5, 6), M(0xb8d8ea), g, 0, 0.55, 0);
    mk(G.cyl(0.36, 0.55, h, 6), M(0x9fc4de), g, 0, 0.8 + h / 2, 0);
    mk(G.torus(0.55, 0.05, 6, 6), M(accent, { e: accent, ei: 0.5 }), g, 0, 0.9, 0).rotation.x = Math.PI / 2;
    // snow caps
    mk(G.cone(0.5, 0.25, 6), M(0xf2fbff), g, 0, 0.88 + h * 0.55, 0).visible = false;
    const top = 0.8 + h;
    head.position.set(0, top + 0.55, 0);
    const crystalMat = glow(0x6fe0ff, 1.5, { t: true, o: 0.92 });
    const crystal = mk(G.oct(0.34 + lvl * 0.045), crystalMat, head, 0, 0, 0, false);
    crystal.scale.y = 1.7;
    const orbit = new THREE.Group(); head.add(orbit);
    const shards = 2 + lvl;
    for (let i = 0; i < shards; i++) {
      const a = i / shards * Math.PI * 2;
      const s = mk(G.oct(0.12), glow(0xbdf3ff, 1.3), orbit, Math.sin(a) * 0.78, Math.sin(a * 2) * 0.12, Math.cos(a) * 0.78, false);
      s.scale.y = 1.6;
    }
    const ring = mk(G.torus(0.62, 0.025, 6, 28), glow(0x9fefff, 1.2), head, 0, -0.1, 0, false);
    ring.rotation.x = Math.PI / 2.4;
    info.muzzle = new THREE.Object3D(); head.add(info.muzzle);
    info.rotates = false;
    info.anim = (t, dt, tw) => {
      orbit.rotation.y += dt * (1.2 + lvl * 0.2);
      crystal.rotation.y += dt * 0.8;
      ring.rotation.z += dt * 1.5;
      head.position.y = top + 0.55 + Math.sin(t * 2 + tw.phase) * 0.08;
      crystalMat.emissiveIntensity = 1.3 + Math.sin(t * 3 + tw.phase) * 0.35 + tw.flash * 2;
    };
  }

  if (type === 'tesla') {
    const h = 1.1 + lvl * 0.16;
    mk(G.cyl(0.8, 0.9, 0.4, 8), M(0x363a45, { m: 0.6, r: 0.4 }), g, 0, 0.5, 0);
    mk(G.cyl(0.3, 0.42, h, 8), M(0xb87333, { m: 0.85, r: 0.3 }), g, 0, 0.7 + h / 2, 0);
    const rings = lvl + 2;
    for (let i = 0; i < rings; i++) {
      const y = 0.85 + (h - 0.3) * i / (rings - 1);
      const rr = 0.46 - (i / rings) * 0.1;
      mk(G.torus(rr, 0.07, 6, 18), M(0xd98b4a, { m: 0.9, r: 0.25 }), g, 0, y, 0).rotation.x = Math.PI / 2;
    }
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const p = mk(G.box(0.07, 0.6, 0.07), M(0x4a4e5c, { m: 0.8 }), g, Math.sin(a) * 0.38, 0.7 + h + 0.1, Math.cos(a) * 0.38);
      p.rotation.set(Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35);
      mk(G.sph(0.06, 6), glow(0xd9c2ff, 1.8), p, 0, 0.32, 0, false);
    }
    const top = 0.7 + h + 0.35;
    head.position.set(0, top, 0);
    const orbMat = glow(0xb98cff, 2.0);
    const orb = mk(G.sph(0.28 + lvl * 0.03, 14), orbMat, head, 0, 0, 0, false);
    const halo = mk(G.sph(0.45 + lvl * 0.04, 12), basic(0xb98cff, { o: 0.18, add: true }), head, 0, 0, 0, false);
    info.muzzle = new THREE.Object3D(); head.add(info.muzzle);
    info.rotates = false;
    info.anim = (t, dt, tw) => {
      const f = 1.6 + Math.sin(t * 9 + tw.phase) * 0.5 + (Math.random() < 0.06 ? 1 : 0) + tw.flash * 3;
      orbMat.emissiveIntensity = f;
      halo.scale.setScalar(1 + Math.sin(t * 5 + tw.phase) * 0.1 + tw.flash * 0.3);
      orb.rotation.y += dt * 2;
    };
  }

  // level pips
  for (let i = 0; i < lvl; i++) {
    const a = Math.PI + (i - (lvl - 1) / 2) * 0.42;
    const p = mk(G.oct(0.09), glow(0xffd34a, 1.4), g, Math.sin(a) * 1.18, 0.42, Math.cos(a) * 1.18, false);
    p.scale.y = 1.4;
  }
  info.group = g;
  return info;
}

// =====================================================================
//  ENEMIES
// =====================================================================
function limb(parent, x, y, z, w, h, d, color, hOff) {
  const piv = new THREE.Group(); piv.position.set(x, y, z);
  mk(G.box(w, h, d), M(color), piv, 0, -(hOff ?? h / 2), 0);
  parent.add(piv); return piv;
}

function humanoid(o) {
  const root = new THREE.Group();
  const b = o.bulk ?? 1;
  const body = new THREE.Group(); root.add(body);
  const parts = { body };
  mk(G.box(0.5 * b, 0.55 * b, 0.3 * b), M(o.cloth), body, 0, 0.78, 0);
  if (o.belly) mk(G.sph(0.3 * b, 8), M(o.cloth), body, 0, 0.7, 0.1);
  // head
  const head = new THREE.Group(); head.position.set(0, 1.28 * (0.9 + 0.1 * b), 0); body.add(head);
  mk(G.box(0.34 * b, 0.32 * b, 0.32 * b), M(o.skin), head, 0, 0, 0);
  mk(G.box(0.08, 0.06, 0.04), M(0xffe14a, { e: 0xffd000, ei: 1.5 }), head, -0.09 * b, 0.04, 0.17 * b, false);
  mk(G.box(0.08, 0.06, 0.04), M(0xffe14a, { e: 0xffd000, ei: 1.5 }), head, 0.09 * b, 0.04, 0.17 * b, false);
  mk(G.box(0.2 * b, 0.05, 0.04), M(0x1a0f0f), head, 0, -0.1, 0.17 * b, false);
  if (o.ears) for (const s of [-1, 1]) {
    const e = mk(G.cone(0.07, 0.3, 4), M(o.skin), head, s * 0.24, 0.06, 0, false); e.rotation.z = -s * 1.2;
  }
  if (o.tusks) for (const s of [-1, 1]) mk(G.cone(0.04, 0.16, 4), M(0xf2ecd0), head, s * 0.1, -0.14, 0.17 * b, false);
  if (o.helmet) {
    mk(G.box(0.4 * b, 0.2, 0.38 * b), M(o.helmet, { m: 0.8, r: 0.3 }), head, 0, 0.17, 0);
    if (o.plume) mk(G.box(0.06, 0.2, 0.34), M(o.plume), head, 0, 0.35, -0.02);
  }
  if (o.horns) for (const s of [-1, 1]) {
    const h = mk(G.cone(0.07, 0.34, 5), M(0xe8e0c0), head, s * 0.2, 0.22, 0, false); h.rotation.z = -s * 0.5;
  }
  parts.legL = limb(body, -0.14 * b, 0.55, 0, 0.17 * b, 0.55, 0.17 * b, o.legs ?? o.cloth);
  parts.legR = limb(body, 0.14 * b, 0.55, 0, 0.17 * b, 0.55, 0.17 * b, o.legs ?? o.cloth);
  parts.armL = limb(body, -0.33 * b, 1.02, 0, 0.14 * b, 0.5, 0.14 * b, o.skin, 0.2);
  parts.armR = limb(body, 0.33 * b, 1.02, 0, 0.14 * b, 0.5, 0.14 * b, o.skin, 0.2);
  // weapon
  const hand = new THREE.Group(); hand.position.set(0, -0.42, 0.05); parts.armR.add(hand);
  if (o.weapon === 'dagger') {
    mk(G.box(0.05, 0.3, 0.05), M(0xcfd3d8, { m: 0.8 }), hand, 0, -0.1, 0.12).rotation.x = -1.2;
  } else if (o.weapon === 'axe') {
    mk(G.box(0.07, 0.8, 0.07), M(0x5a3a1e), hand, 0, 0.1, 0.1);
    mk(G.box(0.4, 0.3, 0.06), M(0x9aa0a8, { m: 0.8 }), hand, 0.15, 0.42, 0.1);
  } else if (o.weapon === 'sword') {
    mk(G.box(0.07, 0.9, 0.04), M(0xd8dde5, { m: 0.9, r: 0.2 }), hand, 0, 0.3, 0.12);
    mk(G.box(0.3, 0.06, 0.06), M(0x3a3a3a), hand, 0, -0.1, 0.12);
  } else if (o.weapon === 'club') {
    mk(G.cyl(0.14, 0.07, 1.1, 7), M(0x6b4a2a), hand, 0, 0.35, 0.15);
    for (let i = 0; i < 4; i++) mk(G.cone(0.04, 0.12, 4), M(0x9aa0a8), hand, Math.sin(i * 1.6) * 0.14, 0.65 + i * 0.07, 0.15 + Math.cos(i * 1.6) * 0.14);
  }
  if (o.shield) {
    const sh = mk(G.box(0.08, 0.6, 0.45), M(0x6c7280, { m: 0.8, r: 0.35 }), parts.armL, -0.1, -0.3, 0.05);
    mk(G.box(0.1, 0.12, 0.12), M(0xc23838), sh, -0.02, 0, 0);
  }
  if (o.spikes) for (let i = 0; i < 5; i++) mk(G.cone(0.1, 0.3, 5), M(0x8a8f96), body, (i - 2) * 0.17, 1.15 - Math.abs(i - 2) * 0.05, -0.2).rotation.x = -0.9;
  root.userData.parts = parts;
  root.userData.type = 'humanoid';
  return root;
}

function wolf() {
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const fur = 0x7d7f86, dark = 0x4c4e55;
  mk(G.box(0.4, 0.4, 0.95), M(fur), body, 0, 0.55, 0);
  mk(G.box(0.46, 0.45, 0.4), M(dark), body, 0, 0.6, 0.3);
  const head = new THREE.Group(); head.position.set(0, 0.7, 0.62); body.add(head);
  mk(G.box(0.3, 0.28, 0.3), M(fur), head, 0, 0, 0);
  mk(G.box(0.18, 0.15, 0.25), M(dark), head, 0, -0.06, 0.24);
  mk(G.box(0.1, 0.04, 0.06), M(0x111111), head, 0, -0.01, 0.38, false);
  for (const s of [-1, 1]) {
    mk(G.cone(0.07, 0.2, 4), M(dark), head, s * 0.1, 0.22, -0.03, false);
    mk(G.box(0.05, 0.05, 0.03), M(0xff3a2a, { e: 0xff2200, ei: 1.8 }), head, s * 0.09, 0.04, 0.16, false);
  }
  const tail = mk(G.cone(0.08, 0.5, 5), M(dark), body, 0, 0.62, -0.6); tail.rotation.x = -1.9;
  const legs = [];
  for (const [x, z] of [[-0.14, 0.35], [0.14, 0.35], [-0.14, -0.35], [0.14, -0.35]]) {
    legs.push(limb(body, x, 0.42, z, 0.12, 0.42, 0.12, dark));
  }
  root.userData.parts = { body, legs, tail };
  root.userData.type = 'wolf';
  return root;
}

function bat() {
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  mk(G.sph(0.22, 8), M(0x6a4a86), body, 0, 0, 0).scale.set(1, 0.9, 1.3);
  const head = mk(G.sph(0.15, 8), M(0x7a5a96), body, 0, 0.08, 0.28);
  for (const s of [-1, 1]) {
    mk(G.cone(0.05, 0.15, 4), M(0x2c2038), head, s * 0.09, 0.14, 0, false);
    mk(G.sph(0.03, 6), glow(0xff2a2a, 2.2), head, s * 0.06, 0.03, 0.12, false);
  }
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(s * 0.15, 0.05, 0); body.add(w);
    const mem = mk(G.box(0.6, 0.03, 0.4), M(0x7a4aa8, { side: THREE.DoubleSide }), w, s * 0.4, 0, -0.05);
    const mem2 = mk(G.box(0.5, 0.03, 0.35), M(0x8a58bd, { side: THREE.DoubleSide }), w, s * 0.95, 0, 0.0);
    mem2.rotation.y = s * 0.2;
    wings.push({ w, s });
  }
  root.userData.parts = { body, wings };
  root.userData.type = 'bat';
  return root;
}

export const ENEMY_DEFS = {
  goblin: { name: 'Гоблин', hp: 40, speed: 2.4, reward: 5, armor: 0, life: 1, flying: false, icon: '👺', build: () => humanoid({ skin: 0x6fbf4a, cloth: 0x7a5232, ears: true, weapon: 'dagger', scale: 1, legs: 0x4b3a22 }), scale: 1.25, hbar: 2.3 },
  wolf: { name: 'Волк', hp: 32, speed: 4.4, reward: 6, armor: 0, life: 1, flying: false, icon: '🐺', build: wolf, scale: 1.4, hbar: 1.8 },
  orc: { name: 'Орк', hp: 170, speed: 1.75, reward: 13, armor: 3, life: 2, flying: false, icon: '👹', build: () => humanoid({ skin: 0x4c8a3c, cloth: 0x5a3b28, bulk: 1.35, tusks: true, weapon: 'axe', belly: true, legs: 0x3b2a1c }), scale: 1.5, hbar: 2.9 },
  bat: { name: 'Летучая мышь', hp: 36, speed: 3.3, reward: 7, armor: 0, life: 1, flying: true, icon: '🦇', build: bat, scale: 1.6, hbar: 1.4, height: 3.0 },
  knight: { name: 'Тёмный рыцарь', hp: 340, speed: 1.55, reward: 24, armor: 7, life: 3, flying: false, icon: '🛡️', build: () => humanoid({ skin: 0x8c8f99, cloth: 0x41454f, helmet: 0x5b6070, plume: 0xc23030, weapon: 'sword', shield: true, bulk: 1.25, legs: 0x30333b }), scale: 1.55, hbar: 3.1 },
  troll: { name: 'Тролль-босс', hp: 2100, speed: 1.1, reward: 240, armor: 5, life: 6, flying: false, boss: true, icon: '👑', build: () => humanoid({ skin: 0x7f93a8, cloth: 0x4a3a35, bulk: 1.9, horns: true, tusks: true, weapon: 'club', belly: true, spikes: true, legs: 0x3a2f2c }), scale: 2.3, hbar: 4.4 },
};

export function animateEnemy(model, phase, moving, t) {
  const p = model.userData.parts;
  const ty = model.userData.type;
  if (ty === 'humanoid') {
    const s = Math.sin(phase) * 0.85 * moving;
    p.legL.rotation.x = s; p.legR.rotation.x = -s;
    p.armL.rotation.x = -s * 0.9; p.armR.rotation.x = s * 0.5 - 0.5 * moving;
    p.body.position.y = Math.abs(Math.sin(phase)) * 0.07 * moving;
    p.body.rotation.z = Math.sin(phase) * 0.06 * moving;
  } else if (ty === 'wolf') {
    const s = Math.sin(phase) * 0.9 * moving;
    p.legs[0].rotation.x = s; p.legs[1].rotation.x = -s; p.legs[2].rotation.x = -s; p.legs[3].rotation.x = s;
    p.body.position.y = Math.abs(Math.sin(phase * 2)) * 0.06 * moving;
    p.tail.rotation.z = Math.sin(phase * 1.5) * 0.4;
  } else if (ty === 'bat') {
    for (const w of p.wings) w.w.rotation.z = Math.sin(phase * 2.6) * 0.8 * w.s;
    p.body.position.y = Math.sin(phase * 1.3) * 0.12;
  }
}

// =====================================================================
//  CASTLE & PORTAL
// =====================================================================
export function buildCastle(themeAccent = 0x2e6fd0) {
  const g = new THREE.Group();
  const stone = M(0xb7b4ac), stoneD = M(0x8f8c85), roofC = M(themeAccent, { r: 0.55 });
  mk(G.box(8, 0.6, 9), M(0x77746d), g, 0, 0.3, 0);
  // main wall (faces -x ; gate on -x side)
  mk(G.box(4.2, 3.2, 6), stone, g, 0.5, 2.2, 0);
  for (let i = 0; i < 7; i++) mk(G.box(0.5, 0.5, 0.7), stone, g, -1.4, 4.05, -2.5 + i * 0.83);
  // gate
  mk(G.box(0.4, 2.2, 1.9), M(0x2a1d12), g, -1.7, 1.7, 0);
  mk(G.cyl(0.95, 0.95, 0.4, 14, 1, false, 0, Math.PI), M(0x2a1d12), g, -1.7, 2.8, 0).rotation.set(0, 0, Math.PI / 2);
  mk(G.box(0.1, 2.0, 0.08), M(0x6b6b6b, { m: 0.8 }), g, -1.95, 1.7, 0.4);
  mk(G.box(0.1, 2.0, 0.08), M(0x6b6b6b, { m: 0.8 }), g, -1.95, 1.7, -0.4);
  // keep
  mk(G.box(2.6, 2.4, 2.6), stone, g, 1.4, 5.2, 0);
  mk(G.cone(2.1, 2.4, 4), roofC, g, 1.4, 7.6, 0).rotation.y = Math.PI / 4;
  const flagPole = mk(G.cyl(0.05, 0.05, 1.8, 6), M(0x3a2a1a), g, 1.4, 9.7, 0);
  const flag = mk(G.box(0.05, 0.6, 1.0), M(0xffd34a, { e: 0xffb000, ei: 0.4 }), g, 1.4, 10.3, 0.55);
  // corner towers
  const corner = (x, z, h) => {
    mk(G.cyl(0.95, 1.1, h, 10), stone, g, x, h / 2 + 0.5, z);
    mk(G.cyl(1.2, 1.0, 0.35, 10), stoneD, g, x, h + 0.65, z);
    mk(G.cone(1.25, 1.7, 10), roofC, g, x, h + 1.7, z);
    mk(G.box(0.14, 0.4, 0.1), M(0x111111), g, x - 0.9, h * 0.6, z);
  };
  corner(-1.6, -3.4, 4.2); corner(-1.6, 3.4, 4.2); corner(2.6, -3.4, 3.6); corner(2.6, 3.4, 3.6);
  // torches near gate
  for (const z of [-1.4, 1.4]) {
    mk(G.cyl(0.05, 0.05, 0.7, 5), M(0x3a2a1a), g, -1.95, 2.3, z);
    mk(G.sph(0.14, 6), glow(0xff9a3a, 2.4), g, -1.95, 2.75, z, false);
  }
  g.userData.flag = flag;
  return g;
}

export function buildPortal() {
  const g = new THREE.Group();
  const st = M(0x4a4350, { r: 0.7 });
  for (const s of [-1, 1]) {
    mk(G.box(0.7, 4.2, 0.7), st, g, 0, 2.1, s * 1.7);
    mk(G.cone(0.55, 0.9, 4), M(0x7a1f2a), g, 0, 4.6, s * 1.7).rotation.y = Math.PI / 4;
  }
  mk(G.box(0.8, 0.7, 4.4), st, g, 0, 4.2, 0);
  mk(G.box(1.2, 0.5, 5), M(0x38323f), g, 0, 0.25, 0);
  const swirlMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float t;
      void main(){ vec2 p = vUv*2.0-1.0; float r = length(p); float a = atan(p.y,p.x);
        float sw = 0.5+0.5*sin(a*3.0 - r*9.0 + t*3.0);
        float edge = smoothstep(1.0,0.75,r);
        vec3 c = mix(vec3(0.5,0.05,0.7), vec3(1.0,0.35,0.5), sw) * (0.6+1.6*(1.0-r));
        gl_FragColor = vec4(c*edge*1.4, edge*0.95); }`,
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.75, 32), swirlMat);
  disc.rotation.y = Math.PI / 2; disc.position.set(0, 2.1, 0);
  // fit inside arch: stretch vertically
  disc.scale.set(1, 1.1, 1);
  g.add(disc);
  g.userData.swirl = swirlMat;
  return g;
}
