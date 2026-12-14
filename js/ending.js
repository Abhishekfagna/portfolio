import * as THREE from 'three';
import { mat, put, box, cyl, ball, sign } from './world.js';

// The last stretch of road: a walk along the coast to a pier, while the sun comes up.
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;

function gradient(stops) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 512);
  stops.forEach(([at, col]) => grd.addColorStop(at, col));
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createEnding(person) {
  const scene = new THREE.Scene();
  const jobs = person.stops.filter((s) => s.type === 'job');
  const last = jobs[jobs.length - 1];

  // ---- light and sky: starts before dawn, ends in full morning --------------
  const hemi = new THREE.HemisphereLight('#c9d4ff', '#5a5f8a', 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ff9a6b', 1.3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(Math.min(innerWidth, innerHeight) < 600 ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  scene.background = gradient([[0, '#1d2452'], [0.45, '#4a4a8c'], [0.72, '#c9708a'], [1, '#ffb27a']]);
  scene.fog = new THREE.Fog('#6a5f96', 40, 190);
  const day = new THREE.Mesh(new THREE.PlaneGeometry(900, 420), new THREE.MeshBasicMaterial({ map: gradient([[0, '#58aef0'], [0.4, '#a8dcfa'], [0.66, '#ffe6b8'], [0.8, '#ffd08a'], [1, '#ffc67a']]), transparent: true, opacity: 0, fog: false, depthWrite: false }));
  day.position.set(20, 70, -300);
  scene.add(day);

  const PX = 34, PZ = -11.5;                     // the end of the pier
  const orb = new THREE.Mesh(new THREE.CircleGeometry(13, 48), new THREE.MeshBasicMaterial({ color: '#fff1c9', fog: false }));
  const halo = new THREE.Mesh(new THREE.CircleGeometry(34, 48), new THREE.MeshBasicMaterial({ color: '#ffb06a', transparent: true, opacity: 0.3, fog: false, depthWrite: false }));
  const halo2 = new THREE.Mesh(new THREE.CircleGeometry(70, 48), new THREE.MeshBasicMaterial({ color: '#ff9a6b', transparent: true, opacity: 0.14, fog: false, depthWrite: false }));
  scene.add(orb, halo, halo2);

  // ---- the road -------------------------------------------------------------
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-8, 0, 0.4), new THREE.Vector3(0, 0, -0.6), new THREE.Vector3(8, 0, 0.7), new THREE.Vector3(16, 0, -0.5),
    new THREE.Vector3(24, 0, 0.6), new THREE.Vector3(30.5, 0, 0.2), new THREE.Vector3(PX, 0, -2.6), new THREE.Vector3(PX, 0, PZ + 1.4),
  ], false, 'catmullrom', 0.5);
  const length = curve.getLength();
  {
    const pts = curve.getSpacedPoints(200), pos = [], idx = [];
    for (let i = 0; i < pts.length; i++) {
      const t = curve.getTangentAt(i / (pts.length - 1));
      const nx = -t.z, nz = t.x;
      if (pts[i].z < -3.2 && pts[i].x > PX - 1.5) break;          // the pier takes over
      pos.push(pts[i].x + nx * 0.95, 0.02, pts[i].z + nz * 0.95, pts[i].x - nx * 0.95, 0.02, pts[i].z - nz * 0.95);
    }
    for (let i = 0; i < pos.length / 6 - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const road = new THREE.Mesh(g, mat('#f1dfb5'));
    road.receiveShadow = true;
    scene.add(road);
  }

  // ---- ground: grass, then sand, then the sea ---------------------------------
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(260, 60), mat('#8ccf76'));
  grass.rotation.x = -Math.PI / 2; grass.position.set(20, 0, 26.5); grass.receiveShadow = true;
  scene.add(grass);
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(260, 6.4), mat('#f4dfae'));
  sand.rotation.x = -Math.PI / 2; sand.position.set(20, -0.01, -6.4); sand.receiveShadow = true;
  scene.add(sand);
  const band = new THREE.Mesh(new THREE.PlaneGeometry(260, 1.6), mat('#b9dc8e'));
  band.rotation.x = -Math.PI / 2; band.position.set(20, 0.005, -3.6); band.receiveShadow = true;
  scene.add(band);
  const seaMat = new THREE.MeshStandardMaterial({ color: '#2f5f9a', roughness: 0.32, metalness: 0.1, flatShading: true });
  const seaGeo = new THREE.PlaneGeometry(520, 300, 90, 52);
  seaGeo.rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.position.set(20, -0.32, -157.5);
  scene.add(sea);
  const seaPos = seaGeo.attributes.position, seaBase = Float32Array.from(seaPos.array);
  // foam where the water meets the sand
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(260, 0.7), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }));
  foam.rotation.x = -Math.PI / 2; foam.position.set(20, -0.02, -8.3);
  scene.add(foam);
  // the sun's path on the water
  const glints = [];
  for (let i = 0; i < 22; i++) {
    const w = 1.2 + Math.random() * 3.6 + i * 0.35;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.16 + i * 0.012), new THREE.MeshBasicMaterial({ color: '#fff0c4', transparent: true, opacity: 0, fog: false, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(PX + (Math.random() - 0.5) * (1.5 + i * 0.5), -0.2, -16 - i * 6.2);
    scene.add(m);
    glints.push({ m, ph: Math.random() * 9 });
  }

  // ---- the pier -------------------------------------------------------------
  const pier = new THREE.Group();
  scene.add(pier);
  for (let z = -3.0; z > PZ - 0.2; z -= 0.56) box(pier, 2.5, 0.12, 0.5, z % 1.12 < -0.56 ? '#c9935f' : '#b98250', PX, -0.06, z, 0.03);
  for (let z = -4.2; z > PZ; z -= 2.4) for (const sx of [-1, 1]) cyl(pier, 0.11, 0.13, 1.5, '#8a5f3c', PX + sx * 1.2, -0.3, z, 10);
  for (const sx of [-1, 1]) {
    for (let z = -5; z > PZ; z -= 2.2) cyl(pier, 0.05, 0.05, 0.9, '#8a5f3c', PX + sx * 1.2, 0.45, z, 8);
    box(pier, 0.07, 0.07, 6.6, '#a9795a', PX + sx * 1.2, 0.86, -8.2, 0.02);
  }
  // a lantern at the end
  cyl(pier, 0.05, 0.06, 1.7, '#5d6478', PX + 1.2, 0.85, PZ, 8);
  const lamp = ball(pier, 0.2, new THREE.MeshStandardMaterial({ color: '#fff1c4', emissive: '#ffd27a', emissiveIntensity: 1.4 }), PX + 1.2, 1.85, PZ, 14);
  lamp.castShadow = false;

  // ---- things along the way ----------------------------------------------------
  // signpost
  {
    const g = new THREE.Group();
    g.position.set(-2.4, 0, -2.2);
    scene.add(g);
    cyl(g, 0.07, 0.09, 2.5, '#a9795a', 0, 1.25, 0, 8);
    box(g, 2.5, 0.56, 0.1, '#e9c79a', 0.8, 2.05, 0, 0.05).rotation.z = 0.03;
    sign(g, "What's next  ➜", 2.3, 0.44, 0.8, 2.05, 0.06, { w: 560, h: 110, size: 58, bg: null, fg: '#5a3d2b' });
    box(g, 1.5, 0.44, 0.1, '#e9c79a', -0.42, 1.42, 0, 0.05).rotation.z = -0.04;
    sign(g, `⬅  ${last.short}`, 1.3, 0.34, -0.42, 1.42, 0.06, { w: 400, h: 100, size: 54, bg: null, fg: '#5a3d2b' });
  }
  // palms
  const sway = [];
  const palm = (x, z, s = 1, lean = 0.15) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.z = lean;
    scene.add(g);
    for (let i = 0; i < 6; i++) cyl(g, 0.15 - i * 0.012, 0.17 - i * 0.012, 0.62, i % 2 ? '#a9795a' : '#b98a63', Math.sin(i * 0.5) * 0.06, 0.3 + i * 0.58, 0, 10);
    const top = new THREE.Group();
    top.position.set(0.1, 3.7, 0);
    g.add(top);
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Group();
      leaf.rotation.y = (i / 7) * Math.PI * 2;
      top.add(leaf);
      const l = put(leaf, new THREE.ConeGeometry(0.32, 2.0, 5), mat(i % 2 ? '#5fae7f' : '#7ec36b'), 0.85, -0.12, 0);
      l.rotation.z = -Math.PI / 2 - 0.45; l.scale.z = 0.3;
    }
    ball(top, 0.14, '#7a4a22', 0.1, -0.2, 0.1, 8); ball(top, 0.14, '#7a4a22', -0.12, -0.22, -0.05, 8);
    sway.push({ top, ph: x });
  };
  palm(3.5, -4.6, 1.05, 0.12); palm(11.5, -5.2, 1.25, -0.1); palm(13.2, -4.3, 0.9, 0.2); palm(22.5, -4.9, 1.15, 0.08); palm(28.6, -5.6, 1.0, -0.16); palm(40.5, -4.8, 1.2, 0.14); palm(-6, -4.6, 1.1, -0.08);
  // rocks, bushes, a beach towel and umbrella
  for (const [x, z, r] of [[6.5, -7.6, 0.55], [7.3, -7.9, 0.34], [18.4, -7.8, 0.6], [26.2, -8.0, 0.42], [38.6, -7.7, 0.62], [39.5, -8.0, 0.36]]) ball(scene, r, '#b9b4c4', x, r * 0.35, z, 8).scale.set(1.3, 0.7, 1);
  for (const [x, z, r] of [[-4.5, -3.4, 0.6], [1.2, 3.0, 0.7], [9.5, 2.8, 0.55], [17.5, -3.5, 0.6], [20.3, 3.1, 0.75], [27.2, 2.6, 0.6], [37.5, 1.5, 0.7], [41, -1, 0.6]]) { ball(scene, r, '#6fb873', x, r * 0.6, z, 12); ball(scene, r * 0.7, '#8fd07a', x + r * 0.7, r * 0.5, z + 0.1, 12); }
  {
    const u = new THREE.Group();
    u.position.set(17.2, 0, -5.9);
    scene.add(u);
    box(u, 1.9, 0.03, 0.95, '#ff7a59', 0.9, 0.02, 0.5, 0.01).castShadow = false;
    for (let i = 0; i < 4; i++) box(u, 0.22, 0.035, 0.95, '#ffffff', 0.3 + i * 0.42, 0.022, 0.5, 0.005).castShadow = false;
    cyl(u, 0.035, 0.035, 2.3, '#ffffff', 0, 1.15, 0, 8).rotation.z = 0.12;
    const cap = put(u, new THREE.ConeGeometry(1.35, 0.6, 10), mat('#ffd166'), -0.14, 2.35, 0);
    cap.rotation.z = 0.12;
    ball(u, 0.26, '#e2578f', 1.7, 0.26, -0.3, 14);
  }
  // a bench to sit and think on
  {
    const b = new THREE.Group();
    b.position.set(25.4, 0, -2.6);
    scene.add(b);
    box(b, 1.9, 0.1, 0.55, '#e2b07e', 0, 0.5, 0, 0.04);
    box(b, 1.9, 0.5, 0.08, '#e2b07e', 0, 0.9, 0.26, 0.04).rotation.x = 0.12;
    for (const x of [-0.8, 0.8]) box(b, 0.1, 0.5, 0.5, '#5d6478', x, 0.25, 0, 0.03);
  }
  // sailboat
  const boat = new THREE.Group();
  boat.position.set(14, -0.1, -38);
  scene.add(boat);
  box(boat, 3.2, 0.7, 1.2, '#ffffff', 0, 0.2, 0, 0.3);
  cyl(boat, 0.05, 0.05, 4.2, '#8a5f3c', 0, 2.4, 0, 8);
  const sail = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0.1, 0.8, 0, 2.2, 0.8, 0, 0.1, 4.3, 0], 3)), new THREE.MeshStandardMaterial({ color: '#ff7a59', side: THREE.DoubleSide }));
  sail.geometry.computeVertexNormals();
  boat.add(sail);
  // islands on the horizon
  for (const [x, z, r, c] of [[-40, -150, 26, '#5f6fa8'], [-14, -170, 16, '#6878b0'], [92, -160, 30, '#5f6fa8'], [120, -175, 18, '#6878b0']]) { const isl = ball(scene, r, c, x, -r * 0.62, z, 14); isl.castShadow = false; isl.scale.set(1.6, 1, 1); }
  // clouds
  const clouds = [];
  for (const [x, y, z, s] of [[-30, 26, -120, 1.5], [0, 34, -150, 2.0], [58, 30, -140, 1.7], [86, 38, -170, 2.2], [26, 44, -180, 1.6]]) {
    const g = new THREE.Group();
    g.position.set(x, y, z); g.scale.setScalar(s);
    const m = new THREE.MeshBasicMaterial({ color: '#ffd9c9', fog: false, transparent: true, opacity: 0.9 });
    for (const [dx, dy, r] of [[0, 0, 3], [3.2, -0.3, 2.3], [-3.2, -0.4, 2.1], [1, 1.5, 2.2]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); b.position.set(dx, dy, 0); b.scale.set(1.2, 0.7, 0.6); g.add(b); }
    scene.add(g);
    clouds.push({ g, m, x });
  }
  // gulls
  const gulls = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, fog: false });
    const wings = [-1, 1].map((sx) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), m); w.position.x = sx * 0.42; g.add(w); return { w, sx }; });
    scene.add(g);
    gulls.push({ g, wings, ph: i * 1.7, r: 9 + i * 3.5, y: 8 + i * 1.3, sp: 0.16 + i * 0.03 });
  }

  // ---- per-frame life -----------------------------------------------------------
  let k = 0.08;
  const cDawn = new THREE.Color('#2f5f9a'), cDay = new THREE.Color('#3fa0d8');
  const fDawn = new THREE.Color('#6a5f96'), fDay = new THREE.Color('#ffd9b0');
  const lDawn = new THREE.Color('#ff9a6b'), lDay = new THREE.Color('#fff0d8');
  const hDawn = new THREE.Color('#c9d4ff'), hDay = new THREE.Color('#e6f4ff');
  function update(t, dt, { p = 0, lights = 0 } = {}) {
    // the sun comes up as he walks, and finishes rising once he arrives
    const want = clamp(0.08 + p * 0.7 + lights * 0.3, 0, 1);
    k += (want - k) * (1 - Math.exp(-dt * 1.4));
    const e = k * k * (3 - 2 * k);
    const sy = lerp(-16, 30, e);
    orb.position.set(PX, sy, -290); halo.position.set(PX, sy, -291); halo2.position.set(PX, sy, -292);
    halo.material.opacity = 0.34 - e * 0.12; halo2.material.opacity = 0.2 - e * 0.1;
    day.material.opacity = e;
    scene.fog.color.lerpColors(fDawn, fDay, e);
    seaMat.color.lerpColors(cDawn, cDay, e);
    sun.color.lerpColors(lDawn, lDay, e); sun.intensity = lerp(1.2, 2.5, e);
    hemi.color.lerpColors(hDawn, hDay, e); hemi.intensity = lerp(0.85, 1.55, e);
    lamp.material.emissiveIntensity = 1.5 * (1 - e) + 0.1;
    for (const c of clouds) { c.g.position.x = c.x + Math.sin(t * 0.03 + c.x) * 6; c.m.color.setRGB(1, lerp(0.8, 1, e), lerp(0.74, 1, e)); }
    for (let i = 0; i < seaPos.count; i++) {
      const x = seaBase[i * 3], z = seaBase[i * 3 + 2];
      seaPos.array[i * 3 + 1] = Math.sin(x * 0.16 + t * 0.9) * 0.12 + Math.sin(z * 0.21 + t * 0.7) * 0.1;
    }
    seaPos.needsUpdate = true;
    foam.position.z = -8.3 + Math.sin(t * 0.8) * 0.3; foam.material.opacity = 0.5 + 0.25 * Math.sin(t * 0.8 + 1.2);
    for (const g of glints) { g.m.material.opacity = clamp(sy / 6 + 0.9, 0, 1) * (0.35 + 0.5 * Math.abs(Math.sin(t * 2.3 + g.ph))); g.m.scale.x = 0.7 + 0.4 * Math.sin(t * 1.7 + g.ph); }
    boat.position.x = 14 + t * 0.35 % 90; boat.position.y = -0.12 + Math.sin(t * 1.1) * 0.08; boat.rotation.z = Math.sin(t * 0.9) * 0.05;
    for (const s of sway) s.top.rotation.z = Math.sin(t * 0.9 + s.ph) * 0.05;
    for (const b of gulls) {
      const a = t * b.sp + b.ph;
      b.g.position.set(PX - 6 + Math.cos(a) * b.r, b.y + Math.sin(a * 2) * 0.6, -30 + Math.sin(a) * b.r * 0.6);
      b.g.rotation.y = -a;
      for (const w of b.wings) w.w.rotation.z = w.sx * (0.25 + 0.45 * Math.sin(t * 5 + b.ph));
    }
  }

  return {
    scene, sun, curve, length, update,
    office: { x: PX, z: PZ, frontZ: PZ + 1.4, width: 9, height: 5.2 },
    start: curve.getPointAt(0),
  };
}
