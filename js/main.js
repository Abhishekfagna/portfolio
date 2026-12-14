import * as THREE from 'three';
import { PERSON } from './data.js';
import { createCharacter } from './character.js';
import { createWorld } from './world.js';
import { createInterior } from './interior.js';
import { createEnding } from './ending.js';
import { sound } from './sound.js';
import { greetLine, walkBeats, insideBeats, arriveLine } from './lines.js';

const $ = (s) => document.querySelector(s);
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
const params = new URLSearchParams(location.search);
const isTouch = matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('touch', isTouch);

const person = PERSON;
const legs = person.stops.filter((s) => s.type !== 'home');     // every stretch of road: each job, then the ending
const jobs = legs.filter((s) => s.type === 'job');
let job = legs[0];                                             // the stop we are walking to, or inside
const isEnd = () => job.type === 'end';

// ---- renderer ------------------------------------------------------------
const canvas = $('#c');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { renderer = null; }
if (!renderer) document.body.classList.add('nogl');
if (renderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 400);

let world, hero, interior;
const worlds = [], interiors = [];
const getWorld = (i) => (worlds[i] ||= legs[i].type === 'end' ? createEnding(person) : createWorld(person, i));
const getInterior = (i) => (legs[i].rooms ? (interiors[i] ||= createInterior(person, i)) : null);
const rig = { follow: 14, end: 22, fov: 32 };
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  const a = w / h;
  camera.aspect = a;
  rig.fov = a >= 1.3 ? 32 : lerp(54, 32, clamp((a - 0.45) / 0.85, 0, 1));
  camera.fov = rig.fov;
  camera.updateProjectionMatrix();
  const hf = Math.atan(Math.tan((rig.fov * Math.PI) / 360) * a);
  rig.portrait = clamp((1.1 - a) / 0.6, 0, 1);
  rig.follow = lerp(Math.max(13.5, 4.4 / Math.tan(hf)), 10.5, rig.portrait);
  rig.end = Math.max(21, (world ? world.office.width * 0.72 : 7) / Math.tan(hf));
  rig.portrait = clamp((1.1 - a) / 0.6, 0, 1);
}

// ---- state -----------------------------------------------------------------
const S = {
  p: 0, tp: 0, dir: 1, yaw: 0, started: false, arrived: false, auto: false, keys: 0,
  t: 0, speed: 0, intro: 1, beats: new Set(), cheerT: -1, leg: 0, flow: 0, mode: 'outside', enterT: -1, busy: false, room: -2,
};
const inside = () => S.mode === 'inside';
const stage = () => (inside() ? interior : world);
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();

