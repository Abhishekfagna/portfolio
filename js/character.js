import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// A toy-like person built from soft shapes. Faces +Z. Feet on y = 0.
// Everything about the look is data, so every visitor can make it theirs.

const HIP_Y = 0.795;
const lerp = THREE.MathUtils.lerp;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...extra });
}
function add(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
// A limb segment that hangs down from its pivot.
function limb(parent, len, r, mat, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  add(g, new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 6, 14), mat, 0, -len / 2, 0);
  parent.add(g);
  return g;
}

export function createCharacter(look) {
  const root = new THREE.Group();
  const M = {
    skin: std(look.skin),
    top: std(look.top),
    bottom: std(look.bottom),
    leg: std(look.bottom),
    hair: std(look.hairColor, { roughness: 0.95 }),
    shoe: std('#ffffff', { roughness: 0.6 }),
    sole: std('#3a3f4d'),
    dark: std('#231c26', { roughness: 0.4 }),
    white: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    cheek: new THREE.MeshBasicMaterial({ color: '#ff8f8f', transparent: true, opacity: 0.45 }),
    pack: std('#3f4a66'),
    packTrim: std('#ffd166'),
    badge: std('#ffffff', { roughness: 0.5 }),
    lanyard: std('#5b7cfa'),
    glass: std('#2b2d3a', { roughness: 0.4 }),
  };

  // ---- body -------------------------------------------------------------
  const body = new THREE.Group();
  body.position.y = HIP_Y;
  root.add(body);

  const torso = add(body, new THREE.CapsuleGeometry(0.25, 0.3, 8, 20), M.top, 0, 0.36, 0);
  torso.scale.set(1, 1, 0.84);
  const hips = add(body, new THREE.SphereGeometry(0.245, 20, 14), M.bottom, 0, 0.06, 0);
  hips.scale.set(1, 0.62, 0.84);

  const skirt = add(body, new THREE.CylinderGeometry(0.22, 0.4, 0.4, 24, 1, false), M.bottom, 0, -0.1, 0);
  skirt.scale.z = 0.9;

  // backpack
  const pack = new THREE.Group();
  pack.position.set(0, 0.4, -0.27);
  body.add(pack);
  add(pack, new RoundedBoxGeometry(0.38, 0.46, 0.2, 4, 0.08), M.pack);
  add(pack, new RoundedBoxGeometry(0.26, 0.18, 0.08, 3, 0.035), M.packTrim, 0, -0.08, -0.1);
  add(pack, new THREE.TorusGeometry(0.06, 0.018, 6, 14, Math.PI), M.pack, 0, 0.24, 0);

  // lanyard + badge (pops on at the first job)
  const badge = new THREE.Group();
  badge.position.set(0, 0.5, 0);
  body.add(badge);
  const strap = add(badge, new THREE.TorusGeometry(0.2, 0.012, 6, 24), M.lanyard, 0, 0.06, 0.03);
  strap.rotation.x = Math.PI / 2 - 0.55;
  strap.scale.y = 1.25;
  add(badge, new RoundedBoxGeometry(0.13, 0.17, 0.02, 2, 0.01), M.badge, 0, -0.14, 0.235);
  add(badge, new THREE.BoxGeometry(0.07, 0.025, 0.005), M.lanyard, 0, -0.17, 0.247);
  add(badge, new THREE.SphereGeometry(0.022, 8, 8), M.skin, 0, -0.115, 0.247);
  badge.scale.setScalar(0.001);
  badge.visible = false;

  // ---- head -------------------------------------------------------------
  const head = new THREE.Group();
  head.position.y = 0.98;
  body.add(head);
  const R = 0.34;
  const skull = add(head, new THREE.SphereGeometry(R, 32, 24), M.skin);
  skull.scale.set(1, 0.96, 0.95);
  add(head, new THREE.SphereGeometry(0.06, 10, 10), M.skin, R * 0.98, -0.03, 0);
  add(head, new THREE.SphereGeometry(0.06, 10, 10), M.skin, -R * 0.98, -0.03, 0);
  add(body, new THREE.CylinderGeometry(0.09, 0.1, 0.12, 12), M.skin, 0, 0.7, 0);

  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Group();
    e.position.set(sx * 0.115, 0.0, 0.3);
    head.add(e);
    const ball = add(e, new THREE.SphereGeometry(0.042, 14, 12), M.dark);
    ball.scale.set(1, 1.25, 0.55);
    ball.castShadow = false;
    const hl = add(e, new THREE.SphereGeometry(0.013, 8, 8), M.white, 0.014, 0.02, 0.022);
    hl.castShadow = false;
    eyes.push(e);
    const ch = add(head, new THREE.SphereGeometry(0.055, 12, 10), M.cheek, sx * 0.205, -0.1, 0.245);
    ch.scale.set(1, 0.7, 0.25);
    ch.rotation.y = sx * 0.7;
    ch.castShadow = false;
  }
  for (const sx of [-1, 1]) {
    const brow = add(head, new THREE.CapsuleGeometry(0.011, 0.07, 4, 8), M.hair, sx * 0.118, 0.085, 0.305);
    brow.rotation.z = Math.PI / 2 + sx * 0.14;
    brow.castShadow = false;
  }
  const smile = add(head, new THREE.TorusGeometry(0.055, 0.013, 8, 18, Math.PI), M.dark, 0, -0.085, 0.312);
  smile.rotation.z = Math.PI;
  smile.rotation.x = -0.15;
  smile.castShadow = false;
  const mouth = add(head, new THREE.SphereGeometry(0.045, 14, 10), M.dark, 0, -0.115, 0.3);
  mouth.scale.set(1.1, 0.6, 0.4);
  mouth.castShadow = false;
  mouth.visible = false;

  // light beard: a soft shadow over the jaw
  const beard = add(head, new THREE.SphereGeometry(R * 1.012, 32, 14, Math.PI * 0.04, Math.PI * 0.92, Math.PI * 0.63, Math.PI * 0.37),
    new THREE.MeshStandardMaterial({ color: look.hairColor, roughness: 1, transparent: true, opacity: 0.34, depthWrite: false }));
  beard.scale.set(1, 0.96, 0.95);
  beard.castShadow = false;
  const tache = add(head, new THREE.CapsuleGeometry(0.014, 0.085, 4, 8), beard.material, 0, -0.052, 0.318);
  tache.rotation.z = Math.PI / 2;
  tache.castShadow = false;

  const hair = new THREE.Group();
  head.add(hair);
  const glasses = new THREE.Group();
  head.add(glasses);
  for (const sx of [-1, 1]) {
    add(glasses, new THREE.TorusGeometry(0.075, 0.012, 8, 22), M.glass, sx * 0.115, 0.0, 0.325).castShadow = false;
  }
  add(glasses, new THREE.BoxGeometry(0.08, 0.014, 0.014), M.glass, 0, 0.01, 0.335).castShadow = false;

  let pony = null;
  function buildHair(style) {
    for (const c of [...hair.children]) { c.geometry?.dispose?.(); hair.remove(c); }
    while (hair.children.length) hair.remove(hair.children[0]);
    pony = null;
    if (style === 'short') {
      // a modern cut: short faded sides, and a textured top swept up and to one side
      const fade = add(hair, new THREE.SphereGeometry(R * 1.035, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.6), M.hair);
      fade.rotation.x = -0.5;
      fade.scale.set(1, 0.96, 0.97);
      for (const sx of [-1, 1]) add(hair, new THREE.SphereGeometry(0.06, 10, 8), M.hair, sx * 0.315, 0.0, 0.07).scale.set(0.4, 1.5, 0.8);   // sideburns
      // the top: overlapping tufts, tallest at the front
      const tufts = [
        [-0.14, 0.27, 0.16, 0.12, 1.4, 0.62, 1.0, 0.45], [0.0, 0.3, 0.18, 0.13, 1.5, 0.66, 1.0, 0.2], [0.14, 0.275, 0.15, 0.115, 1.4, 0.6, 1.0, -0.15],
        [-0.15, 0.28, 0.02, 0.125, 1.4, 0.58, 1.15, 0.35], [0.0, 0.315, 0.03, 0.135, 1.5, 0.6, 1.2, 0.15], [0.15, 0.285, 0.02, 0.12, 1.4, 0.58, 1.15, -0.15],
        [-0.12, 0.26, -0.13, 0.12, 1.4, 0.6, 1.1, 0.3], [0.05, 0.275, -0.14, 0.125, 1.5, 0.6, 1.1, 0.05],
      ];
      for (const [x, y, z, r, sx, sy, sz, rz] of tufts) {
        const t = add(hair, new THREE.SphereGeometry(r, 14, 12), M.hair, x, y, z);
        t.scale.set(sx, sy, sz);
        t.rotation.z = rz;
      }
      // the front lifts a little off the forehead and sweeps to one side
      for (const [x, y, z, r, rz] of [[-0.15, 0.245, 0.25, 0.075, 0.55], [-0.03, 0.275, 0.275, 0.085, 0.3], [0.1, 0.265, 0.26, 0.078, 0.0], [0.2, 0.225, 0.21, 0.062, -0.4]]) {
        const q = add(hair, new THREE.SphereGeometry(r, 12, 10), M.hair, x, y, z);
        q.scale.set(1.35, 0.8, 0.8);
        q.rotation.z = rz;
        q.rotation.x = -0.4;
      }
    } else {
      const cap = add(hair, new THREE.SphereGeometry(R * 1.07, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), M.hair);
      cap.rotation.x = -0.36;
      cap.scale.set(1, 0.97, 0.97);
      // a soft side-swept fringe that hugs the forehead
      for (const [x, y, z, s2, rz] of [[-0.15, 0.2, 0.235, 0.12, 0.5], [0.0, 0.235, 0.255, 0.125, 0.15], [0.15, 0.215, 0.23, 0.115, -0.3], [0.25, 0.15, 0.16, 0.09, -0.7]]) {
        const f = add(hair, new THREE.SphereGeometry(s2, 14, 12), M.hair, x, y, z);
        f.scale.set(1.25, 0.6, 0.7);
        f.rotation.z = rz;
      }
    }
    if (style === 'long') {
      const back = add(hair, new THREE.SphereGeometry(R, 24, 18), M.hair, 0, -0.2, -0.1);
      back.scale.set(1.04, 1.3, 0.72);
      for (const sx of [-1, 1]) {
        const lock = add(hair, new THREE.CapsuleGeometry(0.085, 0.34, 6, 12), M.hair, sx * 0.3, -0.22, 0.03);
        lock.rotation.z = sx * 0.08;
      }
    }
    if (style === 'bun') {
      add(hair, new THREE.SphereGeometry(0.15, 18, 14), M.hair, 0, 0.36, -0.14);
      add(hair, new THREE.TorusGeometry(0.09, 0.022, 8, 18), M.packTrim, 0, 0.3, -0.11).rotation.x = Math.PI / 2 - 0.4;
    }
    if (style === 'pony') {
      pony = new THREE.Group();
      pony.position.set(0, 0.12, -0.32);
      hair.add(pony);
      add(pony, new THREE.SphereGeometry(0.06, 10, 10), M.packTrim);
      add(pony, new THREE.CapsuleGeometry(0.085, 0.3, 6, 12), M.hair, 0, -0.24, -0.03).scale.set(1, 1, 0.8);
    }
  }

  // ---- arms and legs ----------------------------------------------------
  const arms = [];
  for (const sx of [1, -1]) {
    const upper = limb(body, 0.3, 0.075, M.top, sx * 0.3, 0.62, 0);
    const fore = limb(upper, 0.28, 0.066, M.skin, 0, -0.27, 0);
    add(fore, new THREE.SphereGeometry(0.085, 14, 12), M.skin, 0, -0.3, 0);
    arms.push({ upper, fore, sx });
  }
  const legs = [];
  for (const sx of [1, -1]) {
    const thigh = limb(body, 0.38, 0.1, M.leg, sx * 0.125, 0.02, 0);
    const shin = limb(thigh, 0.36, 0.086, M.leg, 0, -0.36, 0);
    const shoe = new THREE.Group();
    shoe.position.set(0, -0.36, 0.055);
    shin.add(shoe);
    add(shoe, new RoundedBoxGeometry(0.19, 0.12, 0.31, 4, 0.055), M.shoe);
    add(shoe, new RoundedBoxGeometry(0.2, 0.045, 0.32, 2, 0.02), M.sole, 0, -0.05, 0);
    legs.push({ thigh, shin, sx });
  }

  function setLook(l) {
    M.skin.color.set(l.skin);
    M.top.color.set(l.top);
    M.bottom.color.set(l.bottom);
    M.hair.color.set(l.hairColor);
    M.leg.color.set(l.skirt ? l.skin : l.bottom);
    skirt.visible = !!l.skirt;
    glasses.visible = !!l.glasses;
    beard.visible = tache.visible = !!l.beard;
    beard.material.color.set(l.hairColor);
    buildHair(l.hair);
  }
  setLook(look);

  // ---- animation --------------------------------------------------------
  const s = {
    phase: 0, walk: 0, walkTo: 0, run: 0, runTo: 0,
    wave: 0, waveTo: 0, cheer: 0, cheerTo: 0, talk: 0, talking: false,
    blink: 2, hop: 0, hopV: 0, badge: 0, badgeTo: 0, lookSide: 0,
  };
  let onStep = null;
  let lastStepIdx = 0;

  function advance(dist, speed) {
    const cycle = 1.75 + s.run * 1.0;          // metres per two steps
    s.phase += (dist / cycle) * Math.PI * 2;
    s.walkTo = THREE.MathUtils.clamp(speed / 0.9, 0, 1);
    s.runTo = THREE.MathUtils.clamp((speed - 3.6) / 2.6, 0, 1);
    const idx = Math.floor((s.phase - Math.PI / 2) / Math.PI);
    if (idx !== lastStepIdx) { lastStepIdx = idx; if (s.walk > 0.4 && onStep) onStep(idx & 1); }
  }

  function hop(v = 4.6) { if (s.hop <= 0.001) s.hopV = v; }

  function update(dt, t) {
    s.walk = damp(s.walk, s.walkTo, 9, dt);
    s.run = damp(s.run, s.runTo, 5, dt);
    s.wave = damp(s.wave, s.waveTo, 8, dt);
    s.cheer = damp(s.cheer, s.cheerTo, 9, dt);
    s.badge = damp(s.badge, s.badgeTo, 7, dt);
    s.talk = damp(s.talk, s.talking ? 1 : 0, 14, dt);

    // hop (tap, cheer)
    if (s.hopV !== 0 || s.hop > 0) {
      s.hopV -= 14 * dt;
      s.hop += s.hopV * dt;
      if (s.hop <= 0) { s.hop = 0; s.hopV = 0; }
    }

    const w = s.walk, r = s.run, p = s.phase;
    const sin = Math.sin(p), cos = Math.cos(p);
    const A = (0.52 + 0.3 * r) * w;
    const breathe = Math.sin(t * 2.1) * (1 - w);

    // legs
    legs[0].thigh.rotation.x = -A * sin;
    legs[1].thigh.rotation.x = A * sin;
    legs[0].shin.rotation.x = (0.12 + (0.95 + 0.5 * r) * Math.max(0, cos)) * w;
    legs[1].shin.rotation.x = (0.12 + (0.95 + 0.5 * r) * Math.max(0, -cos)) * w;
    const air = Math.min(1, s.hop * 2.2);
    for (const l of legs) { l.thigh.rotation.x += -0.35 * air; l.shin.rotation.x += 0.8 * air; }

    // body
    const squash = s.hop > 0 ? 1 + Math.min(0.08, s.hopV * 0.012) : 1;
    body.position.y = HIP_Y + w * (0.045 * Math.cos(2 * p) - 0.02) + breathe * 0.006 + s.hop;
    body.rotation.x = w * (0.06 + 0.12 * r);
    body.rotation.y = w * 0.13 * sin;
    body.rotation.z = w * 0.03 * sin + s.wave * 0.05 * Math.sin(t * 4.5);
    body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    torso.scale.y = 1 + breathe * 0.012;

    // head
    head.rotation.y = -body.rotation.y * 0.7 + s.lookSide;
    head.rotation.x = -w * 0.04 + Math.sin(t * 1.3) * 0.02 * (1 - w) - s.cheer * 0.18;
    head.rotation.z = s.wave * 0.1 * Math.sin(t * 4.5) + s.talk * 0.03 * Math.sin(t * 7);

    // arms
    const B = (0.5 + 0.35 * r) * w;
    for (const a of arms) {
      const sw = a.sx * sin;                                   // opposite to the same-side leg
      let ux = B * sw;
      let uz = a.sx * (0.13 + 0.05 * breathe * (1 - w));
      let fx = -(0.18 + 0.45 * w + 0.5 * r * w + 0.3 * w * Math.max(0, -sw));
      let fz = 0;
      // cheer: both arms up
      ux = lerp(ux, 0, s.cheer); uz = lerp(uz, a.sx * (2.75 + 0.12 * Math.sin(t * 12)), s.cheer);
      fx = lerp(fx, -0.2, s.cheer);
      // wave: the +x arm
      if (a.sx === 1) {
        ux = lerp(ux, 0.1, s.wave);
        uz = lerp(uz, 2.35, s.wave);
        fx = lerp(fx, 0, s.wave);
        fz = s.wave * (0.55 + 0.5 * Math.sin(t * 9.5));
      }
      a.upper.rotation.set(ux, 0, uz);
      a.fore.rotation.set(fx, 0, fz);
    }

    // face
    s.blink -= dt;
    let lid = 1;
    if (s.blink < 0.12) lid = 0.12;
    if (s.blink < 0) s.blink = 2 + Math.random() * 3.2;
    for (const e of eyes) e.scale.y = damp(e.scale.y, s.cheer > 0.5 ? 0.35 : lid, 40, dt);
    const speaking = s.talk > 0.05;
    mouth.visible = speaking;
    smile.visible = !speaking;
    if (speaking) mouth.scale.y = 0.25 + 0.55 * Math.abs(Math.sin(t * 13)) * s.talk;

    if (pony) pony.rotation.x = 0.25 + w * (0.3 + 0.25 * Math.sin(2 * p)) + r * 0.4;
    pack.rotation.x = w * 0.05 * Math.cos(2 * p);

    if (s.badge > 0.002 || s.badgeTo > 0) {
      badge.visible = true;
      const k = s.badge;
      badge.scale.setScalar(Math.max(0.001, k * (1 + 0.35 * Math.sin(Math.min(1, k) * Math.PI))));
    } else badge.visible = false;
  }

  return {
    root, state: s, update, advance, hop, setLook,
    head, pack,
    set onStep(fn) { onStep = fn; },
    headWorld(target) { return head.getWorldPosition(target); },
  };
}
