import * as THREE from 'three';
import { mat, put, box, cyl, ball, sign } from './world.js';
import { createCharacter } from './character.js';

// Inside the office: a dollhouse cut-away. A lobby, then one room per thing the person did.

const ZB = -3.4, ZF = 2.4, WH = 5.4, DEPTH = ZF - ZB, ZC = (ZF + ZB) / 2;
const LOOKS = {
  tracing: { wall: '#e3e8ff', floor: '#ccd4f5', ink: '#3d4a8a' },
  dashboards: { wall: '#ddf4e8', floor: '#c3e7d4', ink: '#1f7a5c' },
  blocks: { wall: '#ffe8d4', floor: '#f5d4b6', ink: '#a14a22' },
  browser: { wall: '#dff5f2', floor: '#bfe8e1', ink: '#0f7f74' },
  bifrost: { wall: '#efe6ff', floor: '#dccdf7', ink: '#5a3db8' },
  payments: { wall: '#fff3d6', floor: '#f6dea6', ink: '#a8710a' },
  interns: { wall: '#e9edf9', floor: '#d3d9ee', ink: '#3d4a8a' },
  search: { wall: '#ece7ff', floor: '#d9d0f7', ink: '#4a35b8' },
  chat: { wall: '#e3f0ff', floor: '#c9def7', ink: '#1d5fd1' },
  kaabil: { wall: '#fff0e0', floor: '#f7d9b8', ink: '#c2410c' },
};
const clamp = THREE.MathUtils.clamp;
const glow = (color, intensity = 0.9) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.5 });