// ---- small effects ---------------------------------------------------------
const dust = [];
function makeDust() {
  const g = new THREE.SphereGeometry(0.12, 8, 6);
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#f3e3c0', transparent: true, opacity: 0 }));
    m.visible = false;
    world.scene.add(m);
    dust.push({ m, life: 0, vx: 0, vz: 0 });
  }
}
let dustI = 0;
function puff(pos, strength = 1) {
  for (let k = 0; k < 2; k++) {
    const d = dust[dustI++ % dust.length];
    d.life = 1;
    d.m.visible = true;
    d.m.position.set(pos.x + (Math.random() - 0.5) * 0.2, 0.08, pos.z + (Math.random() - 0.5) * 0.2);
    d.vx = (Math.random() - 0.5) * 0.7; d.vz = (Math.random() - 0.5) * 0.7; d.s = (0.5 + Math.random() * 0.5) * strength;
  }
}
let confetti = null;
function makeConfetti() {
  const n = 150;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.13, 0.2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const col = new THREE.Color(), pal = ['#ff7a59', '#ffd166', '#5b7cfa', '#27b08b', '#e2578f', '#ffffff'];
  for (let i = 0; i < n; i++) mesh.setColorAt(i, col.set(pal[i % pal.length]));
  world.scene.add(mesh);
  confetti = { mesh, n, parts: Array.from({ length: n }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w: new THREE.Vector3(), life: 0 })) };
}
function burst(at) {
  confetti.mesh.visible = true;
  for (const c of confetti.parts) {
    c.p.set(at.x + (Math.random() - 0.5) * 1.2, at.y + 1.6 + Math.random() * 0.6, at.z + (Math.random() - 0.5) * 0.6);
    const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 3.2;
    c.v.set(Math.cos(a) * s, 4.5 + Math.random() * 5, Math.sin(a) * s * 0.6 + 0.8);
    c.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    c.w.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
    c.life = 3.2 + Math.random() * 1.2;
  }
}
const dummy = new THREE.Object3D();
function stepEffects(dt) {
  for (const d of dust) {
    if (d.life <= 0) continue;
    d.life -= dt * 1.9;
    d.m.position.x += d.vx * dt; d.m.position.z += d.vz * dt; d.m.position.y += dt * 0.35;
    d.m.scale.setScalar(d.s * (1.6 - d.life));
    d.m.material.opacity = Math.max(0, d.life) * 0.55;
    if (d.life <= 0) d.m.visible = false;
  }
  if (confetti?.mesh.visible) {
    let alive = false;
    confetti.parts.forEach((c, i) => {
      if (c.life > 0) {
        alive = true;
        c.life -= dt;
        c.v.y -= 9 * dt; c.v.multiplyScalar(1 - 1.4 * dt);
        if (c.v.y < -1.6) c.v.y = -1.6;
        c.p.addScaledVector(c.v, dt);
        c.r.addScaledVector(c.w, dt);
        if (c.p.y < 0.03) { c.p.y = 0.03; c.v.set(0, 0, 0); c.w.set(0, 0, 0); c.r.x = Math.PI / 2; }
        dummy.position.copy(c.p); dummy.rotation.set(c.r.x, c.r.y, c.r.z); dummy.scale.setScalar(Math.min(1, c.life * 2));
      } else dummy.scale.setScalar(0);
      dummy.updateMatrix();
      confetti.mesh.setMatrixAt(i, dummy.matrix);
    });
    confetti.mesh.instanceMatrix.needsUpdate = true;
    if (!alive) confetti.mesh.visible = false;
  }
}

// ---- speech ----------------------------------------------------------------
const bubble = $('#bubble'), bubbleText = $('#bubbleText');
let sayTimer = 0, typeTimer = 0;
let line = null;                 // the story line being said right now
const lines = [];                // story lines waiting their turn
function show(text) {
  clearTimeout(sayTimer); clearInterval(typeTimer);
  const chars = Array.from(text);
  let i = 0;
  bubbleText.textContent = '';
  bubble.classList.add('on');
  sound.pop();
  hero.state.talking = true;
  typeTimer = setInterval(() => {
    bubbleText.textContent = chars.slice(0, ++i).join('');
    if (i >= chars.length) { clearInterval(typeTimer); if (!line) hero.state.talking = false; }
  }, 28);
  return chars.length;
}
// a quick line that replaces whatever is being said
function say(text, hold = 2600, voice = false) {
  lines.length = 0; line = null;
  sound.hush();
  if (!text) { clearTimeout(sayTimer); clearInterval(typeTimer); bubble.classList.remove('on'); hero.state.talking = false; return; }
  const n = show(text);
  if (voice) sound.speak(text);
  if (hold > 0) sayTimer = setTimeout(() => bubble.classList.remove('on'), n * 28 + hold);
}
// a story line: it waits for the one before it, and stays up long enough to read (or to be spoken)
function tell(text) {
  lines.push(text);
  if (lines.length > 2) lines.shift();
  if (!line) nextLine();
}
function nextLine() {
  const text = lines.shift();
  if (!text) { line = null; return; }
  const mine = (line = { text });
  const n = show(text);
  let ended = false;
  const done = () => {
    if (ended || line !== mine) return;
    ended = true;
    hero.state.talking = false;
    setTimeout(() => {
      if (line !== mine) return;
      if (lines.length) nextLine(); else { line = null; bubble.classList.remove('on'); }
    }, 650);
  };
  const spoken = sound.speak(text, done);
  setTimeout(done, spoken ? n * 120 + 4500 : n * 28 + Math.max(1900, n * 52));
}
const talking = () => !!line;
function placeBubble() {
  if (!bubble.classList.contains('on')) return;
  hero.headWorld(v1);
  v1.y += 0.62;
  v1.project(camera);
  const w = bubble.offsetWidth, h = bubble.offsetHeight;
  const x = (v1.x * 0.5 + 0.5) * innerWidth, y = (-v1.y * 0.5 + 0.5) * innerHeight;
  const bx = clamp(x - w / 2, 10, innerWidth - w - 10);
  const by = Math.max(64, y - h - 14);
  bubble.style.transform = `translate3d(${bx.toFixed(1)}px, ${by.toFixed(1)}px, 0)`;
  bubble.style.setProperty('--tail', `${clamp(x - (bx + w / 2), -w / 2 + 22, w / 2 - 22).toFixed(1)}px`);
}

