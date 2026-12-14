#!/usr/bin/env node
// Makes one audio file per spoken line, using your ElevenLabs account.
// Run from the project folder:   node tools/make-voice.mjs
// It asks for your API key (hidden as you type) and never saves it anywhere.
import { mkdir, writeFile, readFile, access } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { PERSON } from '../js/data.js';
import { allLines, spoken, voiceId } from '../js/lines.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'audio');
const API = 'https://api.elevenlabs.io/v1';
const MODEL = 'eleven_multilingual_v2';

const ask = (q) => new Promise((res) => { const rl = createInterface({ input: process.stdin, output: process.stdout }); rl.question(q, (a) => { rl.close(); res(a.trim()); }); });
function askHidden(q) {
  return new Promise((res) => {
    process.stdout.write(q);
    const stdin = process.stdin;
    if (!stdin.isTTY) { let d = ''; stdin.on('data', (c) => { d += c; }); stdin.on('end', () => res(d.trim())); return; }
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8');
    let v = '';
    const on = (c) => {
      for (const ch of c) {
        if (ch === '\r' || ch === '\n') { stdin.setRawMode(false); stdin.pause(); stdin.off('data', on); process.stdout.write('\n'); return res(v.trim()); }
        if (ch === '\u0003') process.exit(1);
        if (ch === '\u007f') v = v.slice(0, -1); else v += ch;
      }
    };
    stdin.on('data', on);
  });
}
const exists = (p) => access(p).then(() => true, () => false);

const lines = allLines(PERSON);
const chars = lines.reduce((a, l) => a + spoken(l).length, 0);
console.log(`\n${lines.length} lines to voice, about ${chars} characters (the free plan gives 10,000 a month).\n`);

const key = process.env.ELEVENLABS_API_KEY || await askHidden('Paste your ElevenLabs API key (it stays hidden): ');
if (!key) { console.error('No key given. Stopping.'); process.exit(1); }
if (!/^sk_[A-Za-z0-9]{20,}$/.test(key)) {
  console.error(`\nThat does not look like an ElevenLabs key. Keys start with "sk_" and have no spaces.\nWhat you pasted is ${key.length} characters and starts with "${key.slice(0, 3).replace(/[^\w]/g, '?')}".\nYour clipboard probably holds something else (like the command). Copy the key again, then run this again.\n`);
  process.exit(1);
}
const headers = { 'xi-api-key': key };

// pick a voice
let voiceIdChosen = process.env.ELEVENLABS_VOICE_ID || '';
if (!voiceIdChosen) {
  const r = await fetch(`${API}/voices`, { headers });
  if (!r.ok) { console.error(`Could not list voices (${r.status}). ${(await r.text()).slice(0, 300)}`); process.exit(1); }
  const voices = (await r.json()).voices || [];
  voices.forEach((v, i) => console.log(`${String(i + 1).padStart(2)}. ${v.name}  (${[v.labels?.gender, v.labels?.accent, v.labels?.age].filter(Boolean).join(', ') || v.category})`));
  const pick = await ask('\nType the number of the voice you want, or paste a voice ID: ');
  voiceIdChosen = /^\d+$/.test(pick) ? voices[Number(pick) - 1]?.voice_id : pick;
  if (!voiceIdChosen) { console.error('No voice chosen. Stopping.'); process.exit(1); }
}

await mkdir(outDir, { recursive: true });
const manifestPath = path.join(outDir, 'manifest.json');
let manifest = {};
try { manifest = JSON.parse(await readFile(manifestPath, 'utf8')); } catch { /* first run */ }
if (manifest.voice !== voiceIdChosen) manifest = { voice: voiceIdChosen, lines: {} };   // new voice: start again
manifest.lines ||= {};

let made = 0, failed = 0;
for (const [i, line] of lines.entries()) {
  const id = voiceId(line), file = path.join(outDir, `${id}.mp3`);
  if (manifest.lines[id] && await exists(file)) { console.log(`✓ already made  ${spoken(line)}`); continue; }
  process.stdout.write(`… ${String(i + 1).padStart(2)}/${lines.length}  ${spoken(line)} `);
  const r = await fetch(`${API}/text-to-speech/${voiceIdChosen}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ text: spoken(line), model_id: MODEL, voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.35 } }),
  });
  if (!r.ok) { failed++; console.log(`\n  ✗ failed (${r.status}): ${(await r.text()).slice(0, 240)}`); if (r.status === 401 || r.status === 402) break; continue; }
  await writeFile(file, Buffer.from(await r.arrayBuffer()));
  manifest.lines[id] = spoken(line);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
  made++;
  console.log('done');
}
console.log(`\nMade ${made} new file${made === 1 ? '' : 's'}${failed ? `, ${failed} failed` : ''}. They are in the audio folder. Reload the site to hear them.\n`);
