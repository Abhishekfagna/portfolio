import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// The toy world: a home, a winding road and the first office.
// Built from the person's data so no two journeys look the same.

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mats = new Map();
function mat(color, extra) {
  const key = color + (extra ? JSON.stringify(extra) : '');
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0, ...extra }));
  return mats.get(key);
}
function put(parent, geo, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (p, w, h, d, c, x, y, z, r = 0.08) =>
  put(p, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)), typeof c === 'string' ? mat(c) : c, x, y, z);
const cyl = (p, rt, rb, h, c, x, y, z, seg = 16) => put(p, new THREE.CylinderGeometry(rt, rb, h, seg), typeof c === 'string' ? mat(c) : c, x, y, z);
const ball = (p, r, c, x, y, z, seg = 18) => put(p, new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4)), typeof c === 'string' ? mat(c) : c, x, y, z);

function label(text, { w = 512, h = 128, bg = '#ffffff', fg = '#2f3440', size = 72, weight = 600, radius = 30 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (bg) {
    g.fillStyle = bg;
    if (g.roundRect) { g.beginPath(); g.roundRect(0, 0, w, h, radius); g.fill(); } else g.fillRect(0, 0, w, h);
  }
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let px = size;
  const font = () => `${weight} ${px}px Fredoka, "Trebuchet MS", sans-serif`;
  g.font = font();
  while (g.measureText(text).width > w * 0.86 && px > 12) { px -= 2; g.font = font(); }
  g.fillText(text, w / 2, h / 2 + px * 0.05);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function sign(parent, text, w, h, x, y, z, opts) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: label(text, opts), transparent: true }));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// The day moves on as the career does: sunrise, bright midday, golden evening.