let year, BEATS, IN_BEATS;
function setLeg(i) {
  S.leg = i;
  job = legs[i];
  world = getWorld(i);
  interior = getInterior(i);
  year = job.from ? (job.from.match(/\d{4}/) || [''])[0] : String(new Date().getFullYear());
  BEATS = walkBeats(job);
  IN_BEATS = job.rooms ? insideBeats(job) : [];
}
const POKES = ['Hey! 😄', 'That tickles!', 'Okay okay, let’s go!', 'Boing!'];

// ---- UI --------------------------------------------------------------------
const track = $('#track');
function buildTrack() {
  track.innerHTML = '';
  person.stops.forEach((s, i) => {
    if (i) { const l = document.createElement('li'); l.className = 'line'; l.innerHTML = '<i></i>'; l.setAttribute('aria-hidden', 'true'); track.append(l); }
    const li = document.createElement('li');
    li.innerHTML = `<button type="button" class="stop"><span class="dot"></span><span class="name"></span></button>`;
    li.querySelector('.name').textContent = s.short;
    li.querySelector('button').setAttribute('aria-label', `Jump to ${s.short}`);
    li.querySelector('button').onclick = () => jumpTo(i);
    track.append(li);
  });
}
function paintTrack() {
  const items = track.querySelectorAll('li:not(.line)'), lines = track.querySelectorAll('.line i');
  const there = inside() || S.arrived, L = S.leg;
  items.forEach((el, i) => {
    el.className = i < L ? 'done' : i === L ? (there || S.p >= 0.5 ? 'done' : 'on') : i === L + 1 && (there || S.p >= 0.5) ? 'on' : '';
  });
  lines.forEach((el, i) => el.style.setProperty('--f', i < L ? '1' : i === L ? (inside() ? '1' : S.p.toFixed(3)) : '0'));
}
const chapter = $('#chapter');
let chapterTimer = 0;
function showChapter(no = isEnd() ? 'Today' : `Chapter ${S.leg + 1} · ${year}`, title = job.chapter || 'The next step') {
  $('#chapterNo').textContent = no;
  $('#chapterTitle').textContent = title;
  chapter.classList.add('on');
  clearTimeout(chapterTimer);
  chapterTimer = setTimeout(() => chapter.classList.remove('on'), 3200);
}
function fillCard(done = false) {
  const n = S.leg + 1, next = legs[n], left = jobs.length - n;
  const last = isEnd();
  $('#cardEyebrow').textContent = last ? `${person.fullName} · ${person.title}` : done ? `Stop ${n} complete · ${job.from} to ${job.to}` : `Stop ${n} · ${job.from} to ${job.to}`;
  $('#cardTitle').textContent = last ? person.line : done ? `${job.span} at ${job.short}` : job.role;
  $('#cardSub').textContent = last ? `${jobs.length} companies, ${jobs.reduce((a, j) => a + j.rooms.length, 0)} things built, and still walking. Next: ${person.next}.` : done ? 'What I picked up here:' : `${job.company} · ${job.place}`;
  $('#cardStats').innerHTML = '';
  const chips = last ? ['Open to offers', 'Frontend', 'Backend', 'AI'] : done ? (job.gained || job.rooms.map((r) => r.title)) : [n === 1 ? 'First job' : `Job ${n}`, job.span, left > 0 ? `${left} more stop${left > 1 ? 's' : ''} ahead` : 'Where I am today'];
  for (const t of chips) { const s = document.createElement('span'); s.textContent = t; $('#cardStats').append(s); }
  const links = $('#cardLinks');
  links.innerHTML = '';
  links.hidden = !last;
  $('#cardCredit').hidden = !(last && sound.hasVoice);
  if (last) for (const l of person.links) {
    const a = document.createElement('a');
    a.textContent = l.label; a.href = l.href;
    if (l.download) a.download = '';
    else if (!l.href.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener'; }
    links.append(a);
  }
  const b = $('#insideBtn');
  b.hidden = last;
  b.disabled = false;
  b.textContent = !done ? 'Step inside' : next.type === 'end' ? `What's next  ➜` : `Next stop: ${next.short}  ➜`;
}
const roomEl = $('#room');
function paintRoom(x) {
  const i = inside() && !S.arrived ? interior.roomAt(x) : -1;
  if (i === S.room) return;
  S.room = i;
  if (i < 0) { roomEl.classList.remove('on'); return; }
  const r = job.rooms[i];
  $('#roomNo').textContent = `Room ${i + 1} of ${job.rooms.length}`;
  $('#roomTitle').textContent = r.title;
  $('#roomText').textContent = r.text;
  $('#roomChips').innerHTML = '';
  for (const c of r.chips) { const s = document.createElement('span'); s.textContent = c; $('#roomChips').append(s); }
  if (r.link) { const a = document.createElement('a'); a.textContent = `${r.link.label}  ↗`; a.href = r.link.href; a.target = '_blank'; a.rel = 'noopener'; $('#roomChips').append(a); }
  roomEl.classList.remove('on');
  void roomEl.offsetWidth;
  roomEl.classList.add('on');
  sound.card();
}

const soundBtn = $('#soundBtn');
function paintSound() {
  soundBtn.setAttribute('aria-pressed', String(sound.on));
  soundBtn.setAttribute('aria-label', sound.on ? 'Sound on. Turn sound off' : 'Sound off. Turn sound on');
  soundBtn.classList.toggle('off', !sound.on);
}
soundBtn.onclick = () => { sound.toggle(); paintSound(); sound.pop(); };
paintSound();

// ---- the one-page summary, for people in a hurry ----------------------------
const sheet = $('#sheet');
function buildSummary() {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const body = $('#sheetBody');
  body.innerHTML = '';
  // who
  const head = el('header', 'sh-head');
  head.append(el('span', 'sh-badge', person.fullName.split(' ').map((w) => w[0]).join('')));
  const who = el('div');
  who.append(el('h1', '', person.fullName), el('p', 'sh-role', `${person.title} · ${person.home}, India`));
  head.append(who);
  body.append(head, el('p', 'sh-about', person.about));
  const links = el('nav', 'sh-links');
  for (const l of person.links) {
    const a = el('a', l.download ? 'main' : '', l.download ? 'Download résumé' : l.label); a.href = l.href;
    if (l.download) a.download = ''; else if (!l.href.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener'; }
    links[l.download ? 'prepend' : 'append'](a);
  }
  body.append(links);
  // numbers
  const stats = el('div', 'sh-stats');
  for (const [n, t] of person.stats || []) { const s = el('div'); s.append(el('b', '', n), el('span', '', t)); stats.append(s); }
  body.append(stats);
  // skills
  body.append(el('h2', '', 'What I build with'));
  const grid = el('div', 'sh-skills');
  for (const g of person.skills) {
    const c = el('div', 'sh-skill');
    c.style.setProperty('--c', g.color);
    c.append(el('b', '', g.group));
    const w = el('div');
    for (const it of g.items) w.append(el('span', '', it));
    c.append(w);
    grid.append(c);
  }
  body.append(grid);
  // the road, newest first
  body.append(el('h2', '', 'Where I have worked'));
  const line = el('div', 'sh-line');
  for (const j of [...jobs].reverse()) {
    const sec = el('section', 'sh-job');
    sec.style.setProperty('--c', j.accent);
    const top = el('div', 'sh-job-top');
    const t = el('div');
    t.append(el('h3', '', j.company), el('p', 'sh-job-role', j.role));
    top.append(t, el('span', 'sh-when', `${j.from} – ${j.to}`));
    sec.append(top);
    for (const r of j.rooms) {
      const it = el('div', 'sh-item');
      it.append(el('b', '', r.title), el('p', '', r.text));
      const chips = el('div', 'sh-chips');
      for (const c of r.chips) chips.append(el('span', '', c));
      if (r.link) { const a = el('a', '', `${r.link.label}  ↗`); a.href = r.link.href; a.target = '_blank'; a.rel = 'noopener'; chips.append(a); }
      it.append(chips);
      sec.append(it);
    }
    line.append(sec);
  }
  body.append(line);
}
function openSummary(on = true) {
  if (on) { buildSummary(); if (S.auto) setAuto(false); }
  sheet.classList.toggle('on', on);
  if (on) sheet.scrollTop = 0;
}
$('#summaryBtn').onclick = () => openSummary(true);
$('#sheetClose').onclick = () => openSummary(false);
$('#sheetWalk').onclick = () => openSummary(false);

// ---- input -----------------------------------------------------------------
function begin() {
  S.started = true;
  document.body.classList.add('started');
  say('');
  hero.state.waveTo = 0;
  showChapter();
}
function setAuto(on) {
  S.auto = on;
  if (!on && S.arrived && !S.busy) $('#card').classList.add('on');
  $('#playBtn').setAttribute('aria-pressed', String(on));
  $('#playText').textContent = on ? 'Pause' : S.started ? 'Resume' : 'Walk for me';
  $('#playIcon').setAttribute('d', on ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M7 4.500v15l13-7.500z');
  if (on && !S.started) begin();
}
$('#playBtn').onclick = () => setAuto(!S.auto);
$('#startBtn').onclick = () => { if (!S.started) setAuto(true); };
// the story is watched, not scrolled: the wheel does nothing here (the summary page still scrolls)
addEventListener('wheel', (e) => {
  if (e.target.closest?.('.sheet')) return;
  e.preventDefault();
}, { passive: false });
let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY, moved: 0 };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY;
  drag.moved += Math.abs(dx) + Math.abs(dy);
});
const endDrag = (e) => {
  if (drag && drag.moved < 8) tap(e.clientX, e.clientY);
  drag = null;
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', () => { drag = null; });
function tap(x, y) {
  hero.root.getWorldPosition(v1); v1.y += 1.1; v1.project(camera);
  const sx = (v1.x * 0.5 + 0.5) * innerWidth, sy = (-v1.y * 0.5 + 0.5) * innerHeight;
  hero.root.getWorldPosition(v2); v2.y += 2.2; v2.project(camera);
  const reach = Math.max(34, Math.abs((-v2.y * 0.5 + 0.5) * innerHeight - sy) * 1.3);
  if (Math.hypot(x - sx, y - sy) < reach) {
    hero.hop(4.6);
    sound.hop();
    puff(hero.root.position, 1.2);
    if (!S.arrived && !talking()) say(POKES[Math.floor(Math.random() * POKES.length)], 900);
  }
}
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') openSummary(false);
  else if (e.code === 'Space' && !sheet.classList.contains('on') && !S.arrived && e.target.tagName !== 'BUTTON') { setAuto(!S.auto); e.preventDefault(); }
});

