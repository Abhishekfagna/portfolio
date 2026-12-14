// Every line the character says out loud, in one place.
// The site uses these to talk, and tools/make-voice.mjs uses them to make the voice files.
const legsOf = (person) => person.stops.filter((s) => s.type !== 'home');

export const greetLine = (person) => `Hi, I'm ${person.name}! 👋`;

// lines said while walking outside: { at: how far along the road (0 to 1), text }
export const walkBeats = (stop) => (stop.walk || []).map((b) => ({ at: b.at, text: b.text }));

// lines said inside an office: { x: where in the building, text }
export function insideBeats(job) {
  const out = [{ x: 0.2, text: job.hello || 'Come in! Let me show you what I did here.' }];
  job.rooms.forEach((r, k) => {
    const x0 = 8 + k * 10, at = r.say.length > 2 ? [1.2, 4.2, 7.0] : [1.2, 5.2];
    r.say.forEach((text, j) => out.push({ x: x0 + at[j], text }));
  });
  out.push({ x: 38.6, text: job.exit || `${job.span}. Then it was time for the next stop.` });
  return out;
}

export const arriveLine = (stop, inside) => (inside ? stop.done : stop.arrive) || 'Made it! 🎉';

// what actually gets spoken: no emoji, and "…" becomes a small pause
export const spoken = (text) => text.replace(/\p{Extended_Pictographic}|️/gu, '').replace(/…/g, ', ').replace(/\s+/g, ' ').trim();

// a short, stable file name for a line, so the site and the script agree
export function voiceId(text) {
  let h = 5381;
  for (const c of spoken(text)) h = ((h * 33) ^ c.codePointAt(0)) >>> 0;
  return h.toString(36);
}

export function allLines(person) {
  const set = new Set([greetLine(person)]);
  for (const stop of legsOf(person)) {
    walkBeats(stop).forEach((b) => set.add(b.text));
    set.add(arriveLine(stop, false));
    if (stop.rooms) { insideBeats(stop).forEach((b) => set.add(b.text)); set.add(arriveLine(stop, true)); }
  }
  return [...set];
}
