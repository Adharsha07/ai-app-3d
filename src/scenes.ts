import { FALLBACK, SUBJECTS, URGENT_REPLY } from './help';
import { arrange, beatLine, bloom, clamp, dice, follow, heartPoint, letters, mix, outline, petal, pose, put, rgb, sentence, smooth, spoke, widthOf, type Bloom, type Pose, type Rgb, type V3 } from './kit';
import { STEPS } from './steps';
import { PLACES, type Trace } from './trace';

/** Where the camera looks, from which side, and how much must fit in view. */
export interface Cam {
  look: V3; yaw: number; pitch: number; w: number; h: number; fov: number;
  /** How far the scene reaches towards the camera. */
  deep: number;
  /** What is further away than the middle takes on the colour of the room: from here, to here, this much. */
  mist: number; haze: number; veil: number;
}
/** A pose of the beads and the part of the scene (0 to 1) in which it stands still. */
export interface Frame { from: number; to: number; pose: Pose; spin?: (p: number) => number; swirl?: number; window?: number }
export interface Word { at: V3; right: V3; up: V3; size: number; tint: Rgb; alpha: number }
/** `side`: 1 starts at the point, -1 ends there, 0 is centred on it. */
export interface Label { text: string; at: V3; show: (p: number) => number; kind?: 'big' | 'small'; side?: number }
export interface Scene {
  /** Seconds. */
  hold: number;
  ground: string;
  frames: Frame[];
  cam: (p: number) => Cam;
  /** The words that fly through this scene, by their number in `Film.words`. */
  word?: (i: number, p: number) => Word | null;
  labels: Label[];
  beam?: { w: number; h: number; at: (p: number) => number };
  /** How much it swells with every heartbeat. */
  beat?: number;
}
export interface Film { words: string[]; scenes: Scene[] }

const X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0];
const INK = { you: '#ff7d62', page: '#74ecd6', rule: '#c9d3ea', cream: '#fff1ea' };
const flat = (w: number, h: number, more: Partial<Cam> = {}): Cam => ({ look: [0, 0, 0], yaw: 0, pitch: 0, w, h, fov: 32, deep: 0, mist: 0, haze: 30, veil: 0, ...more });
const read = (text: string) => Math.max(6, 2.6 + text.split(/\s+/).length / 3.2);
const RED = '#d23222';