// ---- arrival ---------------------------------------------------------------
function arrive() {
  S.arrived = true;
  const end = isEnd(), auto = S.auto && !end;
  if (end) setAuto(false);
  document.body.classList.add('arrived');
  S.cheerT = S.t;
  hero.state.cheerTo = 1;
  hero.state.badgeTo = end ? 0 : 1;
  hero.hop(5.4);
  sound.arrive();
  burst(hero.root.position);
  fillCard(inside());
  say(arriveLine(job, inside()), 3200, true);
  setTimeout(() => { hero.state.cheerTo = 0; hero.state.waveTo = end ? 1 : 0; }, 1500);
  if (end) setTimeout(() => { hero.state.waveTo = 0; }, 4200);
  // on auto-walk the journey carries on by itself: into the office, then on to the next stop
  const tok = ++S.flow, wasInside = inside();
  if (!auto || wasInside) setTimeout(() => { if (S.flow === tok) $('#card').classList.add('on'); }, 1300);
  if (auto) setTimeout(() => { if (S.flow === tok && S.auto) (wasInside ? nextStop() : enterOffice()); }, wasInside ? 7000 : 3600);
}
const wipe = $('#wipe');
function switchTo(mode, p = 0, walking = false) {
  S.mode = mode;
  S.flow++;
  stage().scene.add(hero.root, confetti.mesh, ...dust.map((d) => d.m));
  const going = walking || mode === 'inside' || p > 0;
  Object.assign(S, { p, tp: p, dir: 1, arrived: false, started: going, intro: going ? 0 : 1, cheerT: -1, enterT: -1, room: -2 });
  S.beats.clear();
  document.body.classList.remove('arrived');
  document.body.classList.toggle('inside', mode === 'inside');
  document.body.classList.toggle('started', going);
  sound.scene(S.leg, mode === 'inside');
  $('#card').classList.remove('on');
  hero.state.cheerTo = 0; hero.state.waveTo = 0;
  hero.state.badgeTo = mode === 'inside' ? 1 : 0;
  say('');
  place(true);
}
function enterOffice() {
  if (inside() || S.busy || !job.rooms) return;
  S.busy = true;
  $('#card').classList.remove('on');
  say('');
  S.enterT = S.t;
  sound.door();
  setTimeout(() => { wipe.classList.add('on'); sound.whoosh(); }, 250);
  setTimeout(() => {
    switchTo('inside');
    wipe.classList.remove('on');
    S.busy = false;
    showChapter(`Inside ${job.short}`, 'What I did here');
    const nx = S.leg + 1;
    if (legs[nx]) setTimeout(() => { getWorld(nx); getInterior(nx); }, 2500);   // get the next stop ready early
  }, 1100);
}
function nextStop() {
  if (S.busy || !legs[S.leg + 1]) return;
  S.busy = true;
  wipe.classList.add('on');
  sound.whoosh();
  setTimeout(() => {
    setLeg(S.leg + 1);
    switchTo('outside', 0, true);
    fillCard();
    resize();
    wipe.classList.remove('on');
    S.busy = false;
    showChapter();
  }, 750);
}
// jump straight to a stop from the bar at the top
function jumpTo(i) {
  if (S.busy) return;
  S.busy = true;
  setAuto(false);
  wipe.classList.add('on');
  sound.whoosh();
  setTimeout(() => {
    setLeg(Math.max(0, i - 1));
    const p = i === 0 ? 0 : isEnd() ? 0 : 0.84;
    switchTo('outside', p, i > 0);
    BEATS.forEach((b) => b.at < p && S.beats.add(b.at));
    fillCard();
    resize();
    wipe.classList.remove('on');
    S.busy = false;
    if (i === 0) greet(); else showChapter();
  }, 750);
}
$('#insideBtn').onclick = () => (inside() ? nextStop() : enterOffice());
$('#replayBtn').onclick = () => {
  if (S.busy) return;
  S.busy = true;
  setAuto(false);
  wipe.classList.add('on');
  sound.whoosh();
  setTimeout(() => { setLeg(0); switchTo('outside'); fillCard(); wipe.classList.remove('on'); S.busy = false; greet(); }, 750);
};
function greet() {
  setTimeout(() => {
    if (S.started) return;
    hero.state.waveTo = 1;
    say(greetLine(person), 1500, true);
    setTimeout(() => { if (!S.started) hero.state.waveTo = 0; }, 3600);
  }, 500);
}

