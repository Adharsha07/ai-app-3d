import { SUBJECTS } from './help';

/** Shapes and lettering made of beads. Lengths are in ems: 1 is the height of a line of small text. */
export type V3 = [number, number, number];
export type Rgb = [number, number, number];
export const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** One pose of all the beads. `wait` (0 to 1) says how late a bead leaves for this pose. */
export interface Pose { at: Float32Array; tint: Uint8Array; size: Float32Array; wait: Float32Array }
export const pose = (n: number): Pose => ({ at: new Float32Array(n * 3), tint: new Uint8Array(n * 4).fill(255), size: new Float32Array(n), wait: new Float32Array(n) });
export function put(p: Pose, i: number, at: V3, tint: Rgb, size: number, wait = 0) {
  p.at.set(at, i * 3); p.tint.set(tint, i * 4); p.size[i] = size; p.wait[i] = wait;
}

/** The same numbers every time, so that a scene looks the same on every visit. */
export function dice(seed: number) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const SANS = '"Atkinson Hyperlegible Next Variable", sans-serif';
const PX = 64;
let pen: CanvasRenderingContext2D | null = null;
const ruler = () => (pen ??= document.createElement('canvas').getContext('2d')!);
export function widthOf(text: string, weight = 700) { const c = ruler(); c.font = `${weight} ${PX}px ${SANS}`; return c.measureText(text).width / PX; }

export interface Piece { text: string; x: number; y: number; tint: Rgb }
export interface Sheet { pieces: Piece[]; w: number; h: number }

/** Breaks pieces into centred lines, as wide and high as fits best in a box of this shape. */
export function arrange(items: { text: string; w: number; tint: Rgb; glued?: boolean }[], shape: number, line: number, gap = 0): Sheet {
  const total = items.reduce((s, x) => s + x.w + gap, 0);
  let best: { score: number; lines: number[][]; w: number } | null = null;
  for (let k = 0; k < 48; k++) {
    const count = 1 + (k >> 2), limit = Math.max((total / count) * (1.01 + (k % 4) * 0.06), ...items.map((x) => x.w));
    const lines: number[][] = [[]];
    let used = 0;
    items.forEach((x, i) => {
      const row = lines[lines.length - 1];
      if (row.length && used + x.w > limit && !x.glued) { lines.push([i]); used = x.w + gap; } else { row.push(i); used += x.w + gap; }
    });
    const wide = lines.map((row) => row.reduce((s, i) => s + items[i].w + gap, -gap)), w = Math.max(...wide);
    // a lonely last word looks like a mistake
    const score = Math.min(shape / w, 1 / (lines.length * line)) * (wide[wide.length - 1] < w * 0.4 ? 0.9 : 1);
    if (!best || score > best.score) best = { score, lines, w };
  }
  const { lines, w } = best!;
  const pieces: Piece[] = [];
  lines.forEach((row, r) => {
    let x = -row.reduce((s, i) => s + items[i].w + gap, -gap) / 2;
    for (const i of row) { pieces.push({ text: items[i].text, tint: items[i].tint, x: x + items[i].w / 2, y: ((lines.length - 1) / 2 - r) * line }); x += items[i].w + gap; }
  });
  return { pieces, w, h: lines.length * line };
}
/** A sentence as words in centred lines. */
export function sentence(text: string, shape: number, tint: (word: string) => Rgb): Sheet {
  const space = widthOf(' ', 800);
  return arrange(text.split(/\s+/).map((word) => ({ text: word, w: widthOf(word, 800), tint: tint(word) })), shape, 1.12, space);
}