const SKIES = [
  { stops: ['#7cc4f2', '#b9e2f8', '#ffe3c4', '#ffd9b0'], fog: '#ffe6cb', sun: '#fff0d8', hemi: '#e6f4ff', ground: '#ffe1b5', sunPos: [-34, 17], sunCol: '#fff6d6' },
  { stops: ['#4fa9ec', '#8fd0f7', '#cdeeff', '#e6f7ff'], fog: '#dff3ff', sun: '#ffffff', hemi: '#eaf6ff', ground: '#f3f0d8', sunPos: [10, 46], sunCol: '#ffffff' },
  { stops: ['#6f8fd8', '#f3a6a0', '#ffc98a', '#ffdf9e'], fog: '#ffd9a8', sun: '#ffd9a6', hemi: '#ffe9d6', ground: '#ffc890', sunPos: [48, 12], sunCol: '#fff0c0' },
];
function skyTexture(st) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, st[0]);
  grd.addColorStop(0.42, st[1]);
  grd.addColorStop(0.7, st[2]);
  grd.addColorStop(1, st[3]);
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createWorld(person, leg = 0) {
  const scene = new THREE.Scene();
  const R = rng(20211201 + leg * 7919);
  const jobs = person.stops.filter((s) => s.type === 'job');
  const job = jobs[leg], prev = leg > 0 ? jobs[leg - 1] : null;
  const accent = job.accent || '#5b7cfa';
  const style = job.style || {};
  const sky = SKIES[leg % SKIES.length];
  scene.add(new THREE.HemisphereLight(sky.hemi, sky.ground, 1.55));
  const sunLight = new THREE.DirectionalLight(sky.sun, 2.5);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.setScalar(Math.min(innerWidth, innerHeight) < 600 ? 1024 : 2048);
  Object.assign(sunLight.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 });
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.04;
  sunLight.shadow.radius = 3;
  scene.add(sunLight, sunLight.target);
  const anim = { crowns: [], clouds: [], birds: [], ducks: [], smoke: [], flags: [] };

  scene.background = skyTexture(sky.stops);
  scene.fog = new THREE.Fog(sky.fog, 42, 150);

  // ---- the road ---------------------------------------------------------
  const OX = 39, OZ = -13, OW = 11, OH = style.h || 7.6, OD = 7;
  const PX = -7, PZ = -13;                      // where the previous office stands on later legs
  const frontZ = OZ + OD / 2;
  const curve = new THREE.CatmullRomCurve3([
    ...(prev
      ? [new THREE.Vector3(PX, 0, PZ + OD / 2 + 2.3), new THREE.Vector3(PX, 0, -4.4), new THREE.Vector3(-4.0, 0, -0.7)]
      : [new THREE.Vector3(-3, 0, -0.6)]),
    new THREE.Vector3(4, 0, 0.7), new THREE.Vector3(11, 0, -0.8),
    new THREE.Vector3(18, 0, 0.8), new THREE.Vector3(25, 0, -0.5), new THREE.Vector3(31.5, 0, 0.6),
    new THREE.Vector3(36.6, 0, -0.4), new THREE.Vector3(OX, 0, -3.6), new THREE.Vector3(OX, 0, frontZ + 2.3),
  ], false, 'catmullrom', 0.5);
  const length = curve.getLength();
  const samples = curve.getSpacedPoints(260);
  const distToPath = (x, z) => {
    let d = 1e9;
    for (let i = 0; i < samples.length; i += 2) { const s = samples[i]; d = Math.min(d, Math.hypot(s.x - x, s.z - z)); }
    return d;
  };

  {
    const pos = [], idx = [];
    const half = 0.95;
    for (let i = 0; i < samples.length; i++) {
      const a = samples[Math.max(0, i - 1)], b = samples[Math.min(samples.length - 1, i + 1)];
      const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1;
      const nx = -tz / l, nz = tx / l;
      const s = samples[i];
      pos.push(s.x + nx * half, 0.03, s.z + nz * half, s.x - nx * half, 0.03, s.z - nz * half);
      if (i < samples.length - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const road = new THREE.Mesh(g, mat('#f6dfab'));
    road.receiveShadow = true;
    scene.add(road);

    // pebbles along both edges
    const n = 150;
    const peb = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 8, 6), mat('#efe6d6'), n);
    const d = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const s = samples[Math.floor(R() * (samples.length - 6)) + 2];
      const s2 = samples[Math.min(samples.length - 1, samples.indexOf(s) + 1)];
      const tx = s2.x - s.x, tz = s2.z - s.z, l = Math.hypot(tx, tz) || 1;
      const side = R() < 0.5 ? -1 : 1, off = 1.05 + R() * 0.25;
      d.position.set(s.x + (-tz / l) * side * off, 0.04, s.z + (tx / l) * side * off);
      d.scale.set(0.7 + R() * 0.9, 0.45 + R() * 0.3, 0.7 + R() * 0.9);
      d.rotation.y = R() * 6;
      d.updateMatrix();
      peb.setMatrixAt(i, d.matrix);
    }
    peb.receiveShadow = true;
    scene.add(peb);
  }

  // ---- ground -----------------------------------------------------------
  const ground = new THREE.Mesh(new THREE.CircleGeometry(220, 72), mat('#b9df82'));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  for (let i = 0; i < 46; i++) {
    const x = -22 + R() * 90, z = -40 + R() * 46;
    if (distToPath(x, z) < 2.2) continue;
    const p = new THREE.Mesh(new THREE.CircleGeometry(1.4 + R() * 3.2, 20), mat(R() < 0.5 ? '#aed777' : '#c3e58e'));
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, 0.008 + i * 0.0004, z);
    p.scale.y = 0.6 + R() * 0.5;
    p.receiveShadow = true;
    scene.add(p);
  }
  for (const [x, z, r, c] of [[-30, -95, 46, '#cdeaa2'], [18, -110, 60, '#d7efb4'], [70, -100, 52, '#cdeaa2'], [110, -80, 40, '#d9f0ba'], [-70, -70, 38, '#d7efb4']]) {
    const hill = ball(scene, r, c, x, -r * 0.72, z, 40);
    hill.castShadow = false;
  }
  const sun = new THREE.Mesh(new THREE.CircleGeometry(7, 40), new THREE.MeshBasicMaterial({ color: '#fff6d6', fog: false, transparent: true, opacity: 0.95 }));
  sun.position.set(sky.sunPos[0], sky.sunPos[1], -150);
  sun.material.color.set(sky.sunCol);
  scene.add(sun);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(15, 40), new THREE.MeshBasicMaterial({ color: '#fff1c2', fog: false, transparent: true, opacity: 0.28 }));
  halo.position.set(sky.sunPos[0], sky.sunPos[1], -151);
  scene.add(halo);

  // ---- zones nothing should grow on ------------------------------------
  const zones = [
    prev ? [PX - 8.5, PX + 9, PZ - 5, -5.2] : [-9.5, -3, -8, -1.2],   // home, or the office we just left
    ...(leg % 2 ? [[15.4, 19.6, -5.6, -2.0], [8.6, 12.4, -5.2, -2.2]] : []),   // chai stall, outdoor gym
    ...(!prev ? [[0.9, 6.5, -5.2, -2.0]] : []),                      // skills shelf
    [OX - OW / 2 - 2.5, OX + OW / 2 + 5.5, OZ - OD / 2 - 1.5, frontZ + 4.2], // office + forecourt
    [17.6, 24.4, -11, -4.4],                      // pond
    [11.4, 16.4, -3.9, -1.9],                     // bench
  ];
  const free = (x, z, pad = 0, pathPad = 1.6) =>
    distToPath(x, z) > pathPad && !zones.some(([x0, x1, z0, z1]) => x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad);

  // ---- trees ------------------------------------------------------------
  const greens = ['#7ec36b', '#8fd07a', '#6fb873', '#a3d977', '#5fae7f'];
  function tree(x, z, s, kind) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(s);
    g.rotation.y = R() * 6;
    cyl(g, 0.11, 0.17, 1.2, '#a9795a', 0, 0.6, 0, 10);
    const crown = new THREE.Group();
    crown.position.y = 1.1;
    g.add(crown);
    const c = greens[Math.floor(R() * greens.length)];
    if (kind === 0) {
      ball(crown, 0.95, c, 0, 0.65, 0);
      ball(crown, 0.68, c, 0.55, 0.35, 0.2);
      ball(crown, 0.62, c, -0.5, 0.42, -0.15);
      ball(crown, 0.55, c, 0.1, 1.25, 0.05);
    } else if (kind === 1) {
      for (let i = 0; i < 3; i++) put(crown, new THREE.ConeGeometry(0.95 - i * 0.22, 1.15, 14), mat(c), 0, 0.4 + i * 0.68, 0);
    } else {
      ball(crown, 1.05, c, 0, 0.85, 0).scale.set(1, 1.18, 1);
    }
    scene.add(g);
    anim.crowns.push({ o: crown, ph: R() * 6, a: 0.02 + R() * 0.02 });
  }
  let placed = 0, guard = 0;
  while (placed < 54 && guard++ < 900) {
    const x = -20 + R() * 82, z = -34 + R() * 31;
    if (!free(x, z, 0.8, 2.6)) continue;
    tree(x, z, 0.85 + R() * 0.85, Math.floor(R() * 3));
    placed++;
  }

  // ---- bushes, flowers, grass ------------------------------------------
  for (let i = 0; i < 34; i++) {
    const x = -14 + R() * 68, z = -12 + R() * 16.5;
    if (!free(x, z, 0.3, 1.9)) continue;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const c = greens[Math.floor(R() * greens.length)];
    ball(g, 0.42, c, 0, 0.28, 0, 12);
    ball(g, 0.32, c, 0.36, 0.2, 0.08, 12);
    ball(g, 0.28, c, -0.3, 0.18, -0.1, 12);
    g.scale.setScalar(0.7 + R() * 0.7);
    scene.add(g);
  }
  {
    const n = 260, d = new THREE.Object3D(), col = new THREE.Color();
    const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 8, 6), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 5), mat('#6fae5c'), n);
    const pal = ['#ff8fa3', '#ffd166', '#ffffff', '#c7a6ff', '#ff9f68'];
    let i = 0, tries = 0;
    while (i < n && tries++ < 4000) {
      const near = R() < 0.6;
      const x = -13 + R() * 68, z = near ? -4.5 + R() * 9.5 : -16 + R() * 21;
      if (!free(x, z, 0, 1.25)) continue;
      const h = 0.2 + R() * 0.16;
      d.position.set(x, h, z); d.scale.setScalar(0.7 + R() * 0.8); d.rotation.set(0, 0, 0); d.updateMatrix();
      heads.setMatrixAt(i, d.matrix);
      heads.setColorAt(i, col.set(pal[Math.floor(R() * pal.length)]));
      d.position.set(x, h / 2, z); d.scale.set(1, h / 0.26, 1); d.updateMatrix();
      stems.setMatrixAt(i, d.matrix);
      i++;
    }
    heads.count = stems.count = i;
    scene.add(heads, stems);

    const gn = 620;
    const grass = new THREE.InstancedMesh(new THREE.ConeGeometry(0.035, 0.22, 4), new THREE.MeshStandardMaterial({ roughness: 0.9 }), gn);
    const gp = ['#8fcb6a', '#9fd676', '#7fbe63'];
    let k = 0; tries = 0;
    while (k < gn && tries++ < 6000) {
      const x = -16 + R() * 74, z = -20 + R() * 26;
      if (!free(x, z, 0, 1.1)) continue;
      d.position.set(x, 0.1, z); d.rotation.set((R() - 0.5) * 0.5, R() * 6, (R() - 0.5) * 0.5); d.scale.setScalar(0.7 + R() * 0.9); d.updateMatrix();
      grass.setMatrixAt(k, d.matrix);
      grass.setColorAt(k, col.set(gp[Math.floor(R() * gp.length)]));
      k++;
    }
    grass.count = k;
    scene.add(grass);
  }

  // ---- clouds and birds -------------------------------------------------
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.35 });
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const n = 3 + Math.floor(R() * 3);
    for (let j = 0; j < n; j++) {
      const m = put(g, new THREE.SphereGeometry(1 + R() * 0.9, 14, 10), cloudMat, (j - n / 2) * 1.3, R() * 0.5, R() * 0.6, false);
      m.scale.y = 0.7; m.receiveShadow = false;
    }
    g.position.set(-40 + R() * 130, 11 + R() * 8, -28 - R() * 46);
    g.scale.setScalar(1 + R() * 1.4);
    scene.add(g);
    anim.clouds.push({ o: g, v: 0.25 + R() * 0.4 });
  }
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    const bm = mat('#4a4f63');
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.1, 0.5, 0, 0, 0, 0, 0.12], 3));
    wg.computeVertexNormals();
    const wm = new THREE.MeshBasicMaterial({ color: '#4a4f63', side: THREE.DoubleSide });
    const wl = new THREE.Mesh(wg, wm), wr = new THREE.Mesh(wg, wm);
    wr.scale.x = -1;
    g.add(wl, wr);
    put(g, new THREE.SphereGeometry(0.07, 8, 6), bm, 0, 0, 0.02, false).scale.z = 2;
    scene.add(g);
    anim.birds.push({ o: g, wl, wr, cx: 4 + R() * 40, cz: -14 - R() * 16, r: 6 + R() * 9, y: 8 + R() * 5, sp: 0.18 + R() * 0.14, ph: R() * 6 });
  }

  // ---- home -------------------------------------------------------------
  if (!prev) {
    const h = new THREE.Group();
    h.position.set(-6.2, 0, -4.9);
    scene.add(h);
    box(h, 3.8, 2.7, 3.2, '#fff3df', 0, 1.35, 0, 0.14);
    box(h, 4.1, 0.28, 3.5, '#eadcc4', 0, 0.14, 0, 0.08);
    const roof = put(h, new THREE.ConeGeometry(3.25, 1.8, 4), mat('#ff8a6b'), 0, 3.55, 0);
    roof.rotation.y = Math.PI / 4;
    roof.scale.z = 0.92;
    box(h, 0.5, 1.2, 0.5, '#f1c9a8', 1.05, 3.7, -0.4, 0.06);
    box(h, 0.62, 0.14, 0.62, '#e6b48f', 1.05, 4.32, -0.4, 0.04);
    box(h, 0.95, 1.75, 0.12, '#4fb6a6', 0.75, 1.02, 1.6, 0.08);
    ball(h, 0.055, '#ffd166', 1.05, 1.0, 1.69, 8);
    box(h, 1.15, 1.05, 0.1, '#ffffff', -0.85, 1.55, 1.6, 0.08);
    box(h, 0.95, 0.85, 0.12, mat('#a8d8f5', { roughness: 0.3 }), -0.85, 1.55, 1.61, 0.05);
    box(h, 0.05, 0.85, 0.14, '#ffffff', -0.85, 1.55, 1.62, 0.01);
    box(h, 0.95, 0.05, 0.14, '#ffffff', -0.85, 1.55, 1.62, 0.01);
    box(h, 1.25, 0.16, 0.3, '#d9a07a', -0.85, 0.96, 1.72, 0.05);
    for (let i = 0; i < 3; i++) ball(h, 0.12, ['#ff8fa3', '#ffd166', '#c7a6ff'][i], -1.2 + i * 0.35, 1.12, 1.74, 8);
    box(h, 1.2, 0.05, 0.7, '#e2578f', 0.75, 0.3, 2.05, 0.02);
    // stepping stones to the road
    for (let i = 0; i < 4; i++) {
      const s = cyl(scene, 0.36, 0.36, 0.06, '#efe6d6', -5.3 + i * 0.72, 0.035, -2.5 + i * 0.5, 12);
      s.scale.z = 0.8; s.castShadow = false;
    }
    // fence
    for (let i = 0; i < 9; i++) {
      box(scene, 0.14, 0.75, 0.08, '#ffffff', -12.4 + i * 0.5, 0.4, -2.3, 0.03);
    }
    box(scene, 4.3, 0.08, 0.06, '#ffffff', -10.4, 0.55, -2.3, 0.02);
    box(scene, 4.3, 0.08, 0.06, '#ffffff', -10.4, 0.28, -2.3, 0.02);
    // mailbox
    cyl(scene, 0.05, 0.05, 1, '#a9795a', -7.5, 0.5, -2.2, 8);
    box(scene, 0.34, 0.28, 0.5, '#5b7cfa', -7.5, 1.08, -2.2, 0.1);
    box(scene, 0.03, 0.2, 0.14, '#ff5d5d', -7.31, 1.2, -2.1, 0.01);
    sign(h, 'HOME', 1.1, 0.34, 0.75, 2.2, 1.61, { w: 320, h: 100, size: 58, bg: '#ffffff', fg: '#ff7a59', radius: 26 });
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 }));
      h.add(s);
      anim.smoke.push({ o: s, ph: i / 5, x: 1.05, y: 4.45, z: -0.4 });
    }
  }

  // ---- signpost, bench, lamp, pond -------------------------------------
  {
    const g = new THREE.Group();
    g.position.set(prev ? 4.4 : 8.2, 0, -2.3);
    scene.add(g);
    cyl(g, 0.07, 0.09, 2.5, '#a9795a', 0, 1.25, 0, 8);
    const b1 = box(g, 2.3, 0.56, 0.1, '#e9c79a', 0.75, 2.05, 0, 0.05);
    b1.rotation.z = 0.03;
    sign(g, `${job.short}  ➜`, 2.1, 0.44, 0.75, 2.05, 0.06, { w: 520, h: 110, size: 60, bg: null, fg: '#5a3d2b' });
    box(g, 1.5, 0.44, 0.1, '#e9c79a', -0.42, 1.42, 0, 0.05).rotation.z = -0.04;
    sign(g, `⬅  ${prev ? prev.short : 'Home'}`, 1.3, 0.34, -0.42, 1.42, 0.06, { w: 400, h: 100, size: 54, bg: null, fg: '#5a3d2b' });

    if (!prev) {
      // ---- the skills shelf: everything he builds with today ----
      const sh = new THREE.Group();
      sh.position.set(3.7, 0, -3.3);
      scene.add(sh);
      const groups = person.skills || [];
      const SW = 5.0, rowH = 0.74, SH = groups.length * rowH + 0.75;
      box(sh, SW, SH, 0.5, '#c9935f', 0, SH / 2, -0.05, 0.08);
      box(sh, SW - 0.24, SH - 0.24, 0.42, '#f6e2c4', 0, SH / 2, 0.02, 0.05).castShadow = false;
      box(sh, SW + 0.3, 0.16, 0.7, '#b98250', 0, SH + 0.06, 0, 0.06);
      sign(sh, `${person.name}'s shelf`, 2.6, 0.36, 0, SH - 0.33, 0.26, { w: 640, h: 90, size: 62, weight: 700, bg: null, fg: '#7a4a22' });
      const blocks = [];
      groups.forEach((g, r) => {
        const y = SH - 0.75 - r * rowH - 0.3;
        box(sh, SW - 0.2, 0.07, 0.5, '#c9935f', 0, y - 0.3, 0.04, 0.02);
        sign(sh, g.group.toUpperCase(), 1.05, 0.26, -SW / 2 + 0.62, y + 0.02, 0.27, { w: 300, h: 64, size: 40, weight: 700, bg: null, fg: g.color });
        const n = g.items.length, w = (SW - 1.45) / n;
        g.items.forEach((it, c) => {
          const b = new THREE.Group();
          b.position.set(-SW / 2 + 1.3 + w * (c + 0.5), y, 0.12);
          sh.add(b);
          box(b, w - 0.08, 0.5, 0.3, g.color, 0, 0, 0, 0.07);
          sign(b, it, w - 0.1, 0.36, 0, 0, 0.16, { w: 200, h: 124, size: 60, weight: 700, bg: null, fg: '#ffffff' });
          blocks.push({ b, i: r * 7 + c, y });
        });
      });
      anim.shelf = (t) => { for (const k of blocks) { k.b.position.y = k.y + Math.max(0, Math.sin(t * 2.2 - k.i * 0.45)) * 0.05; } };
      // a guitar by the bench: music
      const gt = new THREE.Group();
      gt.position.set(14.75, 0, -2.75);
      gt.rotation.z = -0.22;
      scene.add(gt);
      ball(gt, 0.3, '#e2a05a', 0, 0.32, 0, 16).scale.set(1, 1.05, 0.35);
      ball(gt, 0.23, '#e2a05a', 0, 0.68, 0, 16).scale.set(1, 1, 0.35);
      cyl(gt, 0.09, 0.09, 0.03, '#3a2a1c', 0, 0.42, 0.1, 14).rotation.x = Math.PI / 2;
      box(gt, 0.09, 0.8, 0.05, '#7a4a22', 0, 1.25, 0.02, 0.02);
      box(gt, 0.14, 0.2, 0.06, '#3a2a1c', 0, 1.72, 0.02, 0.03);
      const notes = [0, 1, 2].map((i) => { const n2 = sign(scene, ['♪', '♫', '♪'][i], 0.34, 0.34, 14.9, 2, -2.7, { w: 90, h: 90, size: 76, weight: 700, bg: null, fg: ['#ff7a59', '#5b7cfa', '#18b7a6'][i] }); return { n: n2, ph: i / 3 }; });
      anim.notes = (t) => { for (const o of notes) { if (!o.n) continue; const k = (t * 0.3 + o.ph) % 1; o.n.position.set(14.9 + Math.sin(k * 6 + o.ph * 9) * 0.25, 1.5 + k * 1.6, -2.7); o.n.material.opacity = Math.min(1, k * 5) * (1 - k); o.n.material.transparent = true; } };
      // hometown board
      const hb = new THREE.Group();
      hb.position.set(-0.9, 0, -2.5);
      scene.add(hb);
      for (const x of [-1.05, 1.05]) cyl(hb, 0.06, 0.07, 1.5, '#a9795a', x, 0.75, 0, 8);
      box(hb, 2.7, 0.78, 0.12, '#27b08b', 0, 1.55, 0, 0.12);
      sign(hb, (person.home || 'Home').toUpperCase(), 2.4, 0.46, 0, 1.6, 0.07, { w: 620, h: 120, size: 84, weight: 700, bg: null, fg: '#ffffff' });
      sign(hb, 'my hometown', 1.4, 0.2, 0, 1.28, 0.07, { w: 380, h: 56, size: 40, bg: null, fg: '#d9fff3' });
      // the very first thing: a monster card
      const cs = new THREE.Group();
      cs.position.set(10.6, 0, -2.4);
      scene.add(cs);
      cyl(cs, 0.05, 0.06, 1.0, '#a9795a', 0, 0.5, 0, 8);
      box(cs, 1.5, 0.36, 0.08, '#ffffff', 0, 0.62, 0.02, 0.08);
      sign(cs, 'my first build', 1.3, 0.22, 0, 0.62, 0.07, { w: 380, h: 64, size: 44, weight: 600, bg: null, fg: '#7b8194' });
      const card = new THREE.Group();
      card.position.set(0, 1.75, 0);
      cs.add(card);
      box(card, 1.0, 1.4, 0.06, '#ffd166', 0, 0, 0, 0.09);
      box(card, 0.82, 0.62, 0.03, '#bfeaff', 0, 0.22, 0.03, 0.05).castShadow = false;
      ball(card, 0.2, '#ff7a59', 0, 0.17, 0.07, 14).scale.z = 0.4;
      for (const sx of [-1, 1]) { put(card, new THREE.ConeGeometry(0.07, 0.16, 8), mat('#ff7a59'), sx * 0.13, 0.38, 0.06).castShadow = false; ball(card, 0.03, '#231c26', sx * 0.07, 0.2, 0.15, 8).castShadow = false; }
      box(card, 0.5, 0.08, 0.02, '#a8710a', -0.12, 0.58, 0.04, 0.03).castShadow = false;
      for (let i = 0; i < 3; i++) box(card, 0.78 - i * 0.14, 0.06, 0.02, '#c99a2e', -i * 0.07, -0.25 - i * 0.14, 0.04, 0.02).castShadow = false;
      const shine = put(card, new THREE.OctahedronGeometry(0.09), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 0.36, 0.55, 0.08, false);
      anim.card = (t) => { card.rotation.y = Math.sin(t * 1.2) * 0.45; card.position.y = 1.75 + 0.06 * Math.sin(t * 2); shine.scale.setScalar(0.6 + 0.5 * Math.abs(Math.sin(t * 3))); };
    }
    const year = (job.from.match(/\d{4}/) || [''])[0];
    const stone = new THREE.Group();
    stone.position.set(prev ? 9.2 : 12.1, 0, -1.9);
    scene.add(stone);
    box(stone, 0.95, 0.85, 0.3, '#eef0f4', 0, 0.42, 0, 0.14);
    sign(stone, year, 0.8, 0.4, 0, 0.5, 0.16, { w: 260, h: 130, size: 84, bg: null, fg: '#7b8194', weight: 700 });

    const bench = new THREE.Group();
    bench.position.set(13.6, 0, -2.9);
    scene.add(bench);
    box(bench, 1.9, 0.1, 0.55, '#e2b07e', 0, 0.5, 0, 0.04);
    box(bench, 1.9, 0.5, 0.08, '#e2b07e', 0, 0.9, -0.26, 0.04).rotation.x = -0.12;
    for (const x of [-0.8, 0.8]) { box(bench, 0.1, 0.5, 0.5, '#5d6478', x, 0.25, 0, 0.03); }
    cyl(scene, 0.055, 0.08, 3.1, '#5d6478', 15.4, 1.55, -3.0, 10);
    ball(scene, 0.24, mat('#fff3c4', { emissive: '#ffe08a', emissiveIntensity: 0.6 }), 15.4, 3.2, -3.0, 14);
    cyl(scene, 0.3, 0.16, 0.12, '#5d6478', 15.4, 3.42, -3.0, 12);

    if (leg % 3 === 0) {
    const pond = new THREE.Mesh(new THREE.CircleGeometry(3, 40), mat('#f1dfb5'));
    pond.rotation.x = -Math.PI / 2; pond.position.set(21, 0.02, -7.7); pond.scale.y = 0.78; pond.receiveShadow = true;
    scene.add(pond);
    const water = new THREE.Mesh(new THREE.CircleGeometry(2.6, 40), mat('#8fd6f2', { roughness: 0.25 }));
    water.rotation.x = -Math.PI / 2; water.position.set(21, 0.035, -7.7); water.scale.y = 0.76; water.receiveShadow = true;
    scene.add(water);
    for (const [x, z, r] of [[20, -6.9, 0.3], [22.3, -8.4, 0.24], [21.2, -8.9, 0.2]]) {
      const lp = cyl(scene, r, r, 0.03, '#7ec36b', x, 0.06, z, 12); lp.castShadow = false;
    }
    for (let i = 0; i < 2; i++) {
      const d = new THREE.Group();
      ball(d, 0.2, '#fff6d6', 0, 0.14, 0, 12).scale.set(1, 0.8, 1.35);
      ball(d, 0.13, '#fff6d6', 0, 0.36, 0.2, 12);
      put(d, new THREE.ConeGeometry(0.05, 0.14, 8), mat('#ff9f43'), 0, 0.34, 0.36).rotation.x = Math.PI / 2;
      ball(d, 0.02, '#231c26', 0.07, 0.4, 0.28, 6);
      ball(d, 0.02, '#231c26', -0.07, 0.4, 0.28, 6);
      scene.add(d);
      anim.ducks.push({ o: d, ph: i * 3.1, r: 1.05 + i * 0.45 });
    }
    } else if (leg % 3 === 2) {
// weekend cricket
      const c = new THREE.Group();
      c.position.set(21, 0, -7.4);
      scene.add(c);
      const oval = put(c, new THREE.CircleGeometry(3.3, 40), mat('#8fd07a'), 0, 0.03, 0, false);
      oval.rotation.x = -Math.PI / 2; oval.receiveShadow = true;
      box(c, 4.6, 0.04, 1.0, '#e8d5a6', 0, 0.04, 0, 0.02).castShadow = false;
      for (const sx of [-1, 1]) {
        box(c, 0.04, 0.045, 1.0, '#ffffff', sx * 1.9, 0.045, 0, 0.005).castShadow = false;
        for (let i = -1; i <= 1; i++) cyl(c, 0.03, 0.03, 0.62, '#f5e6c8', sx * 2.15, 0.31, i * 0.11, 8);
        box(c, 0.05, 0.03, 0.3, '#f5e6c8', sx * 2.15, 0.635, 0, 0.01);
      }
      // batter and bowler, as little pegs
      const peg = (x, z, col, skin) => {
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        c.add(g);
        put(g, new THREE.CapsuleGeometry(0.2, 0.42, 6, 12), mat(col), 0, 0.6, 0);
        ball(g, 0.21, skin, 0, 1.18, 0, 14);
        put(g, new THREE.SphereGeometry(0.225, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mat('#17110f'), 0, 1.21, 0);
        return g;
      };
      const batter = peg(1.75, 0.35, '#ffffff', '#c68654');
      const batArm = new THREE.Group();
      batArm.position.set(0, 0.85, 0.22);
      batter.add(batArm);
      box(batArm, 0.11, 0.62, 0.05, '#e2b07e', 0, -0.42, 0, 0.02);
      cyl(batArm, 0.025, 0.025, 0.26, '#2f3440', 0, 0, 0, 8);
      const bowler = peg(-2.6, 0.2, '#5b7cfa', '#e0a676');
      const cb = ball(c, 0.075, '#d43a3a', 0, 0.5, 0, 10);
      // a hot-air balloon far off: travel
      const bl = new THREE.Group();
      bl.position.set(8, 15, -34);
      scene.add(bl);
      ball(bl, 2.4, '#ff7a59', 0, 0, 0, 22).scale.y = 1.12;
      for (let i = 0; i < 6; i++) { const st2 = put(bl, new THREE.SphereGeometry(2.42, 8, 18, (i / 6) * Math.PI * 2, 0.5), mat(i % 2 ? '#ffd166' : '#ffffff'), 0, 0, 0, false); st2.scale.y = 1.12; }
      put(bl, new THREE.ConeGeometry(1.5, 1.6, 16, 1, true), mat('#e2578f'), 0, -2.9, 0, false).rotation.x = Math.PI;
      box(bl, 0.9, 0.7, 0.9, '#a9795a', 0, -4.4, 0, 0.1);
      anim.balloon = (t) => { bl.position.set(8 + t * 0.25 % 60, 15 + Math.sin(t * 0.4) * 0.8, -34); bl.rotation.z = Math.sin(t * 0.5) * 0.04; };
      anim.cricket = (t) => {
        const tt = t % 3.2;
        const k = Math.min(1, tt / 1.1);
        if (tt < 1.1) cb.position.set(-2.3 + 3.9 * k, 1.5 - 1.5 * k + Math.abs(Math.sin(k * Math.PI * 1.6)) * 0.5, 0.2);
        else { const h = (tt - 1.1) / 2.1; cb.position.set(1.6 - 7.5 * h, 0.6 + 5.2 * h - 5.2 * h * h, 0.2 - 4.5 * h); }
        const sw = Math.max(0, 1 - Math.abs(tt - 1.1) / 0.22);
        batArm.rotation.z = -0.5 + sw * 2.2;
        bowler.position.x = -2.6 + (tt < 1 ? Math.sin((tt / 1) * Math.PI) * 0.5 : 0);
        bowler.position.y = tt < 0.5 ? Math.sin((tt / 0.5) * Math.PI) * 0.25 : 0;
      };
    } else {
      // a fountain in a little plaza
      const f = new THREE.Group();
      f.position.set(21, 0, -7.7);
      scene.add(f);
      cyl(f, 3.1, 3.1, 0.08, '#efe6d6', 0, 0.04, 0, 40).castShadow = false;
      put(f, new THREE.TorusGeometry(2.0, 0.26, 12, 40), mat('#ffffff'), 0, 0.26, 0).rotation.x = Math.PI / 2;
      cyl(f, 1.95, 1.95, 0.3, mat('#8fd6f2', { roughness: 0.25 }), 0, 0.2, 0, 40).castShadow = false;
      cyl(f, 0.22, 0.3, 1.2, '#ffffff', 0, 0.8, 0, 16);
      cyl(f, 0.75, 0.3, 0.22, '#ffffff', 0, 1.45, 0, 20);
      const drops = [];
      const wm = new THREE.MeshStandardMaterial({ color: '#bfeaff', roughness: 0.2, emissive: '#bfeaff', emissiveIntensity: 0.25 });
      for (let i = 0; i < 18; i++) { const d = put(f, new THREE.SphereGeometry(0.075, 8, 6), wm, 0, 1.6, 0, false); drops.push({ d, a: (i % 6) * (Math.PI / 3), ph: i / 18 }); }
      anim.fountain = drops;
      // outdoor gym
      const gy = new THREE.Group();
      gy.position.set(10.5, 0, -3.6);
      scene.add(gy);
      box(gy, 3.4, 0.05, 2.2, '#d9dde6', 0, 0.03, 0, 0.02).castShadow = false;
      for (const x of [-1.3, -0.2]) cyl(gy, 0.05, 0.05, 2.3, '#5d6478', x, 1.15, -0.6, 8);
      const bar = cyl(gy, 0.04, 0.04, 1.2, '#5d6478', -0.75, 2.25, -0.6, 8); bar.rotation.z = Math.PI / 2;
      box(gy, 1.3, 0.14, 0.42, '#2f3440', 0.9, 0.5, 0.1, 0.05);
      for (const x of [0.4, 1.4]) box(gy, 0.08, 0.5, 0.36, '#5d6478', x, 0.25, 0.1, 0.02);
      const db = new THREE.Group();
      db.position.set(0.9, 0.62, 0.1);
      gy.add(db);
      const h2 = cyl(db, 0.03, 0.03, 0.9, '#dfe3ea', 0, 0.5, 0, 8); h2.rotation.z = Math.PI / 2;
      for (const sx of [-1, 1]) for (const [r, o] of [[0.22, 0.38], [0.17, 0.47]]) { const w2 = cyl(db, r, r, 0.07, '#ff7a59', sx * o, 0.5, 0, 16); w2.rotation.z = Math.PI / 2; }
      for (const sx of [-1, 1]) cyl(gy, 0.04, 0.04, 1.0, '#5d6478', 0.9 + sx * 0.6, 0.6, -0.25, 8);
      anim.gym = (t) => { db.position.y = 0.62 + 0.28 * (0.5 + 0.5 * Math.sin(t * 2.4)); };
      // chai stall
      const st = new THREE.Group();
      st.position.set(17.5, 0, -3.8);
      st.rotation.y = 0.12;
      scene.add(st);
      box(st, 2.6, 1.0, 1.2, '#ffd166', 0, 0.75, 0, 0.12);
      box(st, 2.8, 0.1, 1.4, '#e9c79a', 0, 1.3, 0, 0.04);
      for (const [x, z] of [[-1.0, 0.45], [1.0, 0.45], [-1.0, -0.45], [1.0, -0.45]]) { const w = cyl(st, 0.26, 0.26, 0.14, '#2f3440', x, 0.26, z, 14); w.rotation.x = Math.PI / 2; }
      for (const x of [-1.25, 1.25]) cyl(st, 0.045, 0.045, 1.7, '#ffffff', x, 2.15, 0.6, 8);
      const aw = box(st, 3.0, 0.1, 1.7, '#ff7a59', 0, 3.0, 0.25, 0.04); aw.rotation.x = 0.18;
      for (let i = 0; i < 5; i++) { const s2 = box(st, 0.3, 0.11, 1.7, '#ffffff', -1.2 + i * 0.6, 3.005, 0.25, 0.03); s2.rotation.x = 0.18; s2.castShadow = false; }
      sign(st, 'CHAI', 1.5, 0.52, 0, 0.78, 0.61, { w: 360, h: 130, size: 100, weight: 700, bg: null, fg: '#a14a22' });
      cyl(st, 0.22, 0.26, 0.34, '#dfe3ea', -0.7, 1.52, 0, 16);
      put(st, new THREE.ConeGeometry(0.05, 0.3, 8), mat('#dfe3ea'), -0.42, 1.6, 0).rotation.z = -1.1;
      for (let i = 0; i < 3; i++) cyl(st, 0.07, 0.055, 0.13, '#ffffff', 0.3 + i * 0.28, 1.42, 0.2, 10);
      for (let i = 0; i < 4; i++) {
        const sm = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 }));
        st.add(sm);
        anim.smoke.push({ o: sm, ph: i / 4, x: -0.7, y: 1.75, z: 0, s: 0.45 });
      }
    }
  }

  // ---- the office -------------------------------------------------------
  const glassOff = mat('#a9d9f6', { roughness: 0.25, metalness: 0.05 });
  const glassOn = new THREE.MeshStandardMaterial({ color: '#fff1c4', roughness: 0.4, emissive: '#ffd27a', emissiveIntensity: 0.85 });
  function buildOffice(job, OX, OZ, st = {}) {
  const OH = st.h || 7.6, accent = job.accent || '#5b7cfa';
  const office = new THREE.Group();
  office.position.set(OX, 0, OZ);
  scene.add(office);
  const windows = [];
  const fz = OD / 2;
  box(office, OW + 0.6, 0.4, OD + 0.6, '#e9decb', 0, 0.2, 0, 0.1);
  box(office, OW, OH, OD, st.body || '#fffaf0', 0, OH / 2 + 0.2, 0, 0.3);
  box(office, OW + 0.4, 0.45, OD + 0.4, accent, 0, OH + 0.3, 0, 0.14);
  box(office, OW + 0.02, 0.16, OD + 0.02, '#f1e6d2', 0, 3.35, 0, 0.04);
  for (const y of (OH > 9 ? [4.55, 6.45, 8.35] : OH > 7 ? [4.55, 6.45] : [4.55])) {
    for (let i = 0; i < 5; i++) {
      const x = -4 + i * 2;
      box(office, 1.5, 1.35, 0.12, '#ffffff', x, y, fz, 0.1);
      const w = box(office, 1.26, 1.1, 0.14, glassOff, x, y, fz + 0.01, 0.06);
      w.castShadow = false;
      windows.push(w);
      box(office, 1.6, 0.1, 0.3, '#f1e6d2', x, y - 0.72, fz + 0.06, 0.03);
    }
  }
  for (const x of [-3.6, 3.6]) {
    box(office, 2.7, 1.9, 0.12, '#ffffff', x, 1.85, fz, 0.1);
    const w = box(office, 2.46, 1.66, 0.14, glassOff, x, 1.85, fz + 0.01, 0.06);
    w.castShadow = false;
    windows.unshift(w);
    // awning
    const aw = box(office, 2.9, 0.12, 0.9, accent, x, 2.98, fz + 0.4, 0.05);
    aw.rotation.x = 0.28;
  }
  // entrance
  box(office, 2.7, 3.0, 0.2, '#2f3440', 0, 1.7, fz, 0.08);
  box(office, 2.4, 2.75, 0.1, mat('#ffe7bd', { emissive: '#ffcf8a', emissiveIntensity: 0.55 }), 0, 1.6, fz + 0.07, 0.04).castShadow = false;
  // a peek of the lobby: front desk and a plant
  box(office, 1.3, 0.75, 0.05, '#e9c79a', 0.25, 0.85, fz + 0.13, 0.04).castShadow = false;
  box(office, 1.4, 0.08, 0.06, '#ffffff', 0.25, 1.24, fz + 0.13, 0.02).castShadow = false;
  ball(office, 0.22, '#7ec36b', -0.75, 1.0, fz + 0.1, 10).castShadow = false;
  box(office, 0.22, 0.4, 0.05, '#d9a07a', -0.75, 0.62, fz + 0.13, 0.03).castShadow = false;
  const doorMat = new THREE.MeshStandardMaterial({ color: '#bfe6fb', roughness: 0.2, transparent: true, opacity: 0.82 });
  const doors = [-1, 1].map((sx) => {
    const d = box(office, 1.16, 2.6, 0.07, doorMat, sx * 0.6, 1.55, fz + 0.16, 0.03);
    d.castShadow = false;
    box(d, 0.05, 0.5, 0.06, '#ffffff', -sx * 0.42, 0, 0.05, 0.02);
    return { o: d, sx };
  });
  box(office, 4.6, 0.3, 2.3, accent, 0, 3.3, fz + 1.05, 0.12);
  for (const x of [-2, 2]) cyl(office, 0.1, 0.1, 3.0, '#ffffff', x, 1.7, fz + 1.95, 12);
  box(office, 5.2, 0.16, 2.6, '#efe4d0', 0, 0.28, fz + 1.2, 0.05);
  box(office, 6.0, 0.14, 3.2, '#f6ecdb', 0, 0.12, fz + 1.45, 0.05);
  for (const x of [-2.95, 2.95]) {
    box(office, 0.95, 0.7, 0.95, '#d9c4a4', x, 0.55, fz + 2.1, 0.12);
    ball(office, 0.52, '#7ec36b', x, 1.22, fz + 2.1, 14);
    ball(office, 0.34, '#8fd07a', x + 0.25, 1.55, fz + 2.05, 12);
  }
  // roof sign
  const board = box(office, 6.4, 1.4, 0.26, '#ffffff', 0, OH + 1.5, fz - 0.55, 0.2);
  box(office, 6.6, 0.14, 0.3, accent, 0, OH + 0.76, fz - 0.55, 0.05);
  for (const x of [-2.4, 2.4]) cyl(office, 0.06, 0.06, 0.5, '#5d6478', x, OH + 0.7, fz - 0.7, 8);
  sign(office, job.company, 6.0, 1.1, 0, OH + 1.5, fz - 0.41, { w: 1024, h: 190, size: 120, bg: null, fg: '#2f3440', weight: 700 });
  // roof bits
  if (st.roof === 'garden') {
    // a roof garden with solar panels
    for (const [x, z, r] of [[-3.6, -1.6, 0.7], [-2.4, -2.2, 0.5], [3.6, -1.8, 0.75], [2.5, -2.4, 0.5]]) {
      cyl(office, 0.08, 0.1, 0.6, '#a9795a', x, OH + 0.85, z, 8);
      ball(office, r, x < 0 ? '#7ec36b' : '#8fd07a', x, OH + 1.3 + r * 0.6, z, 14);
    }
    for (let i = 0; i < 3; i++) {
      const pnl = box(office, 1.0, 0.06, 0.8, mat('#33507f', { roughness: 0.3, metalness: 0.2 }), -1.2 + i * 1.2, OH + 0.85, -1.9, 0.02);
      pnl.rotation.x = -0.5;
    }
  } else {
  box(office, 1.5, 0.8, 1.1, '#dfe3ea', -3.2, OH + 0.95, -1.4, 0.1);
  cyl(office, 0.36, 0.36, 0.08, '#b9c0cc', -3.2, OH + 1.38, -1.4, 14);
  cyl(office, 0.75, 0.75, 1.3, '#ffd9a3', 3.3, OH + 1.2, -1.6, 18);
  put(office, new THREE.ConeGeometry(0.85, 0.5, 18), mat('#ff8a6b'), 3.3, OH + 2.1, -1.6);
  }
  cyl(office, 0.03, 0.03, 2.6, '#5d6478', 4.7, OH + 1.8, 1.8, 6);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.62, 8, 1), new THREE.MeshStandardMaterial({ color: accent, side: THREE.DoubleSide, roughness: 0.8 }));
  flag.position.set(4.7 + 0.55, OH + 2.75, 1.8);
  office.add(flag);
  anim.flags.push(flag);
  // date plaque by the door
  box(office, 1.0, 0.5, 0.08, '#ffffff', -1.95, 2.0, fz + 0.06, 0.05);
  sign(office, `EST. ${job.from.toUpperCase()}`, 0.9, 0.36, -1.95, 2.0, fz + 0.11, { w: 400, h: 150, size: 60, bg: null, fg: accent, weight: 700 });

  return { doors, windows };
  }
  const { doors, windows } = buildOffice(job, OX, OZ, style);
  if (prev) buildOffice(prev, PX, PZ, prev.style || {});

  // parked car and bike rack
  {
    const car = new THREE.Group();
    car.position.set(OX + 8, 0, frontZ + 1.4);
    car.rotation.y = -0.25;
    scene.add(car);
    box(car, 2.3, 0.62, 1.12, '#ff6b6b', 0, 0.58, 0, 0.22);
    box(car, 1.25, 0.56, 1.0, '#ff6b6b', -0.12, 1.08, 0, 0.22);
    box(car, 1.02, 0.36, 1.03, mat('#cfeeff', { roughness: 0.2 }), -0.12, 1.1, 0, 0.12).castShadow = false;
    for (const [x, z] of [[-0.72, 0.52], [0.72, 0.52], [-0.72, -0.52], [0.72, -0.52]]) {
      const w = cyl(car, 0.25, 0.25, 0.18, '#2f3440', x, 0.25, z, 16); w.rotation.x = Math.PI / 2;
      const hc = cyl(car, 0.11, 0.11, 0.2, '#ffffff', x, 0.25, z, 10); hc.rotation.x = Math.PI / 2;
    }
    ball(car, 0.09, mat('#fff3c4', { emissive: '#ffe08a', emissiveIntensity: 0.7 }), 1.13, 0.62, 0.34, 8);
    ball(car, 0.09, mat('#fff3c4', { emissive: '#ffe08a', emissiveIntensity: 0.7 }), 1.13, 0.62, -0.34, 8);

    const bike = new THREE.Group();
    bike.position.set(OX - 7.4, 0, frontZ + 1.2);
    bike.rotation.y = 0.5;
    scene.add(bike);
    for (const x of [-0.5, 0.5]) put(bike, new THREE.TorusGeometry(0.32, 0.035, 8, 22), mat('#2f3440'), x, 0.36, 0);
    box(bike, 1.0, 0.05, 0.05, '#27b08b', 0, 0.62, 0, 0.02);
    box(bike, 0.05, 0.5, 0.05, '#27b08b', 0.42, 0.62, 0, 0.02).rotation.z = 0.3;
    box(bike, 0.05, 0.45, 0.05, '#27b08b', -0.2, 0.66, 0, 0.02).rotation.z = -0.2;
    box(bike, 0.24, 0.06, 0.12, '#2f3440', -0.28, 0.92, 0, 0.03);
    box(bike, 0.05, 0.05, 0.44, '#2f3440', 0.5, 0.9, 0, 0.02);
  }
  // the city behind, hinting at what comes next
  for (const [x, z, w, h, c] of [[52, -24, 6, 9, '#f7efe2'], [59, -30, 7, 13, '#eef1f7'], [66, -22, 5, 7, '#fbe9dc'], [47, -34, 6, 11, '#eaf3ee'], [72, -33, 8, 16, '#f1ecf8'], [28, -36, 6, 8, '#f7efe2'],
    ...(leg > 0 ? [[14, -38, 7, 12, '#eef1f7'], [4, -32, 6, 9, '#fbe9dc'], [-22, -34, 7, 14, '#eaf3ee'], [60, -44, 9, 20, '#f7efe2'], [36, -42, 7, 15, '#f1ecf8']] : [])]) {
    const b = box(scene, w, h, w * 0.8, c, x, h / 2, z, 0.3);
    b.castShadow = false;
    box(scene, w + 0.3, 0.4, w * 0.8 + 0.3, '#dfe3ea', x, h + 0.1, z, 0.1).castShadow = false;
    const rows = Math.floor(h / 2), cols = Math.floor(w / 1.6);
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      const wn = box(scene, 0.8, 0.9, 0.08, glassOff, x - (cols - 1) * 0.8 + q * 1.6, 1.6 + r * 2, z + w * 0.4, 0.05);
      wn.castShadow = false;
    }
  }

  // ---- per-frame life ---------------------------------------------------
  let doorK = 0, lit = 0;
  function update(t, dt, { doorOpen = 0, lights = 0 } = {}) {
    for (const c of anim.crowns) { c.o.rotation.z = Math.sin(t * 1.1 + c.ph) * c.a; c.o.rotation.x = Math.cos(t * 0.9 + c.ph) * c.a * 0.7; }
    for (const c of anim.clouds) { c.o.position.x += c.v * dt; if (c.o.position.x > 95) c.o.position.x = -45; }
    for (const b of anim.birds) {
      const a = t * b.sp + b.ph;
      b.o.position.set(b.cx + Math.cos(a) * b.r, b.y + Math.sin(a * 2.3) * 0.6, b.cz + Math.sin(a) * b.r * 0.6);
      b.o.rotation.y = -a;
      const f = Math.sin(t * 9 + b.ph) * 0.7;
      b.wl.rotation.z = f; b.wr.rotation.z = -f;
    }
    for (const d of anim.ducks) {
      const a = t * 0.22 + d.ph;
      d.o.position.set(21 + Math.cos(a) * d.r * 1.25, 0.02 + Math.sin(t * 2 + d.ph) * 0.015, -7.7 + Math.sin(a) * d.r * 0.85);
      d.o.rotation.y = -a;
      d.o.rotation.z = Math.sin(t * 2 + d.ph) * 0.05;
    }
    for (const s of anim.smoke) {
      const k = (t * 0.22 + s.ph) % 1;
      s.o.position.set(s.x + k * k * 1.3 + Math.sin(k * 7 + s.ph * 9) * 0.12, s.y + k * 2.6, s.z);
      s.o.scale.setScalar((0.5 + k * 1.5) * (s.s || 1));
      s.o.material.opacity = 0.75 * (1 - k) * Math.min(1, k * 6);
    }
    if (anim.fountain) for (const d of anim.fountain) {
      const k = (t * 0.7 + d.ph) % 1;
      d.d.position.set(Math.cos(d.a) * k * 1.35, 1.6 + 1.5 * k - 3.2 * k * k, Math.sin(d.a) * k * 1.35);
    }
    if (anim.cricket) anim.cricket(t);
    if (anim.shelf) anim.shelf(t);
    if (anim.notes) anim.notes(t);
    if (anim.gym) anim.gym(t);
    if (anim.balloon) anim.balloon(t);
    if (anim.card) anim.card(t);
    for (const f of anim.flags) {
      const pos = f.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) + 0.525; pos.setZ(i, Math.sin(x * 5 - t * 5) * 0.09 * x); }
      pos.needsUpdate = true;
    }
    doorK += (doorOpen - doorK) * (1 - Math.exp(-dt * 5));
    for (const d of doors) d.o.position.x = d.sx * (0.6 + doorK * 1.02);
    const target = Math.round(lights * windows.length);
    if (target !== lit) {
      lit = target;
      windows.forEach((w, i) => { w.material = i < lit ? glassOn : glassOff; });
    }
  }

  return {
    scene, sun: sunLight, curve, length, update,
    office: { x: OX, z: OZ, frontZ, width: OW, height: OH + 2.3 },
    start: curve.getPointAt(0),
  };
}

export { mat, put, box, cyl, ball, sign };