// ---- the loop --------------------------------------------------------------
function place(snap = false) {
  const st = stage();
  const pos = st.curve.getPointAt(S.p, v1);
  const entering = S.enterT >= 0 && !inside();
  if (entering) pos.z -= Math.min((S.t - S.enterT) * 2.6, 2.5);
  hero.root.position.set(pos.x, 0, pos.z);

  // which way to face
  let yawTo;
  const facingCamera = !S.started || S.arrived;
  if (facingCamera) {
    yawTo = Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z);
    if (S.arrived) yawTo = entering ? Math.PI : 0;
  } else {
    const tan = st.curve.getTangentAt(clamp(S.p, 0.0001, 0.9999), v2);
    yawTo = Math.atan2(tan.x * S.dir, tan.z * S.dir);
  }
  let d = yawTo - S.yaw;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  S.yaw += snap ? d : d * (1 - Math.exp(-S.dt * 9));
  hero.root.rotation.y = S.yaw;

  // camera: intro close-up -> follow -> pull back to frame the office
  const P = rig.portrait || 0;
  const f = rig.follow;
  v2.set(pos.x + 1.4 * (1 - P), 1.5 + f * 0.2, pos.z + f);                 // follow
  v3.set(pos.x + 1.9 * (1 - P), 1.55 + P * 1.1, pos.z);
  const iK = smooth(S.intro);
  const id = f * 0.62;
  v2.lerp(v4.set(pos.x + 0.2, 1.9 + id * 0.1, pos.z + id), iK);
  v3.lerp(v4.set(pos.x - 0.5 * (1 - P), 1.45 + P * 0.5, pos.z), iK);
  const e = smooth((S.p - 0.76) / 0.24);
  const o = world.office;
  v2.lerp(v4.set(o.x + 0.6 * (1 - P), 3.2 + rig.end * 0.16, o.frontZ + rig.end), e);
  v3.lerp(v4.set(o.x, lerp(o.height * 0.52, o.height * 0.4, P), o.frontZ), e);
  if (inside()) {
    const lead = 1.1 * (1 - P);
    v2.set(pos.x + lead, 3.3 + P * 0.3, f * 0.9 + 2.2);
    v3.set(pos.x + lead, 2.25 - P * 1.0 - (S.arrived ? 0.5 + P * 0.5 : 0), -1.4);
  } else if (entering) {
    const k = smooth((S.t - S.enterT) / 1.0);
    v2.lerp(v4.set(o.x, 2.4, o.frontZ + rig.end * 0.45), k);
    v3.lerp(v4.set(o.x, 1.8, o.frontZ), k);
  }
  if (snap) { camPos.copy(v2); camLook.copy(v3); }
  else { const k = 1 - Math.exp(-S.dt * 5.5); camPos.lerp(v2, k); camLook.lerp(v3, k); }
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  if (!inside()) {
    const sun = world.sun;
    sun.target.position.set(camLook.x, 0, Math.min(camLook.z, -2));
    sun.position.set(sun.target.position.x - 13, 20, sun.target.position.z + 14);
  }
}