/** Every scene of the film for one question, or only the first one. `shape` is the width of the picture divided by its height; `edge` is where the line of the heartbeat may begin. */
export function film(t: Trace | null, n: number, shape: number, edge = -11): Film {
  const wide = shape > 1.25;
  const words: string[] = [];
  const add = (text: string) => words.push(text) - 1;
  const roll = dice(11), fat = Math.sqrt(34000 / n);
  const scenes: Scene[] = [];

  // 0. a beating heart
  const heart = pose(n);
  for (let i = 0; i < n; i++) {
    if (i % 5 === 0) {
      const x = (roll() - 0.5) * 22, r = 0.022;
      put(heart, i, [x + (roll() - 0.5) * r, beatLine((((x / 2.9 + 0.02) % 1) + 1) % 1) * 0.72 - 0.06 + (roll() - 0.5) * r, -0.75], rgb('#ffb8aa'), 0.026 * smooth(edge, edge + 0.5, x));
      continue;
    }
    // a second skin just below the first closes the gaps between the beads
    const { at, out } = heartPoint(roll), below = i % 3 === 1, light = clamp(0.46 + (-0.5 * out[0] + 0.62 * out[1] + 0.6 * out[2]) * 0.56) * (below ? 0.72 : 1);
    put(heart, i, at.map((v, d) => v - out[d] * (below ? 0.035 : 0)) as V3, rgb('#f7705c').map((v, d) => mix(v, rgb('#ffffff')[d], light ** 0.7)) as Rgb, (below ? 0.06 : mix(0.026, 0.042, roll())) * fat);
  }
  scenes.push({ hold: 0, ground: RED, beat: 0.06, frames: [{ from: 0, to: 1, pose: heart }], cam: () => flat(2.9, 2.75), labels: [] });
  if (!t) return { words, scenes };
  const said = (id: string) => STEPS.find((q) => q.id === id)!.plain(t);

  // 1. it breaks into your question
  const asked = sentence(t.question, shape * 0.95, () => rgb('#ffffff')), first1 = letters(asked, n);
  const box = (q: { w: number; h: number }, more = 0) => ({ w: q.w * 1.08 + 0.4, h: q.h * 1.06 + 0.3 + more });
  const a = box(asked);
  scenes.push({
    hold: read(said('request')), ground: RED, labels: [],
    frames: [{ from: 0, to: 1, pose: first1.pose, swirl: 0.5, window: 0.5 }],
    cam: (p) => flat(a.w, a.h, { yaw: mix(-0.42, 0.24, smooth(0, 1, p)), pitch: mix(0.16, -0.06, p) }),
  });

  // 2. a beam of light reads it
  const hide = (w: string) => /\[|\]|^(?:NO|DATE)\b/.test(w);
  const before = letters(asked, n), swap = follow(asked, before, t.masked, (w) => rgb(hide(w) ? '#ffc83d' : INK.you)), alarm = sentence(URGENT_REPLY, shape * 0.95, () => rgb('#ffffff'));
  for (let i = 0; i < n * 4; i += 4) before.pose.tint.set(rgb(INK.you), i);
  const g = box(t.urgent ? { w: Math.max(asked.w, alarm.w), h: Math.max(asked.h, alarm.h) } : { w: Math.max(asked.w, swap.sheet.w), h: asked.h }, wide ? 1.5 : 2.6), low = -(g.h - (wide ? 1.5 : 2.6)) / 2 - (wide ? 0.9 : 0.8);
  const reads = (w: number) => (x: number) => clamp(((x - 0.5) * w) / g.w + 0.5);
  const after = t.urgent ? letters(alarm, n, reads(alarm.w)) : letters(swap.sheet, n, reads(swap.sheet.w), swap.keep);
  const checks = t.urgent ? ['✓ Signed in', '✓ Not too often', `Stop: “${t.urgent}”`] : ['✓ Signed in', '✓ Not too often', '✓ Not urgent', t.hidden.length ? `✓ ${t.hidden.length} hidden` : '✓ Nothing private'];
  scenes.push({
    hold: read(said('gateway')) + 1, ground: t.urgent ? '#a80f1c' : '#0c3a40', beat: t.urgent ? 0.03 : 0,
    frames: [{ from: 0, to: 0.12, pose: before.pose, swirl: 0 }, { from: 0.55, to: 1, pose: after.pose, swirl: 0.12, window: 0.14 }],
    cam: (p) => flat(g.w, g.h, { look: [0, wide ? -0.75 : -1.3, 0], yaw: mix(0.24, -0.1, p) }),
    beam: { w: g.w, h: asked.h + 0.9, at: (p) => mix(-0.52, 0.56, (p - 0.12) / 0.43) },
    labels: checks.map((text, i) => ({ text, at: wide ? [((i + 0.5) / checks.length - 0.5) * g.w * 0.96, low, 0] : [(i % 2 ? 0.25 : -0.25) * g.w, low - (i >> 1) * 1.15, 0], kind: 'big', show: (p) => smooth(0.12, 0.17, p - (i / checks.length) * 0.4) })),
  });

  if (t.urgent) return { words, scenes };

  // 3. pieces, and the number of each piece
  const inks = ['#5a1846', '#b3231a', '#0b5b60'].map(rgb), ids = t.tokens.map((x) => String(x.id));
  const cells = t.tokens.map((x, i) => ({ text: x.text.trim() || '·', w: Math.max(widthOf(x.text.trim(), 800), widthOf(ids[i], 800)), tint: inks[i % 3] }));
  const cut = arrange(cells, shape, 2.15, 0.7), c = box(cut);
  const numbers = { ...cut, pieces: cut.pieces.map((q, i) => ({ ...q, text: ids[i] })) };
  const small = t.tokens.map((x) => add(x.text.trim() || '·'));
  scenes.push({
    hold: read(said('tokens')) + 1.5, ground: '#f4b93a',
    frames: [{ from: 0, to: 0.24, pose: letters(cut, n).pose, swirl: 0.1 }, { from: 0.55, to: 1, pose: letters(numbers, n, (x, y) => x * 0.6 + (0.5 - y / cut.h) * 0.4).pose, swirl: 0.25, window: 0.4 }],
    cam: (p) => flat(c.w, c.h, { yaw: mix(0.3, -0.12, p), pitch: 0.08 }),
    word: (i, p) => { const k = i - small[0], q = cut.pieces[k]; return q && k < small.length ? { at: [q.x, q.y + 0.82, 0], right: X, up: Y, size: 0.62, tint: q.tint, alpha: smooth(0.3, 0.5, p) } : null; },
    labels: [],
  });

  // 4. the shape of a meaning
  const flower = (m: Bloom, base: string, tip: string, heart: string): Rgb => {
    if (m.heart) return rgb(heart);
    const vein = 0.9 + 0.1 * Math.cos(m.side * 16), k = clamp(m.far * 1.1 - 0.12) * (1 - 0.35 * (1 - Math.abs(m.side)) * (1 - m.far));
    return rgb(base).map((v, d) => mix(v, rgb(tip)[d], k) * vein) as Rgb;
  };
  const mine = pose(n);
  for (let i = 0; i < n; i++) { const m = bloom(t.vector, roll); put(mine, i, m.at, flower(m, '#8f1220', '#f2452f', '#ffb51f'), 0.021, m.far * 0.6 + roll() * 0.2); }
  const tips = t.vector.map((v, i) => { const r = petal(v) + (v > 0.005 ? 0.1 : 0.08) + Math.abs(Math.sin(spoke(i))) * 0.06; return [Math.cos(spoke(i)) * r * 1.12, Math.sin(spoke(i)) * r]; });
  const [l, r_, d_, u_] = [Math.min(...tips.map((q) => q[0])), Math.max(...tips.map((q) => q[0])), Math.min(...tips.map((q) => q[1])), Math.max(...tips.map((q) => q[1]))];
  scenes.push({
    hold: read(said('numbers')), ground: '#ffc2cc',
    frames: [{ from: 0, to: 1, pose: mine, swirl: 0.6, window: 0.6 }],
    cam: (p) => flat((r_ - l) * (wide ? 1.2 : 1.5) + 0.3, u_ - d_ + 0.2, { look: [(l + r_) / 2, (u_ + d_) / 2, 0], yaw: mix(-0.75, 0.3, smooth(0, 1, p)), pitch: mix(-0.5, 0.1, smooth(0, 0.8, p)), deep: 0.3 }),
    labels: SUBJECTS.map((q, i) => ({ text: t.vector[i] > 0.005 ? `${q} ${t.vector[i].toFixed(2)}` : q, at: [tips[i][0], tips[i][1], 0.2], show: (p) => smooth(0, 0.1, p) * (t.vector[i] > 0.005 ? 1 : 0.8), kind: t.vector[i] > 0.005 ? 'big' : 'small', side: Math.abs(Math.cos(spoke(i))) < 0.1 ? 0 : Math.sign(Math.cos(spoke(i))) })),
  });

  // 5. pages with a shape like it
  const chosen = t.hits.filter((h) => h.used), near = (v: number[]) => v.reduce((sum, x, i) => sum + x * t.vector[i], 0);
  const others = PLACES.map((x) => ({ ...x, near: near(x.vector) })).sort((x, y) => y.near - x.near);
  const row = 1 + chosen.length, sx = Math.sqrt(clamp(shape, 0.8, 2.6));
  const seat = (k: number): V3 => (wide ? [(k - (row - 1) / 2) * 2.5, 0.12, 0.8] : [(k % 2 - (row > 1 ? 0.5 : 0)) * 2.5, (row > 2 ? 0.5 - Math.floor(k / 2) : 0) * 2.9 + 0.3, 0.8]);
  const spots = others.map((x, i) => {
    const r = 1.85 + (1 - x.near) * 1.5, e = i * 2.4 + 0.5, at: V3 = [Math.cos(e) * r * sx, (Math.sin(e) * r) / Math.sqrt(sx), -0.8 + 1.2 * Math.sin(i * 1.7)];
    const k = chosen.findIndex((h) => h.page === x.page);
    return { ...x, at, k, tilt: Math.sin(i * 5) * 0.5, end: k >= 0 ? seat(k + 1) : ([at[0] * 1.9, at[1] * 1.9 + 1, -9] as V3) };
  });
  const sky = pose(n), found = pose(n), yours = chosen.length ? seat(0) : ([0, 0, 0] as V3), rest = spots.filter((q) => q.k < 0), best = spots.filter((q) => q.k >= 0);
  const add3 = (v: V3, w: V3, k = 1): V3 => [v[0] * k + w[0], v[1] * k + w[1], v[2] * k + w[2]];
  for (let i = 0; i < n; i++) {
    const c100 = i % 100;
    if (c100 < 22) {
      const m = bloom(t.vector, roll), ink = flower(m, '#c23a2c', INK.you, '#ffd35c');
      put(sky, i, m.at, ink, 0.034, roll() * 0.5); put(found, i, add3(m.at, yours), ink, 0.034, 0.2);
    } else if (c100 < 34 && best.length) {
      // your own outline, laid over each page that was found
      const q = best[i % best.length], v = outline(t.vector, roll);
      put(sky, i, add3(v, [0, 0, 0]), rgb(INK.you), 0.02, roll() * 0.5); put(found, i, add3(v, q.end), rgb(INK.you), 0.032, 0.75 + 0.25 * roll());
    } else {
      const q = best.length && c100 < 78 ? best[i % best.length] : rest[(i * 7) % rest.length], m = bloom(q.vector, roll), ink = flower(m, '#137a78', INK.page, '#e9fff9');
      put(sky, i, add3(m.at, q.at, 0.68), ink, 0.027, roll() * 0.7);
      put(found, i, chosen.length ? add3(m.at, q.end, q.k >= 0 ? 1 : 0.9) : add3(m.at, q.at, 0.68), q.k >= 0 ? ink : (ink.map((v) => v * 0.7) as Rgb), q.k >= 0 ? 0.034 : 0.03, 0.2 + 0.4 * roll());
    }
  }
  const under = (v: V3, text: string): Label => ({ text, at: [v[0], v[1] - (wide ? 1.3 : 1.12), v[2]], show: (p) => smooth(0.6, 0.72, p), kind: 'big' });
  const sw = chosen.length && wide ? row * 2.5 - 0.1   : wide ? 8.5 : 5.1, sh = chosen.length && !wide && row > 2 ? 5.9 : wide ? 3.3 : 3.9;
  scenes.push({
    hold: read(said('search')) + 2.5, ground: '#062c36',
    frames: [{ from: 0, to: 0.32, pose: sky, swirl: 0.4, window: 0.5 }, { from: 0.66, to: 1, pose: found, swirl: 0.15, window: 0.5 }],
    cam: (p) => { const e = smooth(0.3, 0.62, p); return flat(mix(wide ? 9 : 6, sw, e), mix(5.4, sh, e), { look: [0, mix(0, -0.12, e), 0], yaw: mix(-0.5, 0.05, smooth(0, 0.62, p)), pitch: mix(0.35, 0, e), deep: (wide ? 1.3 : 0.5) * e, mist: 2, haze: 12, veil: mix(0.35, 0.75, e) }); },
    labels: [under(yours, 'Your question'), ...(chosen.length ? chosen.map((h, k) => under(seat(k + 1), `${h.page.title}${wide ? ' ' : '\n'}${h.score.toFixed(2)}`)) : [{ text: 'No page is close enough', at: [0, 1.5, 0] as V3, show: (p: number) => smooth(0.4, 0.6, p), kind: 'big' as const }])],
  });

  // 6. one long text, wound up like a thread of DNA
  const tone = { rules: rgb(INK.rule), page: rgb(INK.page), question: rgb(INK.you) };
  const thread: { word: number; part: number; at: number; s: number; w: number; tint: Rgb }[] = [];
  let len = 0;
  const parts = t.parts.map((part, k) => {
    const start = len;
    part.tokens.forEach((x, i) => { const w = widthOf(x.text); thread.push({ word: add(x.text), part: k, at: i, s: len + w / 2, w, tint: tone[part.kind] }); len += w; });
    len += 1.6;
    return { ...part, start, end: len - 1.6 };
  });
  const PITCH = 2.05, R = clamp(Math.sqrt((shape * len * PITCH) / (2 * Math.PI * 1.35)), 5.5, 22), turns = len / (2 * Math.PI * R), tall = turns * PITCH;
  const coil = (s: number, r = R): V3 => { const e = s / R; return [Math.sin(e) * r, tall / 2 - (s / len) * tall, Math.cos(e) * r]; };
  const ribbon = pose(n);
  for (let i = 0; i < n; i++) {
    // two rails, and a rung at the start of every token
    const rung = i % 5 === 4, q = thread[Math.floor((i / n) * thread.length)], s = rung ? q.s - q.w / 2 + 0.06 : (i / n) * len, part = rung ? parts[q.part] : parts.find((x) => s < x.end + 0.8) ?? parts[parts.length - 1];
    const v = coil(s, R - 0.03 + (roll() - 0.5) * 0.08);
    v[1] += rung ? (roll() - 0.5) * 1.5 : (i % 2 ? 0.77 : -0.77) + (roll() - 0.5) * 0.08;
    put(ribbon, i, v, tone[part.kind].map((x) => x * (rung ? 0.6 : 0.85)) as Rgb, rung ? 0.05 : 0.08, s / len);
  }
  const first = Math.min(...thread.map((x) => x.word)), wind = (p: number) => mix(-0.5, -turns * Math.PI * 2 + 0.9, smooth(0.12, 0.96, p));
  scenes.push({
    hold: Math.max(read(said('prompt')), 9 + turns), ground: '#0b4c52',
    frames: [{ from: 0, to: 1, pose: ribbon, swirl: 0.3, window: 0.35, spin: wind }],
    cam: () => flat(R * 2.04, tall + 1.3, { pitch: 0.05, deep: R * 0.88, mist: -R * 0.5, haze: R * 0.7, veil: 0.86 }),
    word: (i, p) => {
      const q = thread[i - first];
      if (!q) return null;
      const e = q.s / R + wind(p), [, y] = coil(q.s);
      return { at: [Math.sin(e) * R, y, Math.cos(e) * R], right: [Math.cos(e), 0, -Math.sin(e)], up: Y, size: 1, tint: q.tint, alpha: smooth(-0.1, 0.25, Math.cos(e)) };
    },
    labels: [],
  });

  // 7. inside the thread: what the model sees
  const looks = t.turns.map((x) => x.from && thread.find((q) => q.part === x.from!.part && q.at === x.from!.at)).filter((q) => q).slice(0, 6) as typeof thread;
  // turned so that the words it looks at stand upright at the bottom
  const base = looks.length ? (looks[0].s + looks[looks.length - 1].s) / 2 : 0, angle = (s: number) => (s - base) / RT - Math.PI / 2;
  const RT = 6.2, DEEP = 6.4, bore = (s: number, r = RT): V3 => { const e = angle(s); return [Math.cos(e) * r, Math.sin(e) * r, (-s / (2 * Math.PI * RT)) * DEEP]; };
  const hot = new Set(looks.map((q) => q.word)), last = bore(len + 26, 0), stop = (looks.length ? bore(base)[2] : -20) + 9.4;
  const layers = pose(n), LAYERS = 6;
  for (let i = 0; i < n; i++) {
    const kind = i % 10;
    if (kind < 6) {
      const k = kind, e = roll() * Math.PI * 2, r = RT + 1.3 + Math.sin(e * 9 + k) * 0.22 + (roll() - 0.5) * 0.35;
      put(layers, i, [Math.cos(e) * r, Math.sin(e) * r, mix(4, last[2] + 5, k / (LAYERS - 1)) + Math.cos(e * 9 + k) * 0.5], rgb(k % 2 ? '#9d7bff' : '#d3c2ff'), 0.12, k / LAYERS);
    } else if (kind < 9 && looks.length) {
      const q = looks[i % looks.length], end = bore(q.s, RT - 0.75), u = roll(), bend = 1 - (1 - u) ** 2;
      put(layers, i, [end[0] * bend + (roll() - 0.5) * 0.09, end[1] * bend + (roll() - 0.5) * 0.09, mix(last[2], end[2], u)], rgb(INK.you), 0.075, 0.4 + 0.6 * u);
    } else { const h = Math.acos(roll() * 2 - 1), e = roll() * 6.283; put(layers, i, [last[0] + Math.sin(h) * Math.cos(e) * 1.3, last[1] + Math.sin(h) * Math.sin(e) * 1.3, last[2] + Math.cos(h) * 1.3], rgb('#ffd9cf'), 0.13, roll()); }
  }
  scenes.push({
    hold: read(said('model')) + 1.5, ground: '#2a1260',
    frames: [{ from: 0, to: 1, pose: layers, swirl: 0.6, window: 0.5 }],
    cam: (p) => flat(12.5, 12.5, { fov: 74, look: [0, 0, mix(Math.max(14, stop + 12), stop, smooth(0, 0.7, p)) - 8.3], mist: 6, haze: 60, veil: 0.8 }),
    word: (i, p) => {
      const q = thread[i - first];
      if (!q) return null;
      const e = angle(q.s), on = hot.has(q.word) ? smooth(0.45, 0.65, p) : 0;
      return { at: bore(q.s, RT - on * 0.25), right: [-Math.sin(e), Math.cos(e), 0], up: [-Math.cos(e), -Math.sin(e), 0], size: 0.95 + on * 0.1, tint: q.tint.map((v, d) => mix(v, rgb('#ffffff')[d], on)) as Rgb, alpha: hot.size && !on ? mix(1, 0.62, smooth(0.45, 0.65, p)) : 1 };
    },
    labels: [],
  });

  // 8. the answer grows like a branch, word by word
  const T = t.turns.length, pct = (v: number) => (v < 0.01 ? '<1%' : `${Math.round(v * 100)}%`);
  let x0 = 0;
  const buds = t.turns.map((turn, i) => {
    const w = widthOf(turn.token.text.trim());
    x0 += w / 2 + 0.55; const x = x0; x0 += w / 2 + 0.55;
    return { i, x, w, y: 1.1 * Math.sin(x / 6), z: 1.6 * Math.sin(x / 9), word: add(turn.token.text.trim()), odds: add(pct(turn.choices[0].p)), alts: turn.choices.slice(1).map((o) => ({ word: add(o.text.trim() || '·'), odds: add(pct(o.p)), p: o.p, w: widthOf(o.text.trim()) })) };
  });
  const LIFT = [2.0, -2.2, 3.3], growth = 0.8, when = (i: number) => ((i + 0.6) / T) * growth;
  const bush = pose(n), trunkY = (x: number) => 1.1 * Math.sin(x / 6) - 0.68, trunkZ = (x: number) => 1.6 * Math.sin(x / 9);
  for (let i = 0; i < n; i++) {
    const b = buds[Math.floor((i / n) * T)], left = b.x - b.w / 2 - 0.9, alt = b.alts[i % 3], j = i % 3, off = b.alts.length ? roll() : 0;
    const e = roll() * 6.283, late = clamp(b.i / T, 0, 1);
    if (off < 0.45 || !alt) { const x = mix(left, b.x + b.w / 2 + 0.2, roll()), r = 0.13 * Math.sqrt(roll()); put(bush, i, [x, trunkY(x) + Math.cos(e) * r, trunkZ(x) + Math.sin(e) * r], rgb('#4b1fb4'), 0.07, late); }
    else {
      const u = roll(), r = (0.02 + 0.3 * Math.sqrt(alt.p)) * (1 - u * 0.5) * Math.sqrt(roll()), sway = u * u * (3 - 2 * u), to = b.y + LIFT[j] - Math.sign(LIFT[j]) * 0.62;
      put(bush, i, [mix(left, b.x, u) + Math.cos(e) * r, mix(trunkY(left), to, sway) + Math.sin(e) * r * 0.6, mix(trunkZ(left), b.z, u) + Math.sin(e) * r], rgb('#8f6ee0'), 0.06, clamp(late + 0.02));
    }
  }
  // before it grows, every bead hides where its twig begins
  const seeds = pose(n);
  for (let i = 0; i < n; i++) { const b = buds[Math.floor((i / n) * T)], x = b.x - b.w / 2 - 0.9; put(seeds, i, [x, trunkY(x), trunkZ(x)], [bush.tint[i * 4], bush.tint[i * 4 + 1], bush.tint[i * 4 + 2]], 0, i / n); }
  const bud = new Map<number, { b: (typeof buds)[number]; j: number; odds: boolean }>();
  buds.forEach((b) => { bud.set(b.word, { b, j: -1, odds: false }); bud.set(b.odds, { b, j: -1, odds: true }); b.alts.forEach((o, j) => { bud.set(o.word, { b, j, odds: false }); bud.set(o.odds, { b, j, odds: true }); }); });
  const dark = rgb('#2a0f6b'), pale = rgb('#6b4fc0');
  scenes.push({
    hold: Math.max(read(said('word')), 5 + T * 0.42), ground: '#cfc0ff',
    frames: [{ from: -0.06, to: -0.05, pose: seeds, swirl: 0.2 }, { from: growth, to: 1, pose: bush, swirl: 0, window: 0.08 }],
    cam: (p) => {
      const f = clamp((p / growth) * T - 0.4, 0, T - 1), k = Math.floor(f), b = buds[k], d = buds[Math.min(T - 1, k + 1)], x = mix(b.x, d.x, smooth(0.15, 0.85, f - k)), out = smooth(growth + 0.03, 0.96, p), yaw = 0.8;
      return flat(mix(wide ? 17 : 10, wide ? 26 : 15, out), mix(8.4, 8.6, out), { look: [mix(x - (wide ? 2.5 : 1.2), x0 * 0.6, out), mix(1.1 * Math.sin(x / 6) + 0.4, 0, out), 0], yaw: mix(-0.1, yaw, out), pitch: mix(0.05, 0.2, out), mist: 8, haze: 60, veil: 0.7 });
    },
    word: (i, p) => {
      const q = bud.get(i);
      if (!q) return null;
      const { b, j, odds } = q, come = smooth(when(b.i) - 0.35 / T, when(b.i), p), gone = 1 - smooth(when(b.i + 1) - 0.4 / T, when(b.i + 1), p);
      const y = b.y + (j < 0 ? 0 : LIFT[j]), lone = j < 0 ? 1 : b.i === T - 1 ? 1 - smooth(growth, growth + 0.06, p) : gone;
      const alt = j < 0 ? null : b.alts[j];
      if (odds) return { at: alt ? [b.x + alt.w * 0.42 + 0.95, y, b.z] : [b.x, y + 0.92, b.z], right: X, up: Y, size: 0.62, tint: pale, alpha: come * (j < 0 ? mix(0.45, 1, gone) : lone) };
      return { at: [b.x, y, b.z], right: X, up: Y, size: (j < 0 ? 1.05 : 0.85) * (1 + 0.45 * Math.sin(Math.PI * come)), tint: j < 0 ? dark : pale, alpha: come * lone };
    },
    labels: [],
  });

  // 9. threads from every word back to its page
  const src = t.source ? t.parts.findIndex((q) => q.kind === 'page' && q.text === t.source!.text) : 0;
  const cutAt = t.source ? 0 : Math.min(...t.turns.flatMap((x) => (x.from ? [x.from.at] : [])));
  const said2 = t.turns.filter((x) => x.token.text !== '(end)'), lines = (list: { text: string }[], wish: number) => arrange(list.map((x) => ({ text: x.text, w: widthOf(x.text), tint: dark, glued: !x.text.startsWith(' ') })), wish, 1.45);
  const half = widthOf(' ') / 2, page = thread.filter((q) => q.part === src && q.at >= cutAt), GAP = 2.6, FOOT = wide ? 2.9 : 3.9;
  const [up, down] = [1.6, 2.2, 2.8, 3.6, 4.6, 6].map((k) => [lines(said2.map((x) => x.token), shape * k), lines(page.map((q) => ({ text: words[q.word] })), shape * k)])
    .sort((x, y) => { const big = ([q, z]: typeof x) => Math.min(shape / (Math.max(q.w, z.w) + 1.6), 1 / (q.h + z.h + GAP + FOOT)); return big(y) - big(x); })[0];
  const upY = down.h / 2 + GAP / 2, downY = -up.h / 2 - GAP / 2;
  const wordsUp = new Map(said2.map((_, i) => [buds[i].word, i])), wordsDown = new Map(page.map((q, i) => [q.word, i]));
  const ties = said2.flatMap((x, i) => { const k = x.from && x.from.part === src ? page.findIndex((q) => q.at === x.from!.at) : -1; return k < 0 ? [] : [{ a: up.pieces[i], b: down.pieces[k], i }]; });
  const threads = pose(n);
  for (let i = 0; i < n; i++) {
    const tie = ties[Math.floor((i / n) * ties.length)], u = roll();
    if (!tie) { put(threads, i, [0, 0, -2], rgb('#1c8a5c'), 0, 0); continue; }
    const e = u * u * (3 - 2 * u), r = 0.035;
    put(threads, i, [mix(tie.a.x, tie.b.x, e) + (roll() - 0.5) * r, mix(tie.a.y + upY - 0.55, tie.b.y + downY + 0.55, u) + (roll() - 0.5) * r, -0.12 - Math.sin(u * Math.PI) * (1.1 + (tie.i % 3) * 0.5)], rgb(['#2f9e6c', '#5cbf8e', '#8ad3ae'][tie.i % 3]), 0.06, (tie.i / said2.length) * 0.8 + u * 0.2);
  }
  const share = Math.min(...t.claims.map((q) => q.share)), pine = rgb('#0c3d2b');
  const high = up.h + down.h + GAP, bw = Math.max(up.w, down.w) * 1.03 + 1.6;
  scenes.push({
    hold: read(said('check')) + 1, ground: '#cdeed6',
    frames: [{ from: 0, to: 0.05, pose: gather(threads, n), swirl: 0 }, { from: 0.6, to: 1, pose: threads, swirl: 0, window: 0.3 }],
    cam: (p) => flat(bw, high + FOOT, { look: [0, wide ? 0 : -0.5, 0], yaw: mix(-0.32, 0.12, smooth(0, 0.8, p)), pitch: mix(0.15, 0.02, p) }),
    word: (i) => {
      const at = wordsUp.get(i), k = wordsDown.get(i), q = at !== undefined ? up.pieces[at] : k !== undefined ? down.pieces[k] : null;
      return q ? { at: [q.x + (at !== undefined && q.text.startsWith(' ') ? half : 0), q.y + (at !== undefined ? upY : downY), 0], right: X, up: Y, size: 1, tint: at !== undefined ? pine : rgb('#0f6b52'), alpha: 1 } : null;
    },
    labels: [
      { text: 'The answer', at: [0, high / 2 + 0.8, 0], show: (p) => smooth(0, 0.1, p), kind: 'big' },
      { text: t.source ? `Page: ${t.source.title}.${wide ? ' ' : '\n'}${Math.round(share * 100)}% of the answer found here` : 'The clinic’s own text, word for word', at: [0, -high / 2 - (wide ? 0.85 : 1.4), 0], show: (p) => smooth(0.6, 0.68, p), kind: 'big' },
    ],
  });

  // 10. and back to you
  const end = sentence(t.answer || FALLBACK, shape * 0.92, () => rgb('#ffffff')), z = box(end, 1);
  scenes.push({
    hold: read(said('answer')) + 1, ground: RED,
    frames: [{ from: 0, to: 1, pose: letters(end, n, (x, y) => (0.5 - y / end.h) * 0.8 + x * 0.2).pose, swirl: 0.35, window: 0.4 }],
    cam: (p) => flat(z.w, z.h, { look: [0, -0.4, 0], yaw: mix(0.36, -0.1, smooth(0, 1, p)), pitch: mix(0.12, 0, p) }),
    labels: [{ text: t.source ? `Source: ${t.source.title}` : 'No page helped', at: [0, -end.h / 2 - 0.55, 0], show: (p) => smooth(0.1, 0.25, p), kind: 'big' }],
  });
  return { words, scenes };
}

/** The same beads before they grow: too small to see, near the place where each belongs. */
function gather(to: Pose, n: number): Pose {
  const out = pose(n);
  for (let i = 0; i < n; i++) put(out, i, [to.at[i * 3], to.at[i * 3 + 1] + 0.4, to.at[i * 3 + 2] - 0.4], [to.tint[i * 4], to.tint[i * 4 + 1], to.tint[i * 4 + 2]], 0, i / n);
  return out;
}