function backdrop(night) {
  const c = document.createElement('canvas');
  c.width = night ? 256 : 4; c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, night ? '#141a3c' : '#ffe2c2');
  grd.addColorStop(1, night ? '#2f2a55' : '#fbd3b4');
  g.fillStyle = grd; g.fillRect(0, 0, c.width, 256);
  if (night) { g.fillStyle = '#ffffff'; for (let i = 0; i < 70; i++) { g.globalAlpha = 0.3 + Math.random() * 0.6; g.fillRect(Math.random() * 256, Math.random() * 200, 1.4, 1.4); } }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createInterior(person, leg = 0) {
  const job = person.stops.filter((s) => s.type === 'job')[leg];
  const accent = job.accent || '#5b7cfa';
  const rooms = job.rooms;
  const root = new THREE.Scene();
  let scene = root;
  const night = !!job.style?.night;
  root.background = backdrop(night);
  const hemi = new THREE.HemisphereLight(night ? '#e3e6ff' : '#ffffff', night ? '#c9b8d8' : '#ffe0bd', night ? 1.3 : 1.75);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(night ? '#ffe0b0' : '#fff3df', night ? 1.7 : 2.1);
  const hemi0 = hemi.intensity, sun0 = sun.intensity;
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(Math.min(innerWidth, innerHeight) < 600 ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 14, bottom: -6, near: 1, far: 60 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  root.add(sun, sun.target);

  const anim = [];           // (t, dt, heroX) => void
  const npcs = [];

  // ---- shell: floors, walls, doorways -----------------------------------
  const zones = [
    { x0: -3, x1: 8, wall: '#fff6e6', floor: '#f0dcc1' },
    ...rooms.map((r, i) => ({ x0: 8 + i * 10, x1: 18 + i * 10, ...(LOOKS[r.kind] || LOOKS.tracing) })),
    { x0: 38, x1: 43, wall: '#fff6e6', floor: '#f0dcc1' },
  ];
  const X0 = zones[0].x0, X1 = zones[zones.length - 1].x1, TOTAL = X1 - X0, XC = (X0 + X1) / 2;
  for (const z of zones) {
    const w = z.x1 - z.x0, cx = (z.x0 + z.x1) / 2;
    box(scene, w, 0.5, DEPTH, z.floor, cx, -0.25, ZC, 0.04).castShadow = false;
    box(scene, w, WH, 0.3, z.wall, cx, WH / 2, ZB - 0.15, 0.02).castShadow = false;
    box(scene, w, 0.2, 0.08, '#ffffff', cx, 0.1, ZB + 0.04, 0.02).castShadow = false;
  }
  box(scene, TOTAL + 0.8, 0.5, DEPTH + 0.4, '#e2cfb4', XC, -0.75, ZC, 0.06).castShadow = false;
  box(scene, TOTAL + 0.6, 0.4, DEPTH + 0.2, '#f3e7d3', XC, WH + 0.2, ZC, 0.06).castShadow = false;
  // the floor above, still locked
  box(scene, TOTAL + 0.6, 4.6, 0.3, '#f8eedd', XC, WH + 2.7, ZB - 0.15, 0.04).castShadow = false;
  box(scene, TOTAL + 1.0, 0.5, DEPTH + 0.5, accent, XC, WH + 5.2, ZC, 0.14).castShadow = false;
  for (let x = X0 + 3; x < X1 - 1; x += 4.4) {
    box(scene, 1.9, 2.0, 0.1, '#ffffff', x, WH + 2.6, ZB + 0.02, 0.12).castShadow = false;
    box(scene, 1.6, 1.7, 0.12, mat(night ? '#232c5c' : '#bfe3f7', { roughness: 0.3 }), x, WH + 2.6, ZB + 0.04, 0.08).castShadow = false;
    if (night && Math.abs(x - 21) < 2.3) ball(scene, 0.34, glow('#fff6d6', 1.2), x + 0.3, WH + 2.95, ZB + 0.12, 16).scale.z = 0.2;
  }
  // end walls
  for (const x of [X0 - 0.15, X1 + 0.15]) box(scene, 0.3, WH, DEPTH, '#f1e4cf', x, WH / 2, ZC, 0.03);
  // dividers with doorways
  for (const z of zones.slice(1)) {
    const x = z.x0;
    box(scene, 0.3, WH, 2.3, '#fbf3e6', x, WH / 2, ZB + 1.15, 0.04);
    box(scene, 0.3, WH - 3.3, ZF - (ZB + 2.3), '#fbf3e6', x, 3.3 + (WH - 3.3) / 2, (ZB + 2.3 + ZF) / 2, 0.04);
    box(scene, 0.4, 3.3, 0.16, accent, x, 1.65, ZB + 2.36, 0.05);
    box(scene, 0.4, 0.16, ZF - (ZB + 2.3), accent, x, 3.3, (ZB + 2.3 + ZF) / 2, 0.05);
  }

  const wz = ZB + 0.02;                                     // flush with the back wall
  const wallTitle = (text, x, color) => sign(scene, text, 5.6, 0.72, x, 4.72, wz, { w: 1024, h: 132, size: 96, weight: 700, bg: null, fg: color });
  function screen(x, y, w, h) {
    box(scene, w, h, 0.14, '#20242e', x, y, ZB + 0.08, 0.1);
    box(scene, w - 0.16, h - 0.16, 0.15, '#2b3142', x, y, ZB + 0.085, 0.06).castShadow = false;
    return ZB + 0.17;
  }
  function desk(x, z, w = 2.4, color = '#e9c79a') {
    box(scene, w, 0.1, 1.0, color, x, 0.95, z, 0.04);
    for (const sx of [-1, 1]) box(scene, 0.1, 0.95, 0.9, '#ffffff', x + sx * (w / 2 - 0.12), 0.475, z, 0.03);
  }
  function plant(x, z, s = 1) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.scale.setScalar(s);
    scene.add(g);
    cyl(g, 0.3, 0.22, 0.5, '#ffffff', 0, 0.25, 0, 16);
    ball(g, 0.42, '#7ec36b', 0, 0.9, 0, 14);
    ball(g, 0.3, '#8fd07a', 0.26, 1.2, 0.05, 12);
    ball(g, 0.28, '#6fb873', -0.24, 1.15, -0.05, 12);
    anim.push((t) => { g.rotation.z = Math.sin(t * 1.3 + x) * 0.02; });
  }
  function pizza(x, y, z, n = 3, open = false) {
    const g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = 0.2;
    scene.add(g);
    for (let i = 0; i < n; i++) box(g, 0.62, 0.07, 0.62, i % 2 ? '#efe1c6' : '#f7ecd6', (i % 2) * 0.03, 0.035 + i * 0.075, 0, 0.015).rotation.y = i * 0.12;
    if (open) {
      const lid = box(g, 0.62, 0.03, 0.62, '#f7ecd6', 0, 0.035 + n * 0.075 + 0.28, -0.3, 0.01);
      lid.rotation.x = -1.25;
      const pie = cyl(g, 0.25, 0.25, 0.03, '#f2b84b', 0, 0.035 + n * 0.075, 0, 18);
      pie.castShadow = false;
      for (const [px, pz] of [[0.08, 0.06], [-0.1, 0.02], [0.02, -0.12], [-0.05, 0.14]]) cyl(g, 0.035, 0.035, 0.035, '#d43a3a', px, 0.04 + n * 0.075, pz, 8).castShadow = false;
    }
  }
  function laptop(x, z, ry = 0) {
    const g = new THREE.Group();
    g.position.set(x, 1.0, z); g.rotation.y = ry;
    scene.add(g);
    box(g, 0.62, 0.035, 0.42, '#dfe3ea', 0, 0.02, 0, 0.015);
    const lid = box(g, 0.62, 0.42, 0.03, '#dfe3ea', 0, 0.23, -0.21, 0.015);
    lid.rotation.x = -0.2;
    box(g, 0.54, 0.34, 0.01, glow('#bfe3f7', 0.6), 0, 0.23, -0.19, 0.005).rotation.x = -0.2;
  }

  // ---- lobby ------------------------------------------------------------
  {
    // the door we came in through
    box(scene, 0.12, 3.2, 2.0, '#2f3440', X0 + 0.07, 1.6, 0.4, 0.05);
    box(scene, 0.14, 2.9, 1.7, glow('#cfeeff', 0.7), X0 + 0.08, 1.5, 0.4, 0.04).castShadow = false;
    box(scene, 1.5, 0.04, 2.0, '#e2578f', X0 + 1.1, 0.02, 0.4, 0.015).castShadow = false;
    // wall sign
    box(scene, 5.2, 1.15, 0.12, '#ffffff', 4.2, 3.9, ZB + 0.06, 0.2);
    sign(scene, job.company, 4.8, 0.88, 4.2, 3.9, ZB + 0.13, { w: 1024, h: 190, size: 118, weight: 700, bg: null, fg: '#2f3440' });
    box(scene, 5.2, 0.1, 0.14, accent, 4.2, 3.24, ZB + 0.07, 0.04);
    // reception desk
    box(scene, 3.2, 1.15, 0.9, '#ffffff', 4.2, 0.575, -1.5, 0.16);
    box(scene, 3.4, 0.1, 1.05, '#e9c79a', 4.2, 1.2, -1.5, 0.04);
    box(scene, 3.0, 0.5, 0.04, accent, 4.2, 0.62, -1.04, 0.02).castShadow = false;
    sign(scene, 'WELCOME', 2.2, 0.36, 4.2, 0.62, -1.015, { w: 600, h: 100, size: 70, weight: 700, bg: null, fg: '#ffffff' });
    laptop(5.1, -1.5, -0.3);
    cyl(scene, 0.09, 0.07, 0.16, '#ff7a59', 3.3, 1.33, -1.35, 12);
    // sofa
    box(scene, 2.4, 0.5, 1.0, '#ffd166', -0.6, 0.4, -2.5, 0.2);
    box(scene, 2.4, 0.9, 0.3, '#ffd166', -0.6, 0.95, -2.95, 0.14);
    for (const sx of [-1, 1]) box(scene, 0.3, 0.75, 1.0, '#f5b82e', -0.6 + sx * 1.2, 0.55, -2.5, 0.12);
    ball(scene, 0.24, '#ff7a59', -1.2, 0.82, -2.55, 12).scale.set(1, 0.8, 0.6);
    plant(1.5, -2.7, 1.1);
    plant(7.1, -2.7, 0.9);
    // wall clock that shows the real time
    const clock = new THREE.Group();
    clock.position.set(-0.6, 3.6, wz + 0.02);
    scene.add(clock);
    put(clock, new THREE.CylinderGeometry(0.52, 0.52, 0.08, 32), mat('#2f3440'), 0, 0, 0).rotation.x = Math.PI / 2;
    put(clock, new THREE.CylinderGeometry(0.45, 0.45, 0.09, 32), mat('#ffffff'), 0, 0, 0.005, false).rotation.x = Math.PI / 2;
    const hand = (len, w, c) => {
      const g = new THREE.Group();
      g.position.z = 0.06;
      clock.add(g);
      box(g, w, len, 0.02, c, 0, len / 2 - 0.03, 0, 0.008).castShadow = false;
      return g;
    };
    const hh = hand(0.26, 0.05, '#2f3440'), mh = hand(0.38, 0.035, '#2f3440'), sh = hand(0.4, 0.015, '#ff5d5d');
    anim.push(() => {
      const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
      hh.rotation.z = -(h / 12) * Math.PI * 2; mh.rotation.z = -(m / 60) * Math.PI * 2; sh.rotation.z = -(Math.floor(s) / 60) * Math.PI * 2;
    });
    // receptionist
    const r = createCharacter({ hair: 'bun', hairColor: '#4b2e1f', skin: '#c68654', top: '#27b08b', bottom: '#2f3440', skirt: false, glasses: true });
    r.pack.visible = false;
    r.root.position.set(3.6, 0, -2.35);
    scene.add(r.root);
    npcs.push({ c: r, x: 3.6, reach: 4.5 });
    if (leg % 2) r.setLook({ hair: 'long', hairColor: '#2a1c17', skin: '#eebd93', top: '#ff7a59', bottom: '#34507a', skirt: true, glasses: false });
  }

  const BUILD = {};
  // ---- Deep Tracing ------------------------------------------------------
  BUILD.tracing = (R) => {
    const cx = 13;
    wallTitle(R.wall, cx, '#3d4a8a');
    // server racks
    const leds = [glow('#5dffa0'), glow('#5dffa0'), glow('#ffd166'), glow('#7cc4f2')];
    for (let i = 0; i < 3; i++) {
      const x = 9.5 + i * 1.3;
      box(scene, 1.05, 3.3, 1.0, '#2f3440', x, 1.65, -2.8, 0.1);
      for (let k = 0; k < 7; k++) {
        box(scene, 0.8, 0.3, 0.04, '#3a4152', x, 0.5 + k * 0.4, -2.29, 0.03).castShadow = false;
        for (let j = 0; j < 4; j++) {
          box(scene, 0.08, 0.08, 0.03, leds[(i * 7 + k * 3 + j * 5) % leds.length], x - 0.28 + j * 0.13, 0.5 + k * 0.4, -2.265, 0.02).castShadow = false;
        }
      }
    }
    anim.push((t) => { leds.forEach((m, i) => { m.emissiveIntensity = Math.sin(t * (3 + i * 1.7) + i * 2) > -0.2 ? 1.1 : 0.15; }); });

    // three clouds on the wall, with a trace hopping between them
    const tints = ['#ffffff', '#ffe2bd', '#cfe9ff'];
    const nodes = [[14.0, 2.95], [17.0, 2.95], [15.5, 3.92]].map(([x, y], i) => {
      const g = new THREE.Group();
      g.position.set(x, y, ZB + 0.28);
      scene.add(g);
      const m = mat(tints[i]);
      for (const [dx, dy, r] of [[0, 0, 0.36], [0.36, -0.06, 0.28], [-0.36, -0.07, 0.26], [0.1, 0.2, 0.26]]) ball(g, r, m, dx, dy, 0, 16).scale.z = 0.5;
      return g;
    });
    const linkMat = mat('#9aa6d8');
    for (let i = 0; i < 3; i++) {
      const a = nodes[i].position, b = nodes[(i + 1) % 3].position;
      const l = box(scene, a.distanceTo(b), 0.05, 0.03, linkMat, (a.x + b.x) / 2, (a.y + b.y) / 2, ZB + 0.06, 0.012);
      l.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
      l.castShadow = false;
    }
    const pulse = ball(scene, 0.11, glow('#ff7a59', 1.6), 0, 0, 0, 14);
    pulse.castShadow = false;
    anim.push((t) => {
      const u = (t * 0.55) % 3, i = Math.floor(u), f = u - i;
      const a = nodes[i].position, b = nodes[(i + 1) % 3].position;
      const e = f * f * (3 - 2 * f);
      pulse.position.set(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e, ZB + 0.12);
      nodes.forEach((n, k) => {
        const hit = k === i ? Math.max(0, 1 - f * 5) : k === (i + 1) % 3 ? Math.max(0, (f - 0.85) / 0.15) : 0;
        n.scale.setScalar(1 + hit * 0.16);
      });
    });

    // desk with a trace on the monitor
    desk(15.55, -2.3, 2.6);
    box(scene, 0.12, 0.3, 0.12, '#5d6478', 15.55, 1.12, -2.55, 0.03);
    box(scene, 1.9, 1.05, 0.1, '#20242e', 15.55, 1.75, -2.55, 0.08);
    box(scene, 1.76, 0.92, 0.11, '#2b3142', 15.55, 1.75, -2.545, 0.05).castShadow = false;
    const spans = [[0.0, 1.5, '#7cc4f2'], [0.12, 0.7, '#5dffa0'], [0.5, 0.55, '#ffd166'], [0.82, 0.5, '#ff7a59'], [1.0, 0.45, '#c7a6ff']].map(([off, len, c], i) => {
      const m = box(scene, len, 0.1, 0.02, glow(c, 0.8), 0, 2.07 - i * 0.16, -2.48, 0.03);
      m.castShadow = false;
      return { m, off, len };
    });
    anim.push((t) => {
      const tt = t % 3.6;
      spans.forEach((s, i) => {
        const k = THREE.MathUtils.clamp((tt - 0.2 - i * 0.38) / 0.45, 0, 1);
        const e = 1 - (1 - k) * (1 - k);
        s.m.scale.x = Math.max(0.001, e);
        s.m.position.x = 14.75 + s.off + (s.len * e) / 2;
      });
    });
    laptop(14.7, -2.15, 0.35);
    cyl(scene, 0.09, 0.07, 0.16, '#ffffff', 16.5, 1.08, -2.0, 12);
    // chair
    box(scene, 0.7, 0.12, 0.7, accent, 15.6, 0.62, -1.25, 0.05);
    box(scene, 0.7, 0.8, 0.12, accent, 15.6, 1.05, -0.92, 0.06);
    cyl(scene, 0.05, 0.05, 0.6, '#5d6478', 15.6, 0.3, -1.25, 8);
    cyl(scene, 0.32, 0.32, 0.05, '#5d6478', 15.6, 0.03, -1.25, 14);
    box(scene, 2.3, 0.5, 0.06, '#ffffff', 10.8, 3.95, ZB + 0.04, 0.1);
    sign(scene, R.chips[0], 2.1, 0.36, 10.8, 3.95, ZB + 0.08, { w: 640, h: 110, size: 62, bg: null, fg: '#3d4a8a' });
  };

  // ---- live dashboards ---------------------------------------------------
  BUILD.dashboards = (R) => {
    const cx = 23;
    wallTitle(R.wall, cx, '#1f7a5c');
    // bar chart
    let sz = screen(20.1, 2.75, 2.5, 1.9);
    const barCols = ['#7cc4f2', '#5dffa0', '#ffd166', '#ff7a59', '#c7a6ff', '#7cc4f2'];
    const bars = barCols.map((c, i) => {
      const m = box(scene, 0.24, 1, 0.04, glow(c, 0.75), 19.2 + i * 0.36, 2.5, sz, 0.02);
      m.castShadow = false;
      return { m, h: 0.4, to: 0.4 + Math.random() };
    });
    let nextBars = 0;
    anim.push((t, dt) => {
      if (t > nextBars) { nextBars = t + 1.3; bars.forEach((b) => { b.to = 0.25 + Math.random() * 1.2; }); }
      bars.forEach((b) => { b.h += (b.to - b.h) * (1 - Math.exp(-dt * 5)); b.m.scale.y = b.h; b.m.position.y = 2.0 + b.h / 2; });
    });
    // live wave
    sz = screen(23, 2.75, 2.5, 1.9);
    const wave = Array.from({ length: 16 }, (_, i) => {
      const m = box(scene, 0.1, 1, 0.04, glow('#5dffa0', 0.8), 21.97 + i * 0.137, 2.5, sz, 0.02);
      m.castShadow = false;
      return m;
    });
    anim.push((t) => wave.forEach((m, i) => {
      const h = 0.62 + 0.42 * Math.sin(t * 2.2 - i * 0.5) + 0.2 * Math.sin(t * 3.7 - i * 1.1);
      m.scale.y = Math.max(0.08, h); m.position.y = 2.0 + m.scale.y / 2;
    }));
    // gauge
    sz = screen(25.9, 2.75, 2.5, 1.9);
    const segOff = mat('#414a60'), segOn = glow('#ffd166', 0.9);
    const segs = Array.from({ length: 13 }, (_, i) => {
      const a = Math.PI * 1.15 - (i / 12) * Math.PI * 1.3;
      const m = box(scene, 0.13, 0.26, 0.04, segOff, 25.9 + Math.cos(a) * 0.62, 2.55 + Math.sin(a) * 0.62, sz, 0.03);
      m.rotation.z = a - Math.PI / 2;
      m.castShadow = false;
      return m;
    });
    const needle = new THREE.Group();
    needle.position.set(25.9, 2.55, sz + 0.02);
    scene.add(needle);
    box(needle, 0.04, 0.46, 0.02, glow('#ff7a59', 1), 0, 0.23, 0, 0.012).castShadow = false;
    ball(scene, 0.07, '#ffffff', 25.9, 2.55, sz + 0.02, 10).castShadow = false;
    anim.push((t) => {
      const v = 0.5 + 0.38 * Math.sin(t * 0.9) + 0.08 * Math.sin(t * 4.3);
      const lit = Math.round(v * 12);
      segs.forEach((m, i) => { m.material = i <= lit ? segOn : segOff; });
      needle.rotation.z = Math.PI * 1.15 - v * Math.PI * 1.3 - Math.PI / 2;
    });
    // furniture
    desk(20.4, -2.2, 2.2, '#ffffff');
    laptop(20.4, -2.1, 0);
    cyl(scene, 0.09, 0.07, 0.16, '#ffd166', 21.1, 1.08, -1.95, 12);
    const bag = ball(scene, 0.62, '#ff8fa3', 26.3, 0.42, -2.2, 18);
    bag.scale.set(1.15, 0.72, 1);
    plant(27.2, -2.8, 1.15);
    box(scene, 2.6, 0.03, 1.6, '#ffffff', 23.4, 0.015, -0.9, 0.01).castShadow = false;
    const mate = createCharacter({ hair: 'short', hairColor: '#6b6f7b', skin: '#f6d3b3', top: '#8a63e8', bottom: '#3a3f4d', skirt: false, glasses: false });
    mate.pack.visible = false;
    mate.root.position.set(23.6, 0, -1.9);
    mate.root.rotation.y = 0.2;
    scene.add(mate.root);
    npcs.push({ c: mate, x: 23.6 + scene.position.x, reach: 3.2 });
  };

  // ---- component library -------------------------------------------------
  BUILD.blocks = (R) => {
    const cx = 33;
    wallTitle(R.wall, cx, '#a14a22');
    // shelf of building blocks
    const sx = 30.4, sy = 0.5, cell = 0.92;
    box(scene, cell * 3 + 0.2, cell * 3 + 0.2, 0.12, '#ffffff', sx + cell, sy + cell * 1.5, ZB + 0.06, 0.05);
    for (let i = 0; i <= 3; i++) {
      box(scene, cell * 3 + 0.2, 0.09, 0.7, '#ffffff', sx + cell, sy + i * cell, ZB + 0.4, 0.03);
      box(scene, 0.09, cell * 3 + 0.1, 0.7, '#ffffff', sx - cell / 2 + i * cell, sy + cell * 1.5, ZB + 0.4, 0.03);
    }
    const pal = ['#ff7a59', '#5b7cfa', '#27b08b', '#f5b82e', '#e2578f', '#8a63e8', '#7cc4f2', '#ff8fa3', '#5dbf8a'];
    const names = { 4: 'Form', 2: 'Table' };
    const shelfBlocks = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const i = r * 3 + c, big = names[i];
      const w = big ? 0.7 : 0.4 + ((i * 7) % 3) * 0.1, h = big ? 0.5 : 0.34 + ((i * 5) % 3) * 0.08;
      const x = sx + c * cell, y = sy + r * cell + 0.05 + h / 2;
      const b = box(scene, w, h, 0.42, pal[i], x, y, ZB + 0.45, 0.08);
      if (big) sign(scene, big, w * 0.9, h * 0.6, x, y, ZB + 0.665, { w: 320, h: 150, size: 84, weight: 700, bg: null, fg: '#ffffff' });
      shelfBlocks.push({ b, y });
    }
    // workbench where blocks snap together
    desk(34.9, -2.1, 2.8, '#e9c79a');
    const tower = [['#5b7cfa', 1.3, 0.32], ['#27b08b', 1.0, 0.32], ['#f5b82e', 1.0, 0.32], ['#ff7a59', 0.6, 0.32]].map(([c, w, h], i) => {
      const m = box(scene, w, h, 0.5, c, 34.9 + (i === 1 ? -0.15 : i === 2 ? 0.15 : 0), 0, -2.1, 0.07);
      return { m, rest: 1.0 + 0.16 + i * 0.33, i };
    });
    anim.push((t) => {
      const tt = t % 6;
      tower.forEach((b) => {
        const k = THREE.MathUtils.clamp((tt - 0.3 - b.i * 0.55) / 0.5, 0, 1);
        const bounce = k < 1 ? 1 - Math.pow(1 - k, 3) : 1;
        const out = THREE.MathUtils.clamp((tt - 4.9) / 0.5, 0, 1);
        b.m.position.y = b.rest + (1 - bounce) * 2.4;
        const s = (k > 0 ? 1 : 0) * (1 - out) * (1 + 0.12 * Math.sin(Math.min(1, k * 1.2) * Math.PI) * (k < 1 ? 1 : 0));
        b.m.scale.setScalar(Math.max(0.001, s));
      });
    });
    // three teams, each using the same blocks
    const teamCols = ['#e2578f', '#27b08b', '#5b7cfa'];
    teamCols.forEach((c, i) => {
      const x = 36.25 + i * 0.62, y = 2.0 + (i % 2) * 0.5;
      box(scene, 0.5, 0.07, 0.5, '#ffffff', x, y, ZB + 0.3, 0.02);
      const b1 = box(scene, 0.34, 0.2, 0.3, '#5b7cfa', x, y + 0.14, ZB + 0.3, 0.05);
      const b2 = box(scene, 0.24, 0.18, 0.3, '#ff7a59', x, y + 0.33, ZB + 0.3, 0.05);
      cyl(scene, 0.012, 0.012, 0.5, '#5d6478', x + 0.2, y + 0.28, ZB + 0.12, 6);
      box(scene, 0.2, 0.13, 0.01, c, x + 0.3, y + 0.46, ZB + 0.12, 0.004).castShadow = false;
      anim.push((t) => { const s = 1 + 0.05 * Math.sin(t * 2.4 + i * 2); b1.scale.setScalar(s); b2.scale.setScalar(s); });
    });
    box(scene, 2.2, 0.5, 0.06, '#ffffff', 36.87, 3.6, ZB + 0.04, 0.1);
    sign(scene, 'Used by many teams', 2.05, 0.34, 36.87, 3.6, ZB + 0.08, { w: 640, h: 106, size: 58, bg: null, fg: '#a14a22' });
    plant(29.0, -2.8, 0.9);
    anim.push((t) => shelfBlocks.forEach((s, i) => { s.b.position.y = s.y + Math.max(0, Math.sin(t * 1.6 + i * 0.9) - 0.94) * 1.4; }));
  };

  // ---- built from scratch: a website assembling itself, and a rocket ------
  BUILD.browser = (R) => {
    wallTitle(R.wall, 13, LOOKS.browser.ink);
    const bx = 11.6, by = 2.55, bw = 5.0, bh = 2.9, z = ZB + 0.15;
    box(scene, bw, bh, 0.12, '#ffffff', bx, by, ZB + 0.07, 0.16);
    box(scene, bw, 0.42, 0.13, '#e6ebf2', bx, by + bh / 2 - 0.21, ZB + 0.075, 0.14).castShadow = false;
    ['#ff6b6b', '#ffd166', '#5dbf8a'].forEach((c, i) => { ball(scene, 0.065, c, bx - bw / 2 + 0.3 + i * 0.21, by + bh / 2 - 0.21, z, 10).castShadow = false; });
    box(scene, 2.5, 0.2, 0.02, '#ffffff', bx + 0.4, by + bh / 2 - 0.21, z - 0.005, 0.09).castShadow = false;
    const parts = [
      [bx, by + 0.82, 4.5, 0.26, accent],
      [bx - 1.05, by + 0.08, 2.4, 1.0, '#ffd166'],
      [bx + 1.4, by + 0.4, 1.7, 0.2, '#cfd6e4'],
      [bx + 1.2, by + 0.1, 1.3, 0.2, '#cfd6e4'],
      [bx + 0.95, by - 0.24, 0.8, 0.26, '#ff7a59'],
      [bx - 1.55, by - 0.95, 1.3, 0.62, '#c7a6ff'],
      [bx, by - 0.95, 1.3, 0.62, '#7cc4f2'],
      [bx + 1.55, by - 0.95, 1.3, 0.62, '#ff8fa3'],
    ].map(([x, y, w, h, c]) => { const m = box(scene, w, h, 0.05, c, x, y, z, 0.06); m.castShadow = false; return m; });
    anim.push((t) => {
      const tt = t % 6.5;
      parts.forEach((m, i) => {
        const k = clamp((tt - 0.3 - i * 0.42) / 0.4, 0, 1), out = clamp((tt - 5.8) / 0.4, 0, 1);
        const e = k < 1 ? 1 - Math.pow(1 - k, 3) : 1, over = k < 1 ? 1 + 0.2 * Math.sin(k * Math.PI) : 1;
        m.scale.setScalar(Math.max(0.001, e * over * (1 - out)));
      });
    });
    desk(10.4, -2.25, 2.2, '#ffffff');
    laptop(10.4, -2.15, 0.15);
    cyl(scene, 0.09, 0.07, 0.16, '#ff7a59', 11.1, 1.08, -2.0, 12);
    pizza(9.7, 1.0, -2.3, 2, true);
    pizza(12.3, 0, -2.9, 4);
    box(scene, 0.7, 0.12, 0.7, accent, 10.4, 0.62, -1.2, 0.05);
    box(scene, 0.7, 0.8, 0.12, accent, 10.4, 1.05, -0.87, 0.06);
    cyl(scene, 0.05, 0.05, 0.6, '#5d6478', 10.4, 0.3, -1.2, 8);
    cyl(scene, 0.32, 0.32, 0.05, '#5d6478', 10.4, 0.03, -1.2, 14);
    // the rocket: fast first loads
    cyl(scene, 0.85, 0.95, 0.16, '#5d6478', 16.3, 0.08, -2.0, 24);
    const rocket = new THREE.Group();
    rocket.position.set(16.3, 0.5, -2.0);
    scene.add(rocket);
    cyl(rocket, 0.36, 0.36, 1.25, '#ffffff', 0, 1.0, 0, 24);
    put(rocket, new THREE.ConeGeometry(0.36, 0.75, 24), mat('#ff7a59'), 0, 2.0, 0);
    cyl(rocket, 0.2, 0.3, 0.22, '#5d6478', 0, 0.28, 0, 16);
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Group();
      fin.rotation.y = (i / 3) * Math.PI * 2 + 0.5;
      rocket.add(fin);
      box(fin, 0.08, 0.55, 0.42, accent, 0, 0.6, 0.5, 0.03);
    }
    ball(rocket, 0.15, mat('#8fd6f2', { roughness: 0.2 }), 0, 1.25, 0.3, 14).scale.z = 0.5;
    put(rocket, new THREE.TorusGeometry(0.15, 0.03, 8, 20), mat('#5d6478'), 0, 1.25, 0.335);
    const flame = put(rocket, new THREE.ConeGeometry(0.2, 0.7, 14), glow('#ffb347', 1.4), 0, -0.15, 0, false);
    flame.rotation.x = Math.PI;
    const flame2 = put(rocket, new THREE.ConeGeometry(0.11, 0.45, 12), glow('#fff3c4', 1.6), 0, -0.05, 0, false);
    flame2.rotation.x = Math.PI;
    anim.push((t) => {
      rocket.position.y = 0.55 + 0.14 * Math.sin(t * 2.1);
      rocket.rotation.z = 0.04 * Math.sin(t * 1.3);
      rocket.rotation.y = t * 0.3;
      flame.scale.set(1, 0.8 + 0.35 * Math.sin(t * 31) * Math.sin(t * 17), 1);
      flame2.scale.y = 0.8 + 0.3 * Math.sin(t * 43);
    });
    box(scene, 2.5, 0.5, 0.06, '#ffffff', 16.3, 3.75, ZB + 0.04, 0.1);
    sign(scene, 'Fast first loads', 2.3, 0.36, 16.3, 3.75, ZB + 0.08, { w: 640, h: 104, size: 60, bg: null, fg: LOOKS.browser.ink });
    plant(8.9, -2.9, 0.85);
  };

  // ---- Bifrost: the rainbow bridge and a control desk ---------------------
  BUILD.bifrost = (R) => {
    const ink = LOOKS.bifrost.ink;
    wallTitle(R.wall, 13, ink);
    const cols = ['#ff6b6b', '#ffa64d', '#ffd166', '#5dbf8a', '#7cc4f2', '#c7a6ff'];
    const arcs = cols.map((c, i) => {
      const m = put(scene, new THREE.TorusGeometry(2.05 - i * 0.2, 0.105, 10, 48, Math.PI), glow(c, 0.35), 11.3, 1.2, ZB + 0.14, false);
      return m;
    });
    anim.push((t) => arcs.forEach((m, i) => { m.material.emissiveIntensity = 0.32 + 0.3 * Math.max(0, Math.sin(t * 2.2 - i * 0.7)); }));
    for (const cx of [9.75, 12.85]) {
      const m = mat('#ffffff');
      for (const [dx, dy, r] of [[0, 0, 0.42], [0.4, -0.06, 0.32], [-0.4, -0.07, 0.3], [0.1, 0.24, 0.3]]) ball(scene, r, m, cx + dx, 1.2 + dy, ZB + 0.3, 16).scale.z = 0.55;
    }
    // the design system, kept under the rainbow
    sign(scene, 'Aa', 0.9, 0.62, 11.3, 2.25, wz, { w: 220, h: 150, size: 120, weight: 700, bg: null, fg: ink });
    ['#18b7a6', '#ffd166', '#ff7a59', '#5b7cfa'].forEach((c, i) => {
      const d = put(scene, new THREE.CylinderGeometry(0.15, 0.15, 0.05, 20), mat(c), 10.8 + i * 0.34, 1.72, ZB + 0.04, false);
      d.rotation.x = Math.PI / 2;
    });
    // admin panel on the wall: rows with switches that flip on
    const sz = screen(16.0, 3.0, 2.7, 1.6);
    const rows = [0, 1, 2, 3].map((i) => {
      const y = 3.5 - i * 0.33;
      box(scene, 1.3, 0.12, 0.03, '#56607a', 15.6, y, sz, 0.04).castShadow = false;
      const pill = box(scene, 0.42, 0.2, 0.03, glow('#5dbf8a', 0.5), 16.85, y, sz, 0.09);
      pill.castShadow = false;
      const knob = ball(scene, 0.075, '#ffffff', 16.75, y, sz + 0.03, 10);
      knob.castShadow = false;
      return { pill, knob, k: 0 };
    });
    anim.push((t, dt) => rows.forEach((r, i) => {
      const on = Math.sin(t * 0.9 + i * 1.7) > -0.3 ? 1 : 0;
      r.k += (on - r.k) * (1 - Math.exp(-dt * 12));
      r.knob.position.x = 16.75 + r.k * 0.2;
      r.pill.material.color.set(on ? '#5dbf8a' : '#6b7284');
      r.pill.material.emissive.set(on ? '#5dbf8a' : '#000000');
    }));
    // control desk
    box(scene, 2.8, 0.95, 1.0, '#ffffff', 16.0, 0.475, -2.3, 0.14);
    const top = box(scene, 2.8, 0.14, 1.05, '#2f3440', 16.0, 1.06, -2.3, 0.05);
    top.rotation.x = 0.16;
    const btn = ['#ff6b6b', '#ffd166', '#5dbf8a', '#7cc4f2', '#c7a6ff'].map((c, i) => {
      const b = ball(scene, 0.085, glow(c, 0.8), 15.2 + i * 0.26, 1.2, -2.45, 10);
      b.castShadow = false;
      return b;
    });
    anim.push((t) => btn.forEach((b, i) => { b.material.emissiveIntensity = Math.sin(t * 3 + i * 1.3) > 0 ? 1.2 : 0.2; }));
    const levers = [16.75, 17.05].map((x, i) => {
      const g = new THREE.Group();
      g.position.set(x, 1.12, -2.2);
      scene.add(g);
      cyl(g, 0.025, 0.025, 0.36, '#dfe3ea', 0, 0.18, 0, 8);
      ball(g, 0.07, i ? '#ff7a59' : accent, 0, 0.38, 0, 10);
      return g;
    });
    anim.push((t) => levers.forEach((g, i) => { g.rotation.x = 0.5 * Math.sin(t * 1.4 + i * 2.2); }));
    // +70% on a little stand
    cyl(scene, 0.05, 0.05, 1.3, '#5d6478', 13.9, 0.65, -2.2, 8);
    cyl(scene, 0.34, 0.34, 0.06, '#5d6478', 13.9, 0.03, -2.2, 14);
    box(scene, 1.7, 1.0, 0.1, '#ffffff', 13.9, 1.75, -2.2, 0.14);
    sign(scene, '+70%', 1.5, 0.58, 13.9, 1.86, -2.14, { w: 360, h: 140, size: 120, weight: 700, bg: null, fg: '#1f9d6b' });
    sign(scene, 'efficiency', 1.3, 0.26, 13.9, 1.45, -2.14, { w: 360, h: 72, size: 52, bg: null, fg: '#6b7284' });
    const arrow = put(scene, new THREE.ConeGeometry(0.16, 0.3, 3), glow('#1f9d6b', 0.5), 13.9, 2.55, -2.2);
    anim.push((t) => { arrow.position.y = 2.5 + 0.1 * Math.abs(Math.sin(t * 2.4)); });
    plant(17.3, -2.9, 0.8);
  };

  // ---- payments: a card machine, coins, and a 3D thing that changes -------
  BUILD.payments = (R) => {
    const ink = LOOKS.payments.ink;
    wallTitle(R.wall, 13, ink);
    // counter and card machine
    box(scene, 3.3, 1.05, 1.0, '#ffffff', 10.5, 0.525, -2.3, 0.14);
    box(scene, 3.5, 0.1, 1.15, '#e9c79a', 10.5, 1.1, -2.3, 0.04);
    box(scene, 3.0, 0.42, 0.04, accent, 10.5, 0.6, -1.79, 0.02).castShadow = false;
    sign(scene, R.chips[0].toUpperCase(), 2.3, 0.3, 10.5, 0.6, -1.765, { w: 640, h: 84, size: 60, weight: 700, bg: null, fg: '#ffffff' });
    const term = new THREE.Group();
    term.position.set(9.7, 1.15, -2.2);
    term.rotation.x = -0.35;
    scene.add(term);
    box(term, 0.52, 0.8, 0.2, '#2f3440', 0, 0.4, 0, 0.06);
    const tscreen = box(term, 0.4, 0.3, 0.02, glow('#7cc4f2', 0.8), 0, 0.58, 0.105, 0.03);
    tscreen.castShadow = false;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) box(term, 0.09, 0.07, 0.02, '#dfe3ea', -0.13 + c * 0.13, 0.33 - r * 0.1, 0.105, 0.02).castShadow = false;
    const card = box(scene, 0.5, 0.32, 0.025, '#5b7cfa', 9.7, 2.3, -2.42, 0.04);
    box(card, 0.5, 0.06, 0.03, '#2f3440', 0, 0.07, 0, 0.005).castShadow = false;
    anim.push((t) => {
      const tt = t % 4;
      const dip = tt < 1 ? tt : tt < 2.4 ? 1 : Math.max(0, 1 - (tt - 2.4) / 0.6);
      const e = dip * dip * (3 - 2 * dip);
      card.position.y = 2.45 - e * 0.5;
      const ok = tt > 1.2 && tt < 3;
      tscreen.material.color.set(ok ? '#5dffa0' : '#7cc4f2');
      tscreen.material.emissive.set(ok ? '#5dffa0' : '#7cc4f2');
    });
    // coins
    const gold = new THREE.MeshStandardMaterial({ color: '#ffcf4d', roughness: 0.35, metalness: 0.35, emissive: '#b8860b', emissiveIntensity: 0.15 });
    const coinGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.07, 20);
    [[10.7, 3], [11.2, 5], [11.7, 2]].forEach(([x, n]) => { for (let i = 0; i < n; i++) put(scene, coinGeo, gold, x, 1.19 + i * 0.075, -2.25 + (i % 2) * 0.02); });
    cyl(scene, 0.5, 0.6, 0.9, '#ffffff', 13.6, 0.45, -2.2, 24);
    const big = new THREE.Group();
    big.position.set(13.6, 1.75, -2.2);
    scene.add(big);
    const disc = put(big, new THREE.CylinderGeometry(0.55, 0.55, 0.1, 36), gold);
    disc.rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) {
      const st = put(big, new THREE.CylinderGeometry(0.3, 0.3, 0.02, 5), mat('#fff3c4'), 0, 0, s * 0.055, false);
      st.rotation.x = Math.PI / 2;
    }
    const sparks = [0, 1, 2].map((i) => { const m = ball(scene, 0.06, glow('#fff3c4', 1.5), 0, 0, 0, 8); m.castShadow = false; return m; });
    anim.push((t) => {
      big.rotation.y = t * 1.8;
      big.position.y = 1.75 + 0.12 * Math.sin(t * 2);
      sparks.forEach((m, i) => { const a = t * 1.4 + i * 2.1; m.position.set(13.6 + Math.cos(a) * 0.85, 1.75 + Math.sin(a * 1.3) * 0.5, -2.2 + Math.sin(a) * 0.4); m.scale.setScalar(0.6 + 0.5 * Math.sin(t * 5 + i)); });
    });
    box(scene, 2.4, 0.5, 0.06, '#ffffff', 10.5, 3.6, ZB + 0.04, 0.1);
    sign(scene, `↻  ${R.chips[1]}`, 2.2, 0.36, 10.5, 3.6, ZB + 0.08, { w: 640, h: 104, size: 60, bg: null, fg: ink });
    pizza(11.55, 1.15, -2.35, 2, true);
    box(scene, 2.0, 0.5, 0.06, '#ffffff', 13.6, 3.6, ZB + 0.04, 0.1);
    sign(scene, R.chips[2], 1.8, 0.36, 13.6, 3.6, ZB + 0.08, { w: 560, h: 104, size: 60, bg: null, fg: ink });
    // the thing coins unlock: a 3D shape that restyles itself
    cyl(scene, 0.75, 0.85, 0.7, '#ffffff', 16.4, 0.35, -2.1, 28);
    const ring = put(scene, new THREE.TorusGeometry(0.72, 0.04, 8, 40), glow(accent, 0.9), 16.4, 0.72, -2.1, false);
    ring.rotation.x = Math.PI / 2;
    const shapeMat = new THREE.MeshStandardMaterial({ color: '#ff7a59', roughness: 0.45 });
    const shapes = [new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.SphereGeometry(0.52, 24, 18), new THREE.TorusKnotGeometry(0.34, 0.13, 80, 12), new THREE.ConeGeometry(0.5, 0.95, 5), new THREE.OctahedronGeometry(0.58)];
    const shape = put(scene, shapes[0], shapeMat, 16.4, 1.75, -2.1);
    const tones = ['#ff7a59', '#5b7cfa', '#18b7a6', '#ffd166', '#e2578f'];
    let cur = -1;
    anim.push((t) => {
      const step = Math.floor(t / 1.6), f = (t / 1.6) % 1;
      if (step !== cur) { cur = step; shape.geometry = shapes[step % shapes.length]; shapeMat.color.set(tones[step % tones.length]); }
      shape.rotation.set(t * 0.6, t * 1.1, 0);
      shape.position.y = 1.75 + 0.1 * Math.sin(t * 2.2);
      shape.scale.setScalar(f < 0.25 ? 0.55 + 0.45 * Math.sin((f / 0.25) * Math.PI * 0.5) * (1 + 0.25 * Math.sin((f / 0.25) * Math.PI)) : 1);
      ring.material.emissiveIntensity = 0.6 + 0.5 * Math.sin(t * 4);
    });
    box(scene, 2.2, 0.5, 0.06, '#ffffff', 16.4, 3.6, ZB + 0.04, 0.1);
    sign(scene, 'Real-time 3D', 2.0, 0.36, 16.4, 3.6, ZB + 0.08, { w: 600, h: 104, size: 60, bg: null, fg: ink });
    const mate = createCharacter({ hair: 'pony', hairColor: '#8a5a2b', skin: '#eebd93', top: '#f5b82e', bottom: '#34507a', skirt: false, glasses: false });
    mate.pack.visible = false;
    mate.root.position.set(11.9, 0, -3.0);
    scene.add(mate.root);
    npcs.push({ c: mate, x: 11.9 + scene.position.x, reach: 3.4 });
  };

  // ---- ten interns, one job ----------------------------------------------
  BUILD.interns = (R) => {
    const ink = LOOKS.interns.ink;
    wallTitle(R.wall, 13, ink);
    const skins = ['#f6d3b3', '#eebd93', '#e0a676', '#c68654', '#9c6238'];
    const pick = 7;                                   // front row, middle
    let chosen = null;
    for (let i = 0; i < 10; i++) {
      const row = i < 5 ? 0 : 1, col = i % 5;
      const g = new THREE.Group();
      g.position.set(9.9 + col * 1.55 + row * 0.3, 0, row ? -1.55 : -2.75);
      scene.add(g);
      box(g, 1.05, 0.08, 0.55, '#ffffff', 0, 0.72, 0.42, 0.03);
      for (const sx of [-1, 1]) box(g, 0.06, 0.72, 0.45, '#dfe3ea', sx * 0.46, 0.36, 0.42, 0.02);
      box(g, 0.36, 0.25, 0.03, glow('#bfe3f7', 0.5), 0, 0.9, 0.36, 0.02).rotation.x = -0.2;
      const p = new THREE.Group();
      g.add(p);
      const me = i === pick;
      put(p, new THREE.CapsuleGeometry(0.19, 0.34, 6, 12), mat(me ? person.look.top : '#c9cfdb'), 0, 0.62, 0);
      ball(p, 0.21, me ? person.look.skin : skins[i % skins.length], 0, 1.16, 0, 14);
      put(p, new THREE.SphereGeometry(0.22, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(me ? person.look.hairColor : ['#2a1c17', '#4b2e1f', '#17110f'][i % 3]), 0, 1.19, -0.02);
      if (me) chosen = p;
      else anim.push((t) => { p.position.y = 0.02 * Math.sin(t * 5 + i * 1.9); p.rotation.y = 0.25 * Math.sin(t * 0.7 + i); });
    }
    // the spotlight finds one of them
    const cx = 9.9 + 2 * 1.55 + 0.3, cz = -1.55;
    const beam = put(scene, new THREE.ConeGeometry(0.95, 4.3, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }), cx, 3.15, cz, false);
    const pool = put(scene, new THREE.CircleGeometry(0.95, 28), new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.4, depthWrite: false }), cx, 0.02, cz, false);
    pool.rotation.x = -Math.PI / 2;
    cyl(scene, 0.22, 0.3, 0.3, '#2f3440', cx, WH - 0.15, cz, 14).castShadow = false;
    const star = put(scene, new THREE.OctahedronGeometry(0.2), glow('#ffd166', 1.2), cx, 2.0, cz, false);
    const tag = new THREE.Group();
    tag.position.set(cx, 2.55, cz);
    scene.add(tag);
    box(tag, 1.5, 0.42, 0.06, '#1f9d6b', 0, 0, 0, 0.12).castShadow = false;
    sign(tag, 'FULL-TIME', 1.3, 0.28, 0, 0, 0.04, { w: 420, h: 90, size: 64, weight: 700, bg: null, fg: '#ffffff' });
    anim.push((t) => {
      const tt = t % 7, sweep = tt < 3;
      const sx = sweep ? cx + Math.sin(tt * 2.4) * 2.6 * (1 - tt / 3) : cx;
      beam.position.x = pool.position.x = sx;
      const on = sweep ? 0 : Math.min(1, (tt - 3) * 3);
      star.visible = tag.visible = on > 0;
      star.rotation.y = t * 3; star.position.y = 2.05 + 0.08 * Math.sin(t * 4);
      tag.scale.setScalar(Math.max(0.001, on * (1 + 0.15 * Math.sin(Math.min(1, on) * Math.PI))));
      chosen.position.y = on ? Math.abs(Math.sin(t * 6)) * 0.22 : 0;
    });
    // two weeks
    box(scene, 1.5, 1.5, 0.08, '#ffffff', 17.0, 3.2, ZB + 0.05, 0.1);
    box(scene, 1.5, 0.4, 0.09, '#ff5d5d', 17.0, 3.75, ZB + 0.055, 0.1).castShadow = false;
    sign(scene, 'WEEKS', 1.2, 0.3, 17.0, 3.75, ZB + 0.11, { w: 300, h: 80, size: 56, weight: 700, bg: null, fg: '#ffffff' });
    sign(scene, '2', 1.0, 0.8, 17.0, 3.0, ZB + 0.1, { w: 220, h: 180, size: 150, weight: 700, bg: null, fg: '#2f3440' });
  };

  // ---- people search --------------------------------------------------------
  BUILD.search = (R) => {
    const ink = LOOKS.search.ink;
    wallTitle(R.wall, 13, ink);
    box(scene, 5.6, 0.62, 0.1, '#ffffff', 12.2, 3.8, ZB + 0.06, 0.3);
    put(scene, new THREE.TorusGeometry(0.13, 0.035, 8, 20), mat(accent), 9.85, 3.83, ZB + 0.13);
    box(scene, 0.05, 0.16, 0.04, accent, 9.96, 3.67, ZB + 0.13, 0.02).rotation.z = 0.7;
    sign(scene, 'a React developer in Noida…', 4.4, 0.36, 12.55, 3.8, ZB + 0.12, { w: 980, h: 84, size: 56, bg: null, fg: '#56607a' });
    const cards = [];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
      const g = new THREE.Group();
      g.position.set(10.1 + c * 1.4, 2.75 - r * 1.05, ZB + 0.08);
      scene.add(g);
      const bg = box(g, 1.22, 0.88, 0.06, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, emissive: '#5dbf8a', emissiveIntensity: 0 }), 0, 0, 0, 0.1);
      const av = put(g, new THREE.CylinderGeometry(0.17, 0.17, 0.03, 20), mat(['#ffd166', '#ff8fa3', '#7cc4f2', '#c7a6ff'][(r + c) % 4]), -0.33, 0.1, 0.04, false);
      av.rotation.x = Math.PI / 2;
      box(g, 0.5, 0.09, 0.02, '#56607a', 0.22, 0.2, 0.04, 0.03).castShadow = false;
      box(g, 0.38, 0.07, 0.02, '#cfd6e4', 0.16, 0.03, 0.04, 0.03).castShadow = false;
      box(g, 0.9, 0.07, 0.02, '#e6ebf2', 0, -0.24, 0.04, 0.03).castShadow = false;
      cards.push({ g, bg, i: r * 4 + c });
    }
    const order = [2, 5, 0, 7, 3, 4, 1, 6];
    anim.push((t) => {
      const tt = t % 8;
      cards.forEach((c) => {
        const k = clamp((tt - 0.8 - order[c.i] * 0.55) / 0.35, 0, 1), out = clamp((tt - 7.3) / 0.4, 0, 1);
        const hit = order[c.i] < 5;
        c.g.scale.setScalar(Math.max(0.001, (k < 1 ? k * (1 + 0.25 * Math.sin(k * Math.PI)) : 1) * (1 - out)));
        c.bg.material.emissiveIntensity = hit && k >= 1 ? 0.18 + 0.12 * Math.sin(t * 4 + c.i) : 0;
      });
    });
    // a big magnifying glass that keeps looking
    const lens = new THREE.Group();
    lens.position.set(16.6, 1.9, -1.9);
    scene.add(lens);
    put(lens, new THREE.TorusGeometry(0.62, 0.09, 12, 36), mat(accent), 0, 0, 0);
    const gl = put(lens, new THREE.CylinderGeometry(0.58, 0.58, 0.04, 32), new THREE.MeshStandardMaterial({ color: '#cfeeff', transparent: true, opacity: 0.45, roughness: 0.1 }), 0, 0, 0, false);
    gl.rotation.x = Math.PI / 2;
    const hd = cyl(lens, 0.07, 0.09, 0.9, '#2f3440', 0.72, -0.72, 0, 12);
    hd.rotation.z = Math.PI / 4;
    anim.push((t) => { lens.position.x = 16.4 + 0.5 * Math.sin(t * 0.9); lens.position.y = 1.9 + 0.15 * Math.sin(t * 1.7); lens.rotation.z = 0.12 * Math.sin(t * 1.1); });
    cyl(scene, 0.05, 0.05, 1.0, '#5d6478', 16.5, 0.5, -2.7, 8);
    cyl(scene, 0.34, 0.34, 0.06, '#5d6478', 16.5, 0.03, -2.7, 14);
    box(scene, 2.0, 0.9, 0.1, '#ffffff', 16.5, 1.3, -2.7, 0.14);
    sign(scene, R.chips[0].split(' ')[0], 1.8, 0.5, 16.5, 1.4, -2.64, { w: 420, h: 120, size: 100, weight: 700, bg: null, fg: ink });
    sign(scene, 'profiles', 1.2, 0.24, 16.5, 1.04, -2.64, { w: 320, h: 66, size: 48, bg: null, fg: '#6b7284' });
    plant(8.9, -2.9, 0.85);
  };

  // ---- Redrob AI: a chat that streams ------------------------------------------
  BUILD.chat = (R) => {
    const ink = LOOKS.chat.ink;
    wallTitle(R.wall, 13, ink);
    const px = 11.7;
    box(scene, 5.2, 3.0, 0.12, '#ffffff', px, 2.5, ZB + 0.07, 0.2);
    box(scene, 5.2, 0.4, 0.13, '#eef1f7', px, 3.8, ZB + 0.075, 0.16).castShadow = false;
    ball(scene, 0.08, accent, px - 2.3, 3.8, ZB + 0.15, 10).castShadow = false;
    const z = ZB + 0.15;
    const you = box(scene, 2.3, 0.42, 0.05, accent, px + 1.2, 3.2, z, 0.18);
    you.castShadow = false;
    box(you, 1.7, 0.09, 0.02, '#ffffff', 0, 0, 0.03, 0.03).castShadow = false;
    const bot = ball(scene, 0.17, glow(accent, 0.5), px - 2.2, 2.55, z + 0.05, 14);
    bot.castShadow = false;
    const lines = [3.2, 3.5, 2.4, 3.3, 1.6].map((w, i) => {
      const m = box(scene, w, 0.13, 0.03, '#56607a', px - 1.85 + w / 2, 2.62 - i * 0.27, z, 0.05);
      m.castShadow = false;
      return { m, w };
    });
    const cursor = box(scene, 0.07, 0.19, 0.03, glow(accent, 1), 0, 0, z, 0.02);
    cursor.castShadow = false;
    box(scene, 4.7, 0.36, 0.04, '#f3f5fa', px, 1.25, z - 0.01, 0.16).castShadow = false;
    anim.push((t) => {
      const tt = t % 7;
      you.scale.setScalar(Math.max(0.001, clamp(tt / 0.3, 0, 1) * (1 - clamp((tt - 6.5) / 0.3, 0, 1))));
      let cx = px - 1.85, cy = 2.62;
      lines.forEach((l, i) => {
        const k = clamp((tt - 1.1 - i * 0.85) / 0.8, 0, 1) * (tt > 6.5 ? 0 : 1);
        l.m.scale.x = Math.max(0.001, k);
        l.m.position.x = px - 1.85 + (l.w * k) / 2;
        if (k > 0) { cx = px - 1.85 + l.w * k + 0.08; cy = 2.62 - i * 0.27; }
      });
      cursor.position.set(cx, cy, z);
      cursor.visible = tt > 0.8 && tt < 6.5 && Math.sin(t * 9) > -0.3;
      bot.scale.setScalar(1 + 0.12 * Math.sin(t * 5));
    });
    // a small helper robot
    const rb = new THREE.Group();
    rb.position.set(15.6, 1.2, -2.0);
    scene.add(rb);
    box(rb, 0.95, 0.75, 0.7, '#ffffff', 0, 0.55, 0, 0.2);
    box(rb, 0.72, 0.4, 0.04, '#20242e', 0, 0.58, 0.35, 0.1).castShadow = false;
    const eyes = [-0.17, 0.17].map((x) => { const e = ball(rb, 0.075, glow('#7cf2c8', 1.3), x, 0.6, 0.37, 10); e.castShadow = false; return e; });
    cyl(rb, 0.02, 0.02, 0.28, '#5d6478', 0, 1.05, 0, 6);
    const tip = ball(rb, 0.07, glow(accent, 1.2), 0, 1.22, 0, 10);
    box(rb, 0.6, 0.5, 0.5, accent, 0, -0.12, 0, 0.16);
    for (const sx of [-1, 1]) ball(rb, 0.11, '#ffffff', sx * 0.42, -0.05, 0, 10);
    const jet = put(rb, new THREE.ConeGeometry(0.16, 0.4, 12), glow('#8fd6f2', 1.2), 0, -0.55, 0, false);
    jet.rotation.x = Math.PI;
    anim.push((t, dt, hx) => {
      rb.position.y = 1.25 + 0.14 * Math.sin(t * 1.8);
      rb.rotation.y = clamp((hx - scene.position.x - 15.6) * 0.25, -0.7, 0.7);
      rb.rotation.z = 0.05 * Math.sin(t * 1.2);
      const blink = (t % 3.4) < 0.12 ? 0.15 : 1;
      eyes.forEach((e) => { e.scale.y = blink; });
      tip.material.emissiveIntensity = 0.6 + 0.8 * Math.abs(Math.sin(t * 3));
      jet.scale.y = 0.8 + 0.3 * Math.sin(t * 27);
    });
    // 14 languages
    box(scene, 2.9, 1.5, 0.08, '#ffffff', 16.2, 3.3, ZB + 0.05, 0.16);
    sign(scene, 'Hello · नमस्ते · Hola', 2.6, 0.36, 16.2, 3.65, ZB + 0.1, { w: 720, h: 100, size: 62, weight: 600, bg: null, fg: ink });
    sign(scene, 'こんにちは · 안녕 · Olá', 2.6, 0.36, 16.2, 3.25, ZB + 0.1, { w: 720, h: 100, size: 62, weight: 600, bg: null, fg: '#56607a' });
    sign(scene, R.chips[1], 2.0, 0.28, 16.2, 2.85, ZB + 0.1, { w: 520, h: 76, size: 54, weight: 700, bg: null, fg: accent });
    plant(8.9, -2.9, 0.85);
  };

  // ---- Kaabil: the agent that applies for you -----------------------------------
  BUILD.kaabil = (R) => {
    const ink = LOOKS.kaabil.ink;
    wallTitle(R.wall, 13, ink);
    // jobs that fit you
    box(scene, 3.4, 2.5, 0.1, '#ffffff', 10.4, 2.7, ZB + 0.06, 0.16);
    sign(scene, 'Jobs that fit you', 2.9, 0.34, 10.4, 3.65, ZB + 0.12, { w: 760, h: 90, size: 60, weight: 700, bg: null, fg: ink });
    const ticks = [0, 1, 2].map((i) => {
      const y = 3.05 - i * 0.62;
      box(scene, 2.9, 0.5, 0.04, '#f3f5fa', 10.4, y, ZB + 0.12, 0.1).castShadow = false;
      box(scene, 0.34, 0.34, 0.03, ['#7cc4f2', '#ffd166', '#c7a6ff'][i], 9.25, y, ZB + 0.15, 0.08).castShadow = false;
      box(scene, 1.3, 0.09, 0.02, '#56607a', 10.25, y + 0.08, ZB + 0.15, 0.03).castShadow = false;
      box(scene, 0.9, 0.07, 0.02, '#cfd6e4', 10.05, y - 0.1, ZB + 0.15, 0.03).castShadow = false;
      const tk = ball(scene, 0.13, glow('#1f9d6b', 0.8), 11.55, y, ZB + 0.16, 12);
      tk.castShadow = false;
      return tk;
    });
    // the agent at its desk
    desk(10.6, -2.2, 2.2, '#ffffff');
    laptop(10.3, -2.1, 0.1);
    const ag = new THREE.Group();
    ag.position.set(11.3, 1.0, -2.2);
    scene.add(ag);
    box(ag, 0.6, 0.5, 0.5, '#ffffff', 0, 0.62, 0, 0.16);
    box(ag, 0.46, 0.26, 0.03, '#20242e', 0, 0.64, 0.25, 0.07).castShadow = false;
    for (const x of [-0.11, 0.11]) ball(ag, 0.05, glow('#ffd166', 1.3), x, 0.65, 0.27, 8).castShadow = false;
    box(ag, 0.42, 0.34, 0.34, accent, 0, 0.2, 0, 0.1);
    const arm = new THREE.Group();
    arm.position.set(0.26, 0.3, 0);
    ag.add(arm);
    box(arm, 0.4, 0.09, 0.09, '#dfe3ea', 0.2, 0, 0, 0.04);
    // letters fly to the recruiter's mailbox
    const mx = 16.4;
    cyl(scene, 0.07, 0.09, 1.3, '#5d6478', mx, 0.65, -2.2, 10);
    const boxm = box(scene, 1.0, 0.7, 0.7, '#ff7a59', mx, 1.6, -2.2, 0.22);
    box(scene, 0.5, 0.08, 0.05, '#2f3440', mx - 0.2, 1.65, -1.84, 0.02).castShadow = false;
    const flag = box(scene, 0.07, 0.42, 0.05, '#ffd166', mx + 0.54, 1.8, -2.0, 0.02);
    sign(scene, 'RECRUITER', 1.5, 0.3, mx, 2.3, -2.2, { w: 460, h: 90, size: 60, weight: 700, bg: '#ffffff', fg: ink, radius: 30 });
    const mails = [0, 1, 2].map((i) => {
      const m = new THREE.Group();
      scene.add(m);
      box(m, 0.42, 0.28, 0.03, '#ffffff', 0, 0, 0, 0.03);
      const fl = put(m, new THREE.ConeGeometry(0.2, 0.16, 3), mat('#e6ebf2'), 0, 0.05, 0.02, false);
      fl.rotation.z = Math.PI; fl.scale.z = 0.1;
      return { m, ph: i / 3 };
    });
    anim.push((t) => {
      let landed = 0;
      mails.forEach((o, i) => {
        const k = (t * 0.33 + o.ph) % 1;
        o.m.position.set(11.9 + (mx - 0.4 - 11.9) * k, 1.6 + Math.sin(k * Math.PI) * 1.5, -2.2 + Math.sin(k * Math.PI) * 0.5);
        o.m.rotation.z = (0.5 - k) * 1.2;
        o.m.scale.setScalar(Math.max(0.001, Math.min(1, k * 8, (1 - k) * 8)));
        if (k > 0.9) landed = 1;
        ticks[i].material.emissiveIntensity = 0.5 + 0.7 * Math.max(0, Math.sin(t * 2.07 + i * 2.1));
      });
      arm.rotation.z = 0.5 * Math.abs(Math.sin(t * Math.PI * 0.99));
      flag.rotation.z = landed ? -0.6 : 0;
      boxm.scale.setScalar(landed ? 1.05 : 1);
    });
    // frontend on top of backend
    const sx = 13.9;
    box(scene, 1.7, 0.75, 1.0, '#2f3440', sx, 0.375, -2.5, 0.1);
    sign(scene, 'Backend', 1.4, 0.34, sx, 0.38, -1.99, { w: 400, h: 96, size: 64, weight: 700, bg: null, fg: '#ffffff' });
    const fe = box(scene, 1.7, 0.75, 1.0, accent, sx, 1.14, -2.5, 0.1);
    const fl2 = sign(scene, 'Frontend', 1.4, 0.34, sx, 1.14, -1.99, { w: 400, h: 96, size: 64, weight: 700, bg: null, fg: '#ffffff' });
    const ai = put(scene, new THREE.IcosahedronGeometry(0.3), glow('#ffd166', 0.9), sx, 2.1, -2.5);
    sign(scene, '+ AI', 0.9, 0.3, sx, 2.65, -2.5, { w: 260, h: 90, size: 66, weight: 700, bg: null, fg: ink });
    anim.push((t) => {
      const tt = t % 5, drop = tt < 0.6 ? 1 - tt / 0.6 : 0;
      fe.position.y = 1.14 + drop * drop * 1.6;
      if (fl2) fl2.position.y = fe.position.y;
      ai.rotation.set(t * 0.8, t * 1.3, 0);
      ai.position.y = 2.1 + 0.1 * Math.sin(t * 2.4) + drop * drop * 1.6;
    });
    plant(17.4, -2.9, 0.8);
  };

  // build one room per thing the person did
  const NOMINAL = { tracing: 8, dashboards: 18, blocks: 28 };
  rooms.forEach((r, i) => {
    const g = new THREE.Group();
    g.position.x = 8 + i * 10 - (NOMINAL[r.kind] ?? 8);
    root.add(g);
    scene = g;
    (BUILD[r.kind] || BUILD.tracing)(r);
    scene = root;
  });

  // ---- the way out -------------------------------------------------------
  {
    box(scene, 0.12, 3.2, 2.0, '#2f3440', X1 - 0.07, 1.6, 0.5, 0.05);
    const door = box(scene, 0.14, 2.9, 1.7, glow('#fff1c4', 0.8), X1 - 0.08, 1.5, 0.5, 0.04);
    door.castShadow = false;
    anim.push((t) => { door.material.emissiveIntensity = 0.75 + 0.25 * Math.sin(t * 2.5); });
    box(scene, 3.2, 0.7, 0.08, accent, 40.5, 3.9, ZB + 0.05, 0.14);
    sign(scene, job.to === 'Present' ? 'TO BE CONTINUED' : 'NEXT STOP  ➜', 2.9, 0.48, 40.5, 3.9, ZB + 0.1, { w: 700, h: 120, size: 74, weight: 700, bg: null, fg: '#ffffff' });
    box(scene, 1.5, 1.5, 0.08, '#ffffff', 40.5, 2.2, ZB + 0.05, 0.1);
    box(scene, 1.5, 0.4, 0.09, '#ff5d5d', 40.5, 2.75, ZB + 0.055, 0.1).castShadow = false;
    const [mon, yr] = job.to === 'Present' ? ['Today', String(new Date().getFullYear())] : job.to.split(' ');
    sign(scene, (mon || '').toUpperCase(), 1.2, 0.3, 40.5, 2.75, ZB + 0.11, { w: 300, h: 80, size: 56, weight: 700, bg: null, fg: '#ffffff' });
    sign(scene, yr || '', 1.3, 0.7, 40.5, 2.02, ZB + 0.1, { w: 320, h: 170, size: 120, weight: 700, bg: null, fg: '#2f3440' });
    plant(39.0, -2.8, 1.0);
  }

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.6, 0, 0.5), new THREE.Vector3(4, 0, 0.9), new THREE.Vector3(10, 0, 0.5), new THREE.Vector3(16, 0, 0.9),
    new THREE.Vector3(23, 0, 0.6), new THREE.Vector3(30, 0, 0.9), new THREE.Vector3(36, 0, 0.6), new THREE.Vector3(40.6, 0, 0.7),
  ], false, 'catmullrom', 0.5);

  function update(t, dt, heroX = 0, dim = 0) {
    for (const f of anim) f(t, dt, heroX);
    // when the story ends badly, the lights go down as he leaves
    const d = night ? dim : 0;
    hemi.intensity = hemi0 * (1 - 0.55 * d);
    sun.intensity = sun0 * (1 - 0.6 * d);
    for (const n of npcs) {
      const near = Math.abs(heroX - n.x) < n.reach;
      n.c.state.waveTo = near ? 1 : 0;
      n.c.state.lookSide = THREE.MathUtils.clamp((heroX - n.x) * 0.12, -0.5, 0.5);
      n.c.update(dt, t + n.x);
    }
    sun.target.position.set(heroX, 0, -1);
    sun.position.set(heroX - 7, 13, 15);
  }
  const roomAt = (x) => (x < 8.4 || x > 38.2 ? -1 : Math.min(rooms.length - 1, Math.floor((x - 8) / 10)));

  return { scene: root, curve, length: curve.getLength(), update, roomAt, rooms };
}