let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  S.dt = dt; S.t += dt;

  // intent -> movement
  const st = stage();
  const len = st.length;
  // on auto-walk he never walks past the next thing to say while still talking
  let hold = false;
  if (S.auto && !S.arrived && talking()) {
    if (S.p > 0.972) hold = true;
    else if (inside()) { const hx = hero.root.position.x; hold = IN_BEATS.some((b) => !S.beats.has(b) && b.x - hx < 0.8); }
    else hold = BEATS.some((b) => !S.beats.has(b.at) && (b.at - S.p) * len < 0.8);
  }
  if (S.auto && !S.arrived) S.tp = hold ? S.p : clamp(S.p + 0.03, 0, 1);
  S.tp = clamp(S.tp, S.p - 0.07, S.p + 0.07);
  // on auto-walk he slows right down while a line is being said, so nothing is missed
  const maxV = (S.auto ? (talking() ? (inside() ? 1.0 : 1.5) : 2.7) : 5.6) / len;
  const want = (S.tp - S.p) * 5.5;
  const vel = clamp(want, -maxV, maxV);
  const before = S.p;
  S.p = clamp(S.p + vel * dt, 0, 1);
  const moved = (S.p - before) * len;
  S.speed = Math.abs(moved) / dt;
  if (Math.abs(moved) > 0.0006) S.dir = Math.sign(moved);
  if (S.enterT >= 0 && !inside() && S.t - S.enterT < 0.96) hero.advance(2.6 * dt, 2.6);
  else if (S.arrived) hero.advance(0, 0);
  else hero.advance(Math.abs(moved), S.speed);

  S.intro = clamp(S.intro + (S.started ? -dt * 1.7 : dt * 1.5), 0, 1);
  if (S.started && !S.arrived) {
    const hx = hero.root.position.x;
    if (inside()) { for (const b of IN_BEATS) if (hx >= b.x && !S.beats.has(b) && S.dir > 0) { S.beats.add(b); if (hx - b.x < 2.5) tell(b.text); } }
    else for (const b of BEATS) if (S.p >= b.at && !S.beats.has(b.at) && S.dir > 0) { S.beats.add(b.at); if (S.p - b.at < 0.08) tell(b.text); }
    if (S.p >= 0.994) arrive();
  }

  place();
  hero.update(dt, S.t);
  const near = smooth((S.p - 0.86) / 0.1);
  if (inside()) interior.update(S.t, dt, hero.root.position.x, S.arrived ? clamp((S.t - S.cheerT - 2.2) / 2.5, 0, 1) : 0);
  else world.update(S.t, dt, { p: S.p, doorOpen: near, lights: S.arrived ? clamp((S.t - S.cheerT - 0.3) / 1.6, 0, 1) : 0 });
  stepEffects(dt);
  paintTrack();
  paintRoom(hero.root.position.x);
  renderer.render(st.scene, camera);
  placeBubble();
}

