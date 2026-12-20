export const T = 2, GW = 18, GH = 12;

export const THEMES = {
  meadow: {
    skyTop: 0x3f86d6, skyBot: 0xcfe8ff, fog: 0xbcdcf2, sun: 0xfff0d2, sunI: 3.0, hemiSky: 0xcfe6ff, hemiGround: 0x5a7d3a, hemi: 1.0, bloom: 0.35, exposure: 1.05,
    grassA: 0x5aa03e, grassB: 0x6db248, path: 0xc2a074, path2: 0xa8865c, outer: 0x4d8a36, rock: 0x7d7f78, peak: 0xe8eef2, tuft: 0x7fc455,
    tree: 'round', leaf: 0x3f8f3a, leaf2: 0x57a845, treeDensity: 0.82, flowers: true, ambient: 'firefly', ambientColor: 0xfff2a0, castle: 0x2e6fd0,
    card: 'linear-gradient(135deg,#78c850,#2d7a3a)',
  },
  volcanic: {
    skyTop: 0x2a1015, skyBot: 0xff8a40, fog: 0x6a3320, sun: 0xffb27a, sunI: 3.4, hemiSky: 0xffb08a, hemiGround: 0x5a3020, hemi: 1.25, bloom: 0.5, exposure: 1.3,
    grassA: 0x3b2f2b, grassB: 0x483a33, path: 0xb89c86, path2: 0x9c8070, outer: 0x3d302b, rock: 0x4a3c37, peak: 0x6a5048, tuft: 0x6b5446,
    tree: 'dead', leaf: 0x1d1613, leaf2: 0x2a1e19, treeDensity: 0.5, special: 'lava', ambient: 'ember', ambientColor: 0xff8a2a, castle: 0xc23030,
    card: 'linear-gradient(135deg,#ff7a32,#5a1c10)',
  },
  frost: {
    skyTop: 0x5b86b8, skyBot: 0xe8f3ff, fog: 0xd6e6f4, sun: 0xeaf4ff, sunI: 2.6, hemiSky: 0xd8ecff, hemiGround: 0x8fa6bf, hemi: 1.15, bloom: 0.4, exposure: 1.0,
    grassA: 0xe2edf5, grassB: 0xf2f8fc, path: 0x8da7c2, path2: 0x6f8aa6, outer: 0xdce8f2, rock: 0x8e9db0, peak: 0xffffff, tuft: 0xcfe0ee,
    tree: 'pine', leaf: 0x2f6b55, leaf2: 0xeaf5f8, treeDensity: 0.85, special: 'ice', ambient: 'snow', ambientColor: 0xffffff, castle: 0x3a7fb8,
    card: 'linear-gradient(135deg,#9fd0f0,#3a5f8a)',
  },
};

export const MAPS = [
  { name: 'Изумрудная долина', desc: 'Спокойные луга. Идеально для первых побед.', theme: 'meadow', waves: 12, gold: 280, lives: 20, diff: 1,
    pts: [[0, 2], [5, 2], [5, 8], [10, 8], [10, 3], [15, 3], [15, 9], [17, 9]] },
  { name: 'Пепельные земли', desc: 'Лавовые поля. Враги крепче, волны гуще.', theme: 'volcanic', waves: 15, gold: 320, lives: 20, diff: 2,
    pts: [[0, 9], [4, 9], [4, 3], [8, 3], [8, 8], [12, 8], [12, 2], [17, 2]] },
  { name: 'Ледяная цитадель', desc: 'Вечная зима. Длинный путь и толпы монстров.', theme: 'frost', waves: 18, gold: 380, lives: 18, diff: 3,
    pts: [[0, 5], [3, 5], [3, 1], [7, 1], [7, 10], [11, 10], [11, 4], [14, 4], [14, 10], [17, 10]] },
];

export const TOWERS = {
  archer: { name: 'Лучники', icon: '🏹', cost: 60, up: [55, 95, 160, 270], dmg: 11, rate: 0.55, range: 5.8,
    desc: 'Быстрая стрельба по одной цели, бьёт и по воздуху. С 3 ур. — 2 стрелы, с 5 ур. — 3. Слабы против брони.' },
  cannon: { name: 'Пушка', icon: '💣', cost: 100, up: [85, 140, 230, 380], dmg: 48, rate: 1.7, range: 5.4,
    desc: 'Взрывной урон по площади. Не бьёт летающих. Хороша против толп и орков.' },
  frost: { name: 'Ледяной маг', icon: '❄️', cost: 90, up: [75, 125, 200, 330], dmg: 7, rate: 0.85, range: 5.6,
    desc: 'Замедляет врагов (в т.ч. летающих). С 4 ур. замораживает область. Отлично в связке.' },
  tesla: { name: 'Тесла-башня', icon: '⚡', cost: 140, up: [120, 190, 300, 480], dmg: 30, rate: 1.1, range: 4.8,
    desc: 'Цепная молния по нескольким целям, игнорирует броню. Лучшая против рыцарей и боссов.' },
};

export function towerStats(type, lvl) {
  const c = TOWERS[type], k = lvl - 1;
  const s = { dmg: c.dmg * (1 + 0.8 * k + 0.05 * k * k), rate: c.rate * Math.pow(0.92, k), range: c.range + 0.35 * k };
  if (type === 'cannon') s.splash = 2.1 + 0.28 * k;
  if (type === 'frost') { s.slow = Math.min(0.62, 0.3 + 0.08 * k); s.slowT = 1.8 + 0.2 * k; }
  if (type === 'tesla') { s.chain = 3 + k; s.jump = 3.6 + 0.2 * k; }
  return s;
}

// hp multiplier for wave w on map m
export function hpMul(w, m, endless) {
  const base = 1 + 0.16 * (w - 1) + 0.012 * (w - 1) * (w - 1);
  const mapK = [1, 1.35, 1.75][m] ?? 1;
  return base * mapK * (endless && w > 20 ? 1 + (w - 20) * 0.12 : 1);
}

export function genWave(w, m, endless) {
  const list = [];
  const add = (type, n, gap, start = 0) => { for (let i = 0; i < n; i++) list.push({ type, t: start + i * gap }); };
  const mk = 1 + m * 0.18 + (endless && w > 15 ? (w - 15) * 0.05 : 0);
  const n = (x) => Math.max(1, Math.round(x * mk));
  add('goblin', n(5 + w * 1.5), 0.85);
  if (w >= 3) add('wolf', n(3 + w * 0.8), 0.55, 3);
  if (w >= 4) add('orc', n(Math.floor(w / 2) + (w >= 8 ? 1 : 0)), 1.7, 6);
  if (w >= 6) add('bat', n(3 + w * 0.5), 0.75, 2);
  if (w >= 8) add('knight', n(Math.floor((w - 4) / 2)), 2.0, 10);
  if (w % 5 === 0) add('troll', Math.ceil(w / 10) + (endless && w > 25 ? Math.floor((w - 20) / 10) : 0), 6, 14);
  list.sort((a, b) => a.t - b.t);
  return list;
}
