import { FALLBACK, SUBJECTS, URGENT_REPLY } from './help';
import { arrange, blend, clamp, dice, flower, follow, fromTrace, heartSkin, join, leaf, letters, mix, outline, petal, pose, put, rgb, sentence, smooth, spoke, widthOf, type Bloom, type Pose, type Rgb, type V3 } from './kit';
import { STEPS } from './steps';
import { PLACES, type Trace } from './trace';

/** Where the camera looks, from which side, and how much must fit in view. */
export interface Cam {
  look: V3; yaw: number; pitch: number; w: number; h: number; fov: number;
  /** How far the scene reaches towards the camera. */
  deep: number;
  /** What is further away than the middle takes on the colour of the room: from here, over this distance, this much. */
  mist: number; haze: number; veil: number;
  /** The wall behind the scene, and how dark the shadows on it are. */
  wall: number; dark: number;
}
/** A pose of the beads and the part of the scene (0 to 1) in which it stands still. */
export interface Frame { from: number; to: number; pose: Pose; swirl?: number; window?: number; spin?: (p: number) => number }
/** `turn` (0 to 1) says when this word appears among the others. */
export interface Word { at: V3; right: V3; up: V3; size: number; tint: Rgb; alpha: number; turn?: number }
/** `side`: 1 starts at the point, -1 ends there, 0 is centred on it. */
export interface Label { text: string; at: V3; show: (p: number) => number; kind?: 'big' | 'small' | 'pill' | 'stop'; side?: number }
export interface Scene {
  /** Seconds. */
  hold: number;
  ground: string;
  frames: Frame[];
  cam: (p: number) => Cam;
  /** The words that fly through this scene, by their number in `Film.words`. */
  word?: (i: number, p: number) => Word | null;
  labels: Label[];
  beam?: { h: number; at: (p: number) => number };
  /** How much it swells with every heartbeat. */
  beat?: number;
}
/** The ribbon that carries the text: wound up in one scene, and seen from the inside in the next. */
export interface Ribbon { scene: number; wound: Float32Array; bore: Float32Array; paper: Float32Array; night: Float32Array; along: Float32Array; spin: (p: number) => number }
export interface Film { words: string[]; scenes: Scene[]; ribbon: Ribbon | null }

const X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], WHITE = rgb('#ffffff'), RED = '#d23222';
const INK = { you: '#ff8066', page: '#74ecd6', rule: '#c9d3ea' };
const flat = (w: number, h: number, more: Partial<Cam> = {}): Cam => ({ look: [0, 0, 0], yaw: 0, pitch: 0, w, h, fov: 32, deep: 0, mist: 0, haze: 30, veil: 0, wall: -0.62, dark: 0, ...more });
/** How long a scene stays, in seconds: long enough to read its words, always between 3 and 6. */
const read = (text: string, more = 0) => clamp(text.split(/\s+/).length / 6 + more, 3, 6);
const add = (v: V3, w: V3, k = 1): V3 => [v[0] * k + w[0], v[1] * k + w[1], v[2] * k + w[2]];