// ---- boot ------------------------------------------------------------------
async function boot() {
  if (!renderer) { $('#splash').classList.add('out'); document.body.classList.add('ready'); openSummary(true); return; }
  try { await Promise.race([Promise.all([document.fonts.load('600 60px Fredoka'), document.fonts.load('700 60px Fredoka')]), new Promise((r) => setTimeout(r, 1500))]); } catch { /* fall back to system font */ }
  setLeg(clamp(parseInt(params.get('leg') || '0', 10) || 0, 0, legs.length - 1));
  hero = createCharacter(person.look);
  world.scene.add(hero.root);
  hero.onStep = () => { if (S.speed > 1.2) { puff(hero.root.position, 0.6 + hero.state.run * 0.6); sound.step(hero.state.run); } };
  makeDust(); makeConfetti();
  buildTrack(); fillCard();
  resize();
  addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 200));

  const jump = parseFloat(params.get('p'));
  if (!Number.isNaN(jump)) { S.p = S.tp = clamp(jump, 0, 1); S.started = jump > 0; S.intro = jump > 0 ? 0 : 1; if (S.started) { document.body.classList.add('started'); BEATS.forEach((b) => b.at < jump && S.beats.add(b.at)); } }
  S.dt = 0.016;
  S.yaw = 0;
  place(true);
  if (params.get('in') && job.rooms) switchTo('inside', Number.isNaN(jump) ? 0 : clamp(jump, 0, 1));
  renderer.compile(world.scene, camera);
  requestAnimationFrame((t) => { last = t; frame(t); });
  let shown = false;
  const reveal = () => {
    if (shown) return;
    shown = true;
    $('#splash').classList.add('out');
    document.body.classList.add('ready');
    if (!S.started) greet();
  };
  requestAnimationFrame(() => requestAnimationFrame(reveal));
  setTimeout(reveal, 600);
}
boot();