/** Which beads (from, to) belong to each piece, and how far apart they are. */
export interface Lettering { pose: Pose; ranges: [number, number][]; step: number }
/** Letters as solid shapes of beads: a fine grid in front, and the beads that are left over behind it. */
export function letters(sheet: Sheet, n: number, wait: (x: number, y: number, r: number) => number = (_, __, r) => r * 0.6, keep?: Lettering): Lettering {
  const out = pose(n), c = document.createElement('canvas'), W = Math.ceil((sheet.w + 1) * PX), H = Math.ceil((sheet.h + 0.6) * PX);
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.font = `800 ${PX}px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  sheet.pieces.forEach((p, i) => { g.fillStyle = `rgb(${i + 1},255,0)`; g.fillText(p.text, W / 2 + p.x * PX, H / 2 - p.y * PX); });
  const data = g.getImageData(0, 0, W, H).data;
  let ink = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 127) ink++;
  const step = keep?.step ?? Math.max(1.5, Math.sqrt(ink / (n * 0.62)));
  const dots = sheet.pieces.map((p, i) => {
    const mid = W / 2 + p.x * PX, half = g.measureText(p.text).width / 2 + 2, y0 = H / 2 - p.y * PX, mine: [number, number][] = [];
    for (let x = Math.ceil((mid - half) / step) * step; x < mid + half; x += step) for (let y = Math.ceil((y0 - PX * 0.62) / step) * step; y < y0 + PX * 0.62; y += step) {
      const k = (Math.round(y) * W + Math.round(x)) * 4;
      if (data[k + 3] > 127 && data[k] === i + 1) mine.push([(x - W / 2) / PX, (H / 2 - y) / PX]);
    }
    return mine;
  });
  const all = Math.max(1, dots.reduce((sum, d) => sum + d.length, 0));
  let past = 0;
  const ranges = keep?.ranges ?? dots.map((d): [number, number] => { const from = Math.floor((past / all) * n); past += d.length; return [from, Math.floor((past / all) * n)]; });
  const roll = dice(7), size = step / PX;
  dots.forEach((mine, i) => {
    const [from, to] = ranges[i], many = to - from, tint = sheet.pieces[i].tint;
    for (let k = 0; k < many && mine.length; k++) {
      const j = Math.floor((k / many) * mine.length), deep = k - Math.ceil((j * many) / mine.length), [x, y] = mine[j];
      put(out, from + k, [x, y, -deep * size * 1.6], tint.map((v) => v * (deep > 0 ? 0.62 : 1)) as Rgb, size * 1.12, wait(x / sheet.w + 0.5, y, roll()));
    }
  });
  return { pose: out, ranges, step };
}

/** The same sentence with its private details swapped for placeholders: every other word keeps its place and its beads. */
export function follow(was: Sheet, beads: Lettering, masked: string, tint: (word: string) => Rgb): { sheet: Sheet; keep: Lettering } {
  const old = was.pieces.map((q) => q.text), next = masked.split(/\s+/), rows = new Map<number, { text: string; range: [number, number] }[]>();
  let i = 0, j = 0;
  while (j < next.length) {
    const y = was.pieces[Math.min(i, old.length - 1)].y, row = rows.get(y) ?? [];
    rows.set(y, row);
    if (old[i] === next[j]) { row.push({ text: next[j], range: beads.ranges[i] }); i++; j++; continue; }
    const start = j;
    while (j < next.length - 1 && !next[j].includes(']')) j++;
    j++;
    let end = Math.min(i + 1, old.length);
    while (end < old.length && old[end] !== next[j]) end++;
    const from = beads.ranges[Math.min(i, old.length - 1)][0], to = beads.ranges[end - 1][1], many = j - start;
    for (let k = 0; k < many; k++) row.push({ text: next[start + k], range: [Math.floor(mix(from, to, k / many)), Math.floor(mix(from, to, (k + 1) / many))] });
    i = end;
  }
  const space = widthOf(' ', 800), pieces: Piece[] = [], ranges: [number, number][] = [];
  let w = 0;
  rows.forEach((row, y) => {
    const wide = row.map((x) => widthOf(x.text, 800)), total = wide.reduce((sum, x) => sum + x + space, -space);
    let x = -total / 2;
    row.forEach((q, k) => { pieces.push({ text: q.text, x: x + wide[k] / 2, y, tint: tint(q.text) }); ranges.push(q.range); x += wide[k] + space; });
    w = Math.max(w, total);
  });
  return { sheet: { pieces, w, h: was.h }, keep: { ...beads, ranges } };
}

/** A point on the outside of a heart, and the direction it faces. Every part of the skin gets its fair share. */
export function heartPoint(roll: () => number): { at: V3; out: V3 } {
  const f = (x: number, z: number, y: number) => (x * x + 2.25 * y * y + z * z - 1) ** 3 - x * x * z ** 3 - 0.1125 * y * y * z ** 3;
  for (;;) {
    const u = roll() * 2 - 1, a = roll() * Math.PI * 2, s = Math.sqrt(1 - u * u), d: V3 = [s * Math.cos(a), u, s * Math.sin(a)];
    let lo = 0, hi = 2;
    for (let k = 0; k < 18; k++) { const r = (lo + hi) / 2; if (f(d[0] * r, d[1] * r, d[2] * r) < 0) lo = r; else hi = r; }
    const at = d.map((v) => v * lo) as V3, h = 0.004, [x, y, z] = at;
    const n: V3 = [f(x + h, y, z) - f(x - h, y, z), f(x, y + h, z) - f(x, y - h, z), f(x, y, z + h) - f(x, y, z - h)], long = Math.hypot(...n) || 1, out = n.map((v) => v / long) as V3;
    const facing = Math.max(0.12, Math.abs(out[0] * d[0] + out[1] * d[1] + out[2] * d[2]));
    if (roll() * 7 < (lo * lo) / facing) return { at, out };
  }
}

/** One trace of a heartbeat, for x from 0 to 1. */
export function beatLine(x: number) {
  const knots: [number, number][] = [[0, 0], [0.3, 0], [0.36, 0.1], [0.42, 0], [0.46, -0.12], [0.5, 1], [0.55, -0.42], [0.59, 0], [0.7, 0], [0.76, 0.16], [0.83, 0], [1, 0]];
  const k = Math.max(1, knots.findIndex((q) => q[0] >= x)), [x0, y0] = knots[k - 1], [x1, y1] = knots[k];
  return mix(y0, y1, (x - x0) / (x1 - x0));
}

export const spoke = (i: number) => Math.PI / 2 - (i / SUBJECTS.length) * Math.PI * 2;
/** Even a zero has a short petal, so that every meaning is a whole flower. */
export const petal = (v: number) => 0.34 + v * 0.86;
export interface Bloom { at: V3; /** From the middle (0) to the tip (1). */ far: number; /** From one edge (-1) to the other (1). */ side: number; heart: boolean }
function onPetal(i: number, v: number, t: number, side: number, lift: number): Bloom {
  const len = petal(v), fat = (0.115 + v * 0.12) * Math.sin(Math.PI * Math.min(1, t) ** 1.45) ** 0.75, e = spoke(i), x = side * fat;
  // cupped like a real petal, and folded a little along the middle
  return { at: [Math.cos(e) * t * len - Math.sin(e) * x, Math.sin(e) * t * len + Math.cos(e) * x, 0.42 * (t * len) ** 2 - 0.05 + Math.abs(side) * fat * 0.35 + lift], far: t, side, heart: false };
}
/** The shape of a meaning: a flower with one petal for each subject, as long as its number. */
export function bloom(v: number[], roll: () => number): Bloom {
  if (roll() < 0.07) { const u = roll(), a = roll() * Math.PI * 2, r = 0.11 * Math.sqrt(u); return { at: [Math.cos(a) * r, Math.sin(a) * r, 0.09 * (1 - u) + 0.02], far: 0, side: 0, heart: true }; }
  const area = v.map((x) => petal(x) * (0.115 + x * 0.12)), total = area.reduce((s, x) => s + x, 0);
  let pick = roll() * total, i = 0;
  while (i < v.length - 1 && pick > area[i]) pick -= area[i++];
  return onPetal(i, v[i], 0.06 + 0.94 * roll() ** 0.75, (roll() * 2 - 1), (roll() - 0.5) * 0.02);
}
/** Only the edges of the petals that count. */
export function outline(v: number[], roll: () => number): V3 {
  const long = v.map((x, i) => [x, i]).filter(([x]) => x > 0.005), [x, i] = long[Math.floor(roll() * long.length)] ?? [0, 0];
  return onPetal(i, x, 0.1 + 0.9 * Math.sin(roll() * Math.PI / 2), roll() < 0.5 ? -1.12 : 1.12, 0.06).at;
}