/** Every scene of the film for one question, or only the first one. `shape` is the width of the picture divided by its height. */
export function film(t: Trace | null, n: number, shape: number): Film {
  const wide = shape > 1.25, roll = dice(11), words: string[] = [], scenes: Scene[] = [];
  const say = (text: string) => words.push(text) - 1;

  // 0. a beating heart, with the line of a heartbeat worked into it
  const heart = pose(n), outer = Math.round(n * 0.84), skin = heartSkin(outer);
  for (let i = 0; i < n; i++) {
    // a second skin just below the first closes the gaps between the beads
    const below = i >= outer, k = (below ? Math.floor(((i - outer) / (n - outer)) * outer) : i) * 3, out: V3 = [skin.out[k], skin.out[k + 1], skin.out[k + 2]], deep = below ? skin.apart * 1.6 : 0;
    const at: V3 = [skin.at[k] - out[0] * deep, skin.at[k + 1] - out[1] * deep, skin.at[k + 2] - out[2] * deep];
    const light = clamp(0.42 + (-0.52 * out[0] + 0.6 * out[1] + 0.6 * out[2]) * 0.58), sheen = clamp(-0.42 * out[0] + 0.5 * out[1] + 0.76 * out[2]) ** 26;
    const line = out[2] > 0.05 && fromTrace(at[0] - 0.04, at[1] - 0.16, 2.9, 0.52) < 0.034;
    const body = blend(blend(rgb('#e2503f'), rgb('#ffe9e3'), light ** 0.85), WHITE, sheen * 0.9);
    put(heart, i, at, line ? blend(rgb('#8f0f12'), rgb('#d3211c'), light) : below ? blend(body, rgb('#c23a2c'), 0.35) : body, skin.apart * (below ? 2.7 : 1.16), roll() * 0.5);
  }
  scenes.push({ hold: 0, ground: RED, beat: 0.055, frames: [{ from: 0, to: 1, pose: heart }], cam: () => flat(2.7, 2.6, { wall: -1.1, dark: 1, pitch: 0.03 }), labels: [] });
  if (!t) return { words, scenes, ribbon: null };
  const said = (id: string) => STEPS.find((q) => q.id === id)!.plain(t);

  // 1. it breaks into your question
  const asked = sentence(t.question, shape * 0.95, () => WHITE), spelled = letters(asked, n), box = (q: { w: number; h: number }, more = 0) => ({ w: q.w * 1.08 + 0.4, h: q.h * 1.06 + 0.3 + more }), a = box(asked);
  scenes.push({
    hold: read(said('request')), ground: RED, labels: [],
    frames: [{ from: 0, to: 1, pose: spelled.pose, swirl: 0.5, window: 0.5 }],
    cam: (p) => flat(a.w, a.h, { yaw: mix(-0.42, 0.24, smooth(0, 1, p)), pitch: mix(0.16, -0.06, p), dark: 1 }),
  });

  // 2. a beam of light reads it
  const hide = (w: string) => /\[|\]|^(?:NO|DATE)\b/.test(w), foot = wide ? 1.5 : 2.6;
  const before = { ...spelled, pose: { ...spelled.pose, tint: spelled.pose.tint.slice() } }, swap = follow(asked, before, t.masked, (w) => rgb(hide(w) ? '#ffc83d' : INK.you)), alarm = sentence(URGENT_REPLY, shape * 0.95, () => WHITE);
  for (let i = 0; i < n; i++) before.pose.tint.set(blend([0, 0, 0], rgb(INK.you), before.pose.tint[i * 4] / 255), i * 4);
  const g = box(t.urgent ? { w: Math.max(asked.w, alarm.w), h: Math.max(asked.h, alarm.h) } : { w: Math.max(asked.w, swap.sheet.w), h: asked.h }, foot), low = -(g.h - foot) / 2 - (wide ? 0.85 : 0.75);
  const reads = (w: number) => (x: number) => clamp(((x - 0.5) * w) / g.w + 0.5);
  const after = t.urgent ? letters(alarm, n, reads(alarm.w)) : letters(swap.sheet, n, reads(swap.sheet.w), swap.keep);
  const checks = t.urgent ? ['✓ Signed in', '✓ Not too often', `Stop: “${t.urgent}”`] : ['✓ Signed in', '✓ Not too often', '✓ Not urgent', t.hidden.length ? `✓ ${t.hidden.length} hidden` : '✓ Nothing private'];
  scenes.push({
    hold: read(said('gateway'), 0.3), ground: t.urgent ? '#a80f1c' : '#0c3a40', beat: t.urgent ? 0.03 : 0,
    frames: [{ from: 0, to: 0.12, pose: before.pose, swirl: 0 }, { from: 0.55, to: 1, pose: after.pose, swirl: 0.12, window: 0.14 }],
    cam: (p) => flat(g.w, g.h, { look: [0, wide ? -0.75 : -1.3, 0], yaw: mix(0.24, -0.1, p), dark: 1 }),
    beam: { h: asked.h + 1.4, at: (p) => mix(-0.55, 0.62, (p - 0.1) / 0.47) * g.w },
    labels: checks.map((text, i) => ({
      text, kind: text[0] === '✓' ? 'pill' : 'stop',
      at: wide ? [((i + 0.5) / checks.length - 0.5) * g.w * 0.92, low, 0] : [checks.length === 3 && i === 2 ? 0 : (i % 2 ? 0.25 : -0.25) * g.w, low - (i >> 1) * 1.25, 0],
      show: (p) => smooth(0.12, 0.17, p - (i / checks.length) * 0.4),
    })),
  });
  if (t.urgent) return { words, scenes, ribbon: null };

  // 3. pieces, and the number of each piece
  const inks = ['#5a1846', '#b3231a', '#0b5b60'].map(rgb), ids = t.tokens.map((x) => String(x.id));
  const cells = t.tokens.map((x, i) => ({ text: x.text.trim() || '·', w: Math.max(widthOf(x.text.trim(), 800), widthOf(ids[i], 800)), tint: inks[i % 3] }));
  const cut = arrange(cells, shape, 2.15, 0.7), c = box(cut), numbers = { ...cut, pieces: cut.pieces.map((q, i) => ({ ...q, text: ids[i] })) };
  const small = t.tokens.map((x) => say(x.text.trim() || '·'));
  scenes.push({
    hold: read(said('tokens'), 0.6), ground: '#f4b93a', labels: [],
    frames: [{ from: 0, to: 0.24, pose: letters(cut, n).pose, swirl: 0.1 }, { from: 0.55, to: 1, pose: letters(numbers, n, (x, y) => x * 0.6 + (0.5 - y / cut.h) * 0.4).pose, swirl: 0.25, window: 0.4 }],
    cam: (p) => flat(c.w, c.h, { yaw: mix(0.3, -0.12, p), pitch: 0.08, dark: 0.9 }),
    word: (i, p) => { const k = i - small[0], q = cut.pieces[k]; return q && k < small.length ? { at: [q.x, q.y + 0.86, 0], right: X, up: Y, size: 0.66, tint: q.tint, alpha: smooth(0.3, 0.5, p) } : null; },
  });

  // 4. the shape of a meaning
  const ink = (m: Bloom, base: string, tip: string, middle: string): Rgb => {
    if (m.petal < 0) return blend(rgb(middle), blend(rgb(middle), [90, 30, 0], 0.45), m.far ** 3);
    const e = spoke(m.petal), lit = 0.94 + 0.1 * (-0.55 * Math.cos(e) + 0.83 * Math.sin(e)) + m.side * 0.05 * (Math.sin(e) + Math.cos(e));
    const vein = 0.94 + 0.06 * Math.cos(m.side * 19) - 0.2 * Math.exp(-((m.side / 0.07) ** 2)) * (1 - m.far * 0.7), k = clamp(m.far * 1.15 - 0.1) * (1 - 0.25 * (1 - Math.abs(m.side)) * (1 - m.far));
    return blend(rgb(base), rgb(tip), k).map((v) => Math.min(255, v * lit * vein)) as Rgb;
  };
  const mine = pose(n), big = flower(t.vector, n);
  big.points.forEach((m, i) => put(mine, i, m.at, ink(m, '#7d0c1e', '#ff4b32', '#ffc02e'), big.apart * (m.petal < 0 ? 1.5 : 1.3), m.far * 0.6 + roll() * 0.2));
  const tips = t.vector.map((v, i) => { const r = petal(v) + (v > 0.005 ? 0.1 : 0.08) + Math.abs(Math.sin(spoke(i))) * 0.06; return [Math.cos(spoke(i)) * r * 1.12, Math.sin(spoke(i)) * r]; });
  const [left, right, down_, up_] = [Math.min(...tips.map((q) => q[0])), Math.max(...tips.map((q) => q[0])), Math.min(...tips.map((q) => q[1])), Math.max(...tips.map((q) => q[1]))];
  scenes.push({
    hold: read(said('numbers')), ground: '#ffc2cc',
    frames: [{ from: 0, to: 1, pose: mine, swirl: 0.6, window: 0.6 }],
    cam: (p) => flat((right - left) * (wide ? 1.2 : 1.5) + 0.3, up_ - down_ + 0.2, { look: [(left + right) / 2, (up_ + down_) / 2, 0], yaw: mix(-0.75, 0.3, smooth(0, 1, p)), pitch: mix(-0.5, 0.1, smooth(0, 0.8, p)), deep: 0.3, wall: -0.42, dark: 1 }),
    labels: SUBJECTS.map((q, i) => { const on = t.vector[i] > 0.005, x = Math.cos(spoke(i)); return { text: on ? `${q} ${t.vector[i].toFixed(2)}` : q, at: [tips[i][0], tips[i][1], 0.2], show: (p) => smooth(0, 0.1, p) * (on ? 1 : 0.85), kind: on ? 'big' : 'small', side: Math.abs(x) < 0.1 ? 0 : Math.sign(x) }; }),
  });

  // 5. pages with a shape like it
  const chosen = t.hits.filter((h) => h.used), near = (v: number[]) => v.reduce((sum, x, i) => sum + x * t.vector[i], 0), row = 1 + chosen.length, sx = Math.sqrt(clamp(shape, 0.8, 2.6));
  const seat = (k: number): V3 => (wide ? [(k - (row - 1) / 2) * 2.5, 0.12, 0.8] : [(k % 2 - (row > 1 ? 0.5 : 0)) * 2.5, (row > 2 ? 0.5 - Math.floor(k / 2) : 0) * 2.9 + 0.3, 0.8]);
  const spots = PLACES.map((x) => ({ ...x, near: near(x.vector) })).sort((x, y) => y.near - x.near).map((x, i) => {
    const r = 1.85 + (1 - x.near) * 1.5, e = i * 2.4 + 0.5, at: V3 = [Math.cos(e) * r * sx, (Math.sin(e) * r) / Math.sqrt(sx), -0.8 + 1.2 * Math.sin(i * 1.7)], k = chosen.findIndex((h) => h.page === x.page);
    return { ...x, at, k, end: k >= 0 ? seat(k + 1) : ([at[0] * 1.9, at[1] * 1.3 + (at[1] < 0 ? -3.4 : 3.2), -9] as V3) };
  });
  const sky = pose(n), found = pose(n), yours = chosen.length ? seat(0) : ([0, 0, 0] as V3), best = spots.filter((q) => q.k >= 0), rest = spots.filter((q) => q.k < 0);
  let next = 0;
  const plant = (v: number[], many: number, each: (m: Bloom, i: number, apart: number) => void) => { const f = flower(v, many); f.points.forEach((m) => each(m, next++, f.apart)); };
  plant(t.vector, Math.floor(n * 0.2), (m, i, apart) => { const tint = ink(m, '#b93325', INK.you, '#ffd35c'); put(sky, i, m.at, tint, apart * 1.3, roll() * 0.5); put(found, i, add(m.at, yours), tint, apart * 1.3, 0.2); });
  for (const q of best) {
    // your own outline, laid over each page that was found
    const many = Math.floor((n * 0.1) / best.length);
    for (let k = 0; k < many; k++, next++) { const v = outline(t.vector, k / many); put(sky, next, v, rgb(INK.you), 0.02, roll() * 0.5); put(found, next, add(v, q.end), rgb('#ff8f78'), 0.03, 0.7 + 0.3 * (k / many)); }
  }
  const share = Math.floor((n * (best.length ? 0.45 : 0)) / Math.max(1, best.length));
  for (const q of best) plant(q.vector, share, (m, i, apart) => { const tint = ink(m, '#0f6d6d', INK.page, '#f1fffb'); put(sky, i, add(m.at, q.at, 0.68), tint, apart * 0.9, roll() * 0.7); put(found, i, add(m.at, q.end), tint, apart * 1.3, 0.2 + 0.4 * roll()); });
  const left_ = n - next;
  rest.forEach((q, r) => plant(q.vector, r === rest.length - 1 ? n - next : Math.floor(left_ / rest.length), (m, i, apart) => { const tint = ink(m, '#0f6d6d', INK.page, '#f1fffb'); put(sky, i, add(m.at, q.at, 0.68), tint, apart * 0.9, roll() * 0.7); put(found, i, chosen.length ? add(m.at, q.end, 0.9) : add(m.at, q.at, 0.68), tint, apart * (chosen.length ? 1.2 : 0.9), 0.2 + 0.4 * roll()); }));
  const under = (v: V3, text: string): Label => ({ text, at: [v[0], v[1] - (wide ? 1.3 : 1.12), v[2]], show: (p) => smooth(0.6, 0.72, p), kind: 'big' });
  const sw = chosen.length && wide ? row * 2.5 - 0.1 : wide ? 8.5 : 5.1, sh = chosen.length && !wide && row > 2 ? 5.9 : wide ? 3.3 : 3.9;
  scenes.push({
    hold: read(said('search'), 1.2), ground: '#062c36',
    frames: [{ from: 0, to: 0.32, pose: sky, swirl: 0.4, window: 0.5 }, { from: 0.66, to: 1, pose: found, swirl: 0.15, window: 0.5 }],
    cam: (p) => { const e = smooth(0.3, 0.62, p); return flat(mix(wide ? 9 : 6, sw, e), mix(5.4, sh, e), { look: [0, mix(0, -0.12, e), 0], yaw: mix(-0.5, 0.05, smooth(0, 0.62, p)), pitch: mix(0.35, 0, e), deep: (wide ? 1.3 : 0.5) * e, mist: 2, haze: 12, veil: mix(0.35, 0.72, e) }); },
    labels: [under(yours, 'Your question'), ...(chosen.length ? chosen.map((h, k) => under(seat(k + 1), `${h.page.title}${wide ? ' ' : '\n'}${h.score.toFixed(2)}`)) : [{ text: 'No page is close enough', at: [0, 1.5, 0] as V3, show: (p: number) => smooth(0.4, 0.6, p), kind: 'big' as const }])],
  });

  // 6. one long text, on one ribbon
  const paper = { rules: rgb('#dfe6f6'), page: rgb('#a9f0df'), question: rgb('#ff9f88') }, night = { rules: rgb('#6d74b8'), page: rgb('#1c9c94'), question: rgb('#d9543f') }, tone = { rules: rgb('#e3e9fa'), page: rgb('#9ff5e4'), question: rgb('#ffb3a0') };
  const thread: { word: number; part: number; at: number; s: number; w: number; kind: 'rules' | 'page' | 'question' }[] = [];
  let len = 0.8;
  const parts = t.parts.map((part, k) => {
    const start = len;
    part.tokens.forEach((x, i) => { const w = widthOf(x.text); thread.push({ word: say(x.text), part: k, at: i, s: len + w / 2, w, kind: part.kind }); len += w; });
    len += 1.2;
    return { kind: part.kind, start, end: len - 0.6 };
  });
  const partAt = (s: number) => parts.find((q) => s < q.end) ?? parts[parts.length - 1];
  const PITCH = 2.05, R = clamp(Math.sqrt((shape * len * PITCH) / (2 * Math.PI * 1.35)), 5.5, 22), turns = len / (2 * Math.PI * R), tall = turns * PITCH, WIDTH = 0.84;
  const coil = (s: number, r = R): V3 => { const e = s / R; return [Math.sin(e) * r, tall / 2 - (s / len) * tall, Math.cos(e) * r]; };
  // it turns until the question is in front. The whole turns it can do without are left out: every row is in the picture anyway
  const ROUND = Math.PI * 2, far = turns * ROUND - 1.4, wound = far - Math.max(0, Math.floor(far / ROUND - 0.6)) * ROUND;
  const wind = (p: number) => -0.5 - wound * smooth(0.1, 0.94, p), first = thread[0].word;

  // 7. the same ribbon from the inside, turned so that the words the model looks at stand upright at the bottom
  const looks = t.turns.map((x) => x.from && thread.find((q) => q.part === x.from!.part && q.at === x.from!.at)).filter((q) => q).slice(0, 6) as typeof thread;
  const middle = looks.length ? (looks[0].s + looks[looks.length - 1].s) / 2 : 0, RT = 6.2, DEEP = 6.4, angle = (s: number) => (s - middle) / RT - Math.PI / 2;
  const bore = (s: number, r = RT): V3 => { const e = angle(s); return [Math.cos(e) * r, Math.sin(e) * r, (-s / (2 * Math.PI * RT)) * DEEP]; };

  const cuts = Math.ceil(len / 0.3), ribbon: Ribbon = { scene: scenes.length, wound: new Float32Array(cuts * 6 + 6), bore: new Float32Array(cuts * 6 + 6), paper: new Float32Array(cuts * 6 + 6), night: new Float32Array(cuts * 6 + 6), along: new Float32Array(cuts * 4 + 4), spin: wind };
  for (let i = 0; i <= cuts; i++) {
    const s = (i / cuts) * len, v = coil(s, R - 0.05), b = bore(s, RT + 0.85), kind = partAt(s).kind;
    for (const side of [0, 1]) {
      const k = (i * 2 + side) * 3, y = side ? -WIDTH : WIDTH;
      ribbon.wound.set([v[0], v[1] + y, v[2]], k); ribbon.bore.set([b[0], b[1], b[2] + y * 1.7], k);
      ribbon.paper.set(paper[kind].map((x) => x / 255), k); ribbon.night.set(night[kind].map((x) => x / 255), k); ribbon.along.set([s / len, side * 2 - 1], (i * 2 + side) * 2);
    }
  }
  // beads along both edges, and a row of holes where one token ends and the next begins
  const stitches = pose(n), rows = thread.filter((q) => q.at > 0), edge = Math.floor(n * 0.7);
  for (let i = 0; i < n; i++) {
    if (i < edge) { const s = ((i >> 1) / (edge / 2)) * len, v = coil(s, R); put(stitches, i, [v[0], v[1] + (i % 2 ? WIDTH : -WIDTH), v[2]], blend(paper[partAt(s).kind], WHITE, 0.5), 0.12, s / len); }
    else { const q = rows[(i - edge) % rows.length] ?? thread[0], k = Math.floor((i - edge) / rows.length), v = coil(q.s - q.w / 2 + 0.05, R); put(stitches, i, [v[0], v[1] - WIDTH * 0.84 + ((k % 11) / 10) * WIDTH * 1.68, v[2]], blend(paper[q.kind], rgb('#0b4c52'), 0.42), 0.055, q.s / len); }
  }
  scenes.push({
    hold: 6, ground: '#0b4c52', labels: [],
    frames: [{ from: 0, to: 1, pose: stitches, swirl: 0.3, window: 0.35, spin: wind }],
    cam: () => flat(R * 2.04, tall + 1.3, { pitch: 0.06, deep: R * 0.88, mist: -R * 0.2, haze: R * 0.9, veil: 0.5 }),
    word: (i, p) => {
      const q = thread[i - first];
      if (!q) return null;
      const e = q.s / R + wind(p);
      return { at: [Math.sin(e) * (R + 0.05), coil(q.s)[1], Math.cos(e) * (R + 0.05)], right: [Math.cos(e), 0, -Math.sin(e)], up: Y, size: 1, tint: rgb('#0a2b30'), alpha: smooth(0.02, 0.2, Math.cos(e)), turn: q.s / len };
    },
  });

  const hot = new Set(looks.map((q) => q.word)), last = bore(len + 26, 0), stop = (looks.length ? bore(middle)[2] : -20) + 9.4, layers = pose(n), LAYERS = 6;
  for (let i = 0; i < n; i++) {
    const kind = i % 20;
    if (kind < 12) {
      // each layer is a ring of beads that ripples
      const k = kind % LAYERS, u = i / n, e = u * Math.PI * 2 * 7, strand = Math.floor(kind / LAYERS), wave = Math.sin(e * 9 + k + strand * Math.PI), r = RT + 1.75 + wave * 0.2;
      put(layers, i, [Math.cos(e) * r + (roll() - 0.5) * 0.07, Math.sin(e) * r + (roll() - 0.5) * 0.07, mix(4, last[2] + 5, k / (LAYERS - 1)) + Math.cos(e * 9 + k + strand * Math.PI) * 0.42], rgb(strand ? '#a586ff' : '#e5dbff'), 0.15, k / LAYERS);
    } else if (kind < 18 && looks.length) {
      // beams from the end of the text to the words it is about to use: two strands, wound around each other
      const q = looks[i % looks.length], end = bore(q.s, RT - 0.8), u = (Math.floor(i / 20) * 20 + kind) / n, bend = 1 - (1 - u) ** 2, strand = kind % 2 ? Math.PI : 0, e = u * 46 + strand;
      put(layers, i, [end[0] * bend + Math.cos(e) * 0.1, end[1] * bend + Math.sin(e) * 0.1, mix(last[2], end[2], u)], rgb(strand ? '#ff8066' : '#ffc9bb'), 0.1, 0.4 + 0.6 * u);
    } else {
      const u = ((i * 0.61803) % 1) * 2 - 1, e = i * 2.39996, s = Math.sqrt(1 - u * u) * 1.5;
      put(layers, i, [last[0] + Math.cos(e) * s, last[1] + u * 1.5, last[2] + Math.sin(e) * s], rgb('#fff0ea'), 0.17, roll());
    }
  }
  scenes.push({
    hold: read(said('model'), 0.8), ground: '#2a1260', labels: [],
    frames: [{ from: 0, to: 1, pose: layers, swirl: 0.6, window: 0.5 }],
    cam: (p) => flat(12.5, 12.5, { fov: 74, look: [0, 0, mix(Math.max(stop + 12, Math.min(14, stop + 26)), stop, smooth(0, 0.75, p)) - 8.3], mist: 6, haze: 60, veil: 0.82 }),
    word: (i, p) => {
      const q = thread[i - first];
      if (!q) return null;
      const e = angle(q.s), on = hot.has(q.word) ? smooth(0.45, 0.65, p) : 0;
      return { at: bore(q.s, RT - on * 0.2), right: [-Math.sin(e), Math.cos(e), 0], up: [-Math.cos(e), -Math.sin(e), 0], size: 0.95 + on * 0.1, tint: blend(tone[q.kind], WHITE, on), alpha: hot.size && !on ? mix(1, 0.6, smooth(0.45, 0.65, p)) : 1, turn: q.s / len };
    },
  });

  // 8. the answer grows like a branch; every word it could have been is a leaf
  const T = t.turns.length, pct = (v: number) => (v < 0.01 ? '<1%' : `${Math.round(v * 100)}%`), LIFT = [2.15, -2.05, 3.5], growth = 0.76;
  // the first words come one by one, then the branch grows faster and faster. How far it is at a time, and the other way round
  const slow = Math.min(1, 9 / T), grown = (q: number) => slow * q + (1 - slow) * q * q, since = (y: number) => (slow > 0.999 ? y : (Math.sqrt(slow * slow + 4 * (1 - slow) * y) - slow) / (2 * (1 - slow)));
  const when = (i: number) => since(clamp((i + 0.6) / T)) * growth;
  let x0 = 0;
  const buds = t.turns.map((turn, i) => {
    const w = widthOf(turn.token.text.trim());
    x0 += w / 2 + 0.6; const x = x0; x0 += w / 2 + 0.6;
    return { i, x, w, y: 1.1 * Math.sin(x / 6), z: 1.6 * Math.sin(x / 9), word: say(turn.token.text.trim()), odds: say(pct(turn.choices[0].p)), alts: turn.choices.slice(1).map((o) => ({ word: say(o.text.trim() || '·'), odds: say(pct(o.p)), p: o.p, w: widthOf(o.text.trim()) })) };
  });
  const stem = (x: number): V3 => [x, 1.1 * Math.sin(x / 6) - 0.72, 1.6 * Math.sin(x / 9)], bush = pose(n), seeds = pose(n), blossom = Math.floor(n * 0.05), wood = n - blossom, tip = stem(x0 + 0.7);
  const made = new Map<string, number>(), nth = (what: string) => { const k = made.get(what) ?? 0; made.set(what, k + 1); return k; };
  for (let i = 0; i < wood; i++) {
    const f = (i / wood) * T, b = buds[Math.floor(f)], u0 = f - Math.floor(f), start = b.x - b.w / 2 - 1, late = f / T, root = stem(start), hidden: V3 = [root[0], root[1], root[2]];
    let at: V3, tint: Rgb, size: number;
    if (u0 < 0.42 || !b.alts.length) {
      const u = (u0 / 0.42) % 1, x = mix(start, b.x + b.w / 2 + 0.25, u), e = nth('stem') * GOLDEN_TURN, thick = mix(0.2, 0.1, late) * (1 + 0.12 * Math.sin(x * 5)), m = stem(x);
      at = [m[0], m[1] + Math.cos(e) * thick, m[2] + Math.sin(e) * thick]; tint = blend(rgb('#3a1391'), rgb('#7a4be0'), 0.5 + 0.5 * Math.cos(e)); size = 0.085;
    } else {
      const j = i % b.alts.length, alt = b.alts[j], sign = Math.sign(LIFT[j]), end: V3 = [b.x - 0.15, b.y + LIFT[j] - sign * 0.75, b.z + 0.15], u1 = (u0 - 0.42) / 0.58, sway = (u: number) => u * u * (3 - 2 * u), on = (u: number): V3 => [mix(root[0], end[0], u), mix(root[1], end[1], sway(u)), mix(root[2], end[2], u)];
      if (u1 < 0.34) { const u = u1 / 0.34, m = on(u), e = nth(`twig ${b.i} ${j}`) * GOLDEN_TURN, thick = mix(0.05, 0.02, u); at = [m[0] + Math.cos(e) * thick, m[1] + Math.sin(e) * thick * 0.6, m[2] + Math.sin(e) * thick]; tint = blend(rgb('#5a2bc4'), rgb('#8f6ee0'), u); size = 0.085; }
      else {
        // a leaf as big as the chance of its word
        const m = leaf(nth(`leaf ${b.i} ${j}`), 0.55 + 1.9 * Math.sqrt(alt.p), sign > 0 ? 2.45 : -2.45), q = on(0.8), vein = 1 - 0.3 * Math.exp(-((m.side / 0.1) ** 2)) + 0.05 * Math.cos(m.side * 14 + m.far * 20);
        at = add(m.at, [q[0], q[1], q[2] + 0.1]); tint = blend(rgb('#6f45d6'), rgb(j ? '#b79bff' : '#a27ff5'), m.far * 0.8 + m.side * 0.2).map((v) => Math.min(255, v * vein)) as Rgb; size = 0.075;
      }
    }
    put(bush, i, at, tint, size, since(late) * 0.96); put(seeds, i, hidden, tint, 0, late);
  }
  // it ends in a flower: the last token means "I am done"
  const done = flower(SUBJECTS.map(() => 0.55), blossom);
  done.points.forEach((m, k) => { const i = wood + k, tint = ink(m, '#d92f4b', '#ff9a86', '#ffd24a'); put(bush, i, add(m.at, tip, 1.15), tint, done.apart * 1.6, 0.98); put(seeds, i, tip, tint, 0, 1); });
  const bud = new Map<number, { b: (typeof buds)[number]; j: number; odds: boolean }>();
  buds.forEach((b) => { bud.set(b.word, { b, j: -1, odds: false }); bud.set(b.odds, { b, j: -1, odds: true }); b.alts.forEach((o, j) => { bud.set(o.word, { b, j, odds: false }); bud.set(o.odds, { b, j, odds: true }); }); });
  const dark = rgb('#22085e'), pale = rgb('#5b3bb8');
  scenes.push({
    hold: 6, ground: '#cfc0ff', labels: [],
    frames: [{ from: -0.06, to: -0.05, pose: seeds, swirl: 0.2 }, { from: growth, to: 1, pose: bush, swirl: 0, window: 0.04 }],
    cam: (p) => {
      const q = clamp(p / growth), f = clamp(grown(q) * T - 0.4, 0, T - 1), k = Math.floor(f), b = buds[k], d = buds[Math.min(T - 1, k + 1)], x = mix(b.x, d.x, mix(smooth(0.15, 0.85, f - k), f - k, smooth(0.1, 0.4, q))), out = smooth(growth - 0.02, 0.97, p), away = (1 - slow) * smooth(0.25, 0.7, q) * (1 - out);
      return flat(mix(wide ? 17 : 10, wide ? 24 : 15, out) + away * (wide ? 19 : 12), mix(8.4, 9.5, out), { look: [mix(x - (wide ? 2.5 : 1.2), Math.max(x0 / 2, x0 - (wide ? 9 : 4.5)), out), mix(1.1 * Math.sin(x / 6) + 0.5, tip[1] + 0.6, out), 0], yaw: mix(-0.1, 0.8, out), pitch: mix(0.05, 0.2, out), mist: 8, haze: 60, veil: 0.7, wall: -4.2, dark: 0.8 });
    },
    word: (i, p) => {
      const q = bud.get(i);
      if (!q) return null;
      const { b, j, odds } = q, on = when(b.i), after = when(b.i + 1), come = smooth(on - 0.45 * (on - when(b.i - 1)), on, p), gone = 1 - smooth(after - 0.5 * (after - on), after, p), lone = j < 0 ? 1 : b.i === T - 1 ? 1 - smooth(growth, growth + 0.06, p) : gone, y = b.y + (j < 0 ? 0 : LIFT[j]), alt = j < 0 ? null : b.alts[j];
      if (odds) return { at: alt ? [b.x + alt.w * 0.42 + 0.95, y, b.z] : [b.x, y + 0.92, b.z], right: X, up: Y, size: 0.62, tint: pale, alpha: come * (j < 0 ? mix(0.5, 1, gone) : lone) };
      return { at: [b.x, y, b.z], right: X, up: Y, size: (j < 0 ? 1.05 : 0.85) * (1 + 0.4 * Math.sin(Math.PI * come)), tint: j < 0 ? dark : pale, alpha: come * lone };
    },
  });

  // 9. threads from every word back to its page
  const src = t.source ? t.parts.findIndex((q) => q.kind === 'page' && q.text === t.source!.text) : 0, from = t.source ? 0 : Math.min(...t.turns.flatMap((x) => (x.from ? [x.from.at] : [])));
  const answer = t.turns.filter((x) => x.token.text !== '(end)'), page = thread.filter((q) => q.part === src && q.at >= from), half = widthOf(' ') / 2, GAP = 2.7, FOOT = wide ? 2.9 : 3.9;
  const lines = (list: string[], wish: number) => arrange(list.map((x) => ({ text: x, w: widthOf(x), tint: dark, glued: !x.startsWith(' ') })), wish, 1.45);
  // as many lines as make the letters biggest
  const [up, down] = [1.6, 2.2, 2.8, 3.6, 4.6, 6].map((k) => [lines(answer.map((x) => x.token.text), shape * k), lines(page.map((q) => words[q.word]), shape * k)])
    .sort((x, y) => { const size = ([q, z]: typeof x) => Math.min(shape / (Math.max(q.w, z.w) + 1.6), 1 / (q.h + z.h + GAP + FOOT)); return size(y) - size(x); })[0];
  const upY = down.h / 2 + GAP / 2, downY = -up.h / 2 - GAP / 2, high = up.h + down.h + GAP, wordsUp = new Map(answer.map((_, i) => [buds[i].word, i])), wordsDown = new Map(page.map((q, i) => [q.word, i]));
  const ties = answer.flatMap((x, i) => { const k = x.from && x.from.part === src ? page.findIndex((q) => q.at === x.from!.at) : -1; return k < 0 ? [] : [{ a: up.pieces[i], b: down.pieces[k], i }]; });
  const threads = pose(n), greens = ['#23875a', '#46ab7a', '#7cc9a1'].map((x) => blend(rgb(x), rgb('#cdeed6'), wide ? 0.15 : 0.45));
  for (let i = 0; i < n && ties.length; i++) {
    // two strands around each other, with light and dark beads in turn
    const f = (i / n) * ties.length, tie = ties[Math.floor(f)], u = f - Math.floor(f), e = u * 22 + (i % 2) * Math.PI, s = u * u * (3 - 2 * u), tint = greens[tie.i % 3];
    put(threads, i, [mix(tie.a.x, tie.b.x, s) + Math.cos(e) * 0.07, mix(tie.a.y + upY - 0.5, tie.b.y + downY + 0.5, u), -0.14 - Math.sin(u * Math.PI) * (1.1 + (tie.i % 3) * 0.5) + Math.sin(e) * 0.07], i % 2 ? tint : blend(tint, WHITE, 0.35), 0.075, (tie.i / answer.length) * 0.8 + u * 0.2);
  }
  const least = Math.min(...t.claims.map((q) => q.share)), pine = rgb('#0c3d2b');
  scenes.push({
    hold: read(said('check')), ground: '#cdeed6',
    frames: [{ from: 0, to: 0.05, pose: unseen(threads), swirl: 0 }, { from: 0.6, to: 1, pose: threads, swirl: 0, window: 0.3 }],
    cam: (p) => flat(Math.max(up.w, down.w) * 1.03 + 1.6, high + FOOT, { look: [0, wide ? 0 : -0.5, 0], yaw: mix(-0.32, 0.12, smooth(0, 0.8, p)), pitch: mix(0.15, 0.02, p), wall: -2.6, dark: wide ? 0.6 : 0.25 }),
    word: (i) => {
      const k = wordsUp.get(i), j = wordsDown.get(i), q = k !== undefined ? up.pieces[k] : j !== undefined ? down.pieces[j] : null;
      // a word of the answer has lost the space before it
      return q ? { at: [q.x + (k !== undefined && q.text.startsWith(' ') ? half : 0), q.y + (k !== undefined ? upY : downY), 0], right: X, up: Y, size: 1, tint: k !== undefined ? pine : rgb('#0c5f48'), alpha: 1 } : null;
    },
    labels: [
      { text: 'The answer', at: [0, high / 2 + 0.8, 0], show: (p) => smooth(0, 0.1, p), kind: 'big' },
      { text: t.source ? `Page: ${t.source.title}.${wide ? ' ' : '\n'}${Math.round(least * 100)}% of the answer found here` : 'The clinic’s own text, word for word', at: [0, -high / 2 - (wide ? 0.85 : 1.4), 0], show: (p) => smooth(0.6, 0.68, p), kind: 'big' },
    ],
  });

  // 10. and back to you, signed with the flower of its page
  const source = t.source ? PLACES.find((x) => x.page === t.source)! : null, sign = source ? Math.floor(n * 0.14) : 0, end = sentence(t.answer || FALLBACK, shape * 0.92, () => WHITE), z = box(end, source ? 2 : 1), signY = -end.h / 2 - 1.05, signX = wide ? -2 : -2.8;
  const final = letters(end, n - sign, (x, y) => (0.5 - y / end.h) * 0.8 + x * 0.2).pose, seal = pose(sign), title = source ? `Source: ${source.page.title}` : 'No page helped';
  if (source) { const f = flower(source.vector, sign); f.points.forEach((m, i) => put(seal, i, add(m.at, [signX, signY, 0], 0.72), ink(m, '#0f6d6d', INK.page, '#ffffff'), f.apart * 1.05, 0.7 + 0.3 * roll())); }
  scenes.push({
    hold: read(said('answer'), 0.6), ground: RED, beat: 0.012,
    frames: [{ from: 0, to: 1, pose: sign ? join(final, seal) : final, swirl: 0.35, window: 0.4 }],
    cam: (p) => flat(z.w, z.h, { look: [0, source ? -0.85 : -0.4, 0], yaw: mix(0.36, -0.1, smooth(0, 1, p)), pitch: mix(0.12, 0, p), dark: 1 }),
    labels: [{ text: title, at: source ? [signX + Math.max(0.5, ...source.vector.map((v, i) => Math.cos(spoke(i)) * petal(v) * 0.72)) + 0.3, signY, 0] : [0, -end.h / 2 - 0.55, 0], show: (p) => smooth(0.1, 0.25, p), kind: 'big', side: source ? 1 : 0 }],
  });
  return { words, scenes, ribbon };
}
const GOLDEN_TURN = 2.399963229728653;

/** The same beads before they grow: too small to see, near the place where each belongs. */
function unseen(to: Pose): Pose {
  const n = to.size.length, out = pose(n);
  for (let i = 0; i < n; i++) put(out, i, [to.at[i * 3], to.at[i * 3 + 1] + 0.4, to.at[i * 3 + 2] - 0.4], [to.tint[i * 4], to.tint[i * 4 + 1], to.tint[i * 4 + 2]], 0, i / n);
  return out;
}
