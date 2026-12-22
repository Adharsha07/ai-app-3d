import { SUBJECTS } from './help';

/** Shapes and lettering made of beads. Lengths are in ems: 1 is the height of a line of small text. */
export type V3 = [number, number, number];
export type Rgb = [number, number, number];
export const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const blend = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => mix(v, b[i], t)) as Rgb;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** One pose of all the beads. `wait` (0 to 1) says how late a bead leaves for this pose. */
export interface Pose { at: Float32Array; tint: Uint8Array; size: Float32Array; wait: Float32Array }
export const pose = (n: number): Pose => ({ at: new Float32Array(n * 3), tint: new Uint8Array(n * 4).fill(255), size: new Float32Array(n), wait: new Float32Array(n) });
export function put(p: Pose, i: number, at: V3, tint: Rgb, size: number, wait = 0) {
  p.at.set(at, i * 3); p.tint.set(tint, i * 4); p.size[i] = size; p.wait[i] = clamp(wait);
}
/** Two groups of beads as one. */
export function join(a: Pose, b: Pose): Pose {
  const n = a.size.length, out = pose(n + b.size.length);
  for (const k of ['at', 'tint', 'size', 'wait'] as const) { out[k].set(a[k]); out[k].set(b[k], (a[k].length / n) * n); }
  return out;
}

/** The same numbers every time, so that a scene looks the same on every visit. */
export function dice(seed: number) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Fills a square evenly, without clumps or gaps, however many points are asked for. */
const even = (i: number): [number, number] => [(0.5 + i * 0.7548776662466927) % 1, (0.5 + i * 0.5698402909980532) % 1];
/** The turn between two seeds of a sunflower. */
const GOLDEN = 2.399963229728653;
/** How far apart `n` beads lie when they cover this area. */
export const pitch = (area: number, n: number) => Math.sqrt((area / Math.max(1, n)) * 1.1547);

/* ------------------------------------------------ lettering */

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
/** Letters as solid shapes of beads: a honeycomb in front, and the beads that are left over behind it. */
export function letters(sheet: Sheet, n: number, wait: (x: number, y: number, r: number) => number = (_, __, r) => r * 0.6, keep?: Lettering): Lettering {
  const out = pose(n), c = document.createElement('canvas'), W = Math.ceil((sheet.w + 1) * PX), H = Math.ceil((sheet.h + 0.6) * PX);
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.font = `800 ${PX}px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  sheet.pieces.forEach((p, i) => { g.fillStyle = `rgb(${i + 1},255,0)`; g.fillText(p.text, W / 2 + p.x * PX, H / 2 - p.y * PX); });
  const data = g.getImageData(0, 0, W, H).data, full = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && data[(y * W + x) * 4 + 3] > 127;
  let ink = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 127) ink++;
  const step = keep?.step ?? Math.max(1.4, Math.sqrt((ink / (n * 0.58)) * 1.1547)), rise = step * 0.866, r = step * 0.62, reach = Math.ceil(r);
  // a bead near an edge moves in until it touches the edge from the inside, so that the outline of a letter is smooth
  const settle = (x: number, y: number): [number, number] => {
    const cx = Math.round(x), cy = Math.round(y);
    let near = r, ox = 0, oy = 0;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) if (!full(cx + dx, cy + dy)) { const d = Math.hypot(cx + dx - x, cy + dy - y); if (d < near) { near = d; ox = x - cx - dx; oy = y - cy - dy; } }
    if (near >= r || near < 0.01) return [x, y];
    return [x + (ox / near) * (r - near), y + (oy / near) * (r - near)];
  };
  const dots = sheet.pieces.map((p) => {
    const mid = W / 2 + p.x * PX, half = g.measureText(p.text).width / 2 + 2, y0 = H / 2 - p.y * PX, mine: [number, number][] = [];
    for (let k = Math.ceil((mid - half) / rise); k * rise < mid + half; k++) for (let y = Math.ceil((y0 - PX * 0.62) / step) * step + (k % 2 ? step / 2 : 0); y < y0 + PX * 0.62; y += step) {
      const x = k * rise;
      if (full(Math.round(x), Math.round(y))) { const q = settle(x, y); mine.push([(q[0] - W / 2) / PX, (H / 2 - q[1]) / PX]); }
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
      put(out, from + k, [x, y, -deep * size * 1.5], blend(tint, [0, 0, 0], deep > 0 ? 0.34 : 0), size * 1.24, wait(x / sheet.w + 0.5, y, roll()));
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

/* ------------------------------------------------ a heart */

/** The trace of a heartbeat, for x from 0 to 1. */
const TRACE: [number, number][] = [[0, 0], [0.3, 0], [0.36, 0.1], [0.42, 0], [0.46, -0.12], [0.5, 1], [0.55, -0.42], [0.59, 0], [0.7, 0], [0.76, 0.16], [0.83, 0], [1, 0]];
/** How far a point is from the trace, drawn `w` wide and `h` high around the middle. */
export function fromTrace(x: number, y: number, w: number, h: number) {
  let best = 9;
  for (let k = 1; k < TRACE.length; k++) {
    const ax = (TRACE[k - 1][0] - 0.5) * w, ay = TRACE[k - 1][1] * h, bx = (TRACE[k][0] - 0.5) * w, by = TRACE[k][1] * h, dx = bx - ax, dy = by - ay;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return best;
}

const inside = (x: number, z: number, y: number) => (x * x + 2.25 * y * y + z * z - 1) ** 3 - x * x * z ** 3 - 0.1125 * y * y * z ** 3;
/** From the middle straight out to the skin. */
function skin(dx: number, dy: number, dz: number) {
  let lo = 0, hi = 1.6;
  for (let k = 0; k < 15; k++) { const r = (lo + hi) / 2; if (inside(dx * r, dy * r, dz * r) < 0) lo = r; else hi = r; }
  return lo;
}
const facing = (x: number, y: number, z: number): V3 => {
  const h = 0.004, n: V3 = [inside(x + h, y, z) - inside(x - h, y, z), inside(x, y + h, z) - inside(x, y - h, z), inside(x, y, z + h) - inside(x, y, z - h)], long = Math.hypot(...n) || 1;
  return n.map((v) => v / long) as V3;
};
export interface Skin { at: Float32Array; out: Float32Array; apart: number }
const hearts = new Map<number, Skin>();
/** Beads side by side on the outside of a heart, with the direction that each one faces. */
export function heartSkin(n: number): Skin {
  const known = hearts.get(n);
  if (known) return known;
  const roll = dice(3), at = new Float32Array(n * 3), out = new Float32Array(n * 3);
  let made = 0, tries = 0, sum = 0;
  while (made < n) {
    const u = roll() * 2 - 1, a = roll() * Math.PI * 2, s = Math.sqrt(1 - u * u), dx = s * Math.cos(a), dz = s * Math.sin(a), r = skin(dx, u, dz), f = facing(dx * r, u * r, dz * r);
    // every part of the skin gets its fair share
    const share = (r * r) / Math.max(0.12, Math.abs(f[0] * dx + f[1] * u + f[2] * dz));
    tries++; sum += share;
    if (roll() * 6 < share) at.set([dx * r, u * r, dz * r], made++ * 3);
  }
  const apart = pitch((sum / tries) * 4 * Math.PI, n), cell = apart * 1.3, first = new Int32Array(1 << 16), next = new Int32Array(n), push = new Float32Array(n * 3);
  const key = (x: number, y: number, z: number) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 65535, slot = (v: number) => Math.floor(v / cell);
  // neighbours push each other away until they lie like beads in a tray
  for (let round = 0; round < 7; round++) {
    first.fill(-1); push.fill(0);
    for (let i = 0; i < n; i++) { const k = key(slot(at[i * 3]), slot(at[i * 3 + 1]), slot(at[i * 3 + 2])); next[i] = first[k]; first[k] = i; }
    for (let i = 0; i < n; i++) {
      const x = at[i * 3], y = at[i * 3 + 1], z = at[i * 3 + 2], cx = slot(x), cy = slot(y), cz = slot(z);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (let j = first[key(cx + a, cy + b, cz + c)]; j >= 0; j = next[j]) {
        if (j === i) continue;
        const dx = x - at[j * 3], dy = y - at[j * 3 + 1], dz = z - at[j * 3 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d < cell && d > 1e-6) { const f = ((cell - d) / d) * 0.32; push[i * 3] += dx * f; push[i * 3 + 1] += dy * f; push[i * 3 + 2] += dz * f; }
      }
    }
    for (let i = 0; i < n; i++) {
      const x = at[i * 3] + push[i * 3], y = at[i * 3 + 1] + push[i * 3 + 1], z = at[i * 3 + 2] + push[i * 3 + 2], long = Math.hypot(x, y, z) || 1, r = skin(x / long, y / long, z / long) / long;
      at[i * 3] = x * r; at[i * 3 + 1] = y * r; at[i * 3 + 2] = z * r;
    }
  }
  for (let i = 0; i < n; i++) out.set(facing(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]), i * 3);
  const made_ = { at, out, apart };
  hearts.set(n, made_);
  return made_;
}

/* ------------------------------------------------ flowers and leaves */

export const spoke = (i: number) => Math.PI / 2 - (i / SUBJECTS.length) * Math.PI * 2;
/** Even a zero has a short petal, so that every meaning is a whole flower. */
export const petal = (v: number) => 0.34 + v * 0.86;
const breadth = (v: number) => 0.115 + v * 0.12;
const PROFILE = 1.45, EDGE = 0.75, blade = (t: number) => Math.sin(Math.PI * clamp(t) ** PROFILE) ** EDGE;
/** Where along a blade a share of its area lies. */
const along = (() => {
  const steps = 200, sum = [0];
  for (let i = 1; i <= steps; i++) sum.push(sum[i - 1] + blade((i - 0.5) / steps));
  const whole = sum[steps];
  return (share: number) => { let k = 1; while (k < steps && sum[k] / whole < share) k++; return (k - 1 + (share * whole - sum[k - 1]) / (sum[k] - sum[k - 1])) / steps; };
})();
const AREA = 2 * Array.from({ length: 100 }, (_, i) => blade((i + 0.5) / 100)).reduce((s, x) => s + x, 0) / 100;

export interface Bloom { at: V3; /** From the middle (0) to the tip (1). */ far: number; /** From one edge (-1) to the other (1). */ side: number; /** The petal, or -1 for the middle of the flower. */ petal: number }
function onPetal(i: number, v: number, t: number, side: number, lift = 0): Bloom {
  const len = petal(v), fat = breadth(v) * blade(t), e = spoke(i), x = side * fat;
  // cupped like a real petal, and folded a little along the middle
  return { at: [Math.cos(e) * t * len - Math.sin(e) * x, Math.sin(e) * t * len + Math.cos(e) * x, 0.42 * (t * len) ** 2 - 0.05 + Math.abs(side) * fat * 0.4 + (i % 2) * 0.012 + lift], far: t, side, petal: i };
}
/** The shape of a meaning: a flower with one petal for each subject, as long as its number. Also says how far apart its beads are. */
export function flower(v: number[], n: number): { points: Bloom[]; apart: number } {
  const seeds = Math.round(n * 0.09), areas = v.map((x) => petal(x) * breadth(x) * AREA), total = areas.reduce((s, x) => s + x, 0), points: Bloom[] = [];
  for (let k = 0; k < seeds; k++) { const r = 0.125 * Math.sqrt((k + 0.5) / seeds), a = k * GOLDEN; points.push({ at: [Math.cos(a) * r, Math.sin(a) * r, 0.1 - r * r * 4], far: r / 0.125, side: 0, petal: -1 }); }
  let past = 0;
  v.forEach((x, i) => {
    const from = seeds + Math.round((past / total) * (n - seeds)); past += areas[i];
    const many = seeds + Math.round((past / total) * (n - seeds)) - from;
    for (let k = 0; k < many; k++) { const [a, b] = even(k); points.push(onPetal(i, x, along(0.02 + 0.98 * a), b * 2 - 1)); }
  });
  return { points, apart: pitch(total, n - seeds) };
}
/** Only the edges of the petals that count, `share` of the way around them. */
export function outline(v: number[], share: number): V3 {
  const long = v.map((x, i) => [x, i]).filter(([x]) => x > 0.005), whole = long.reduce((s, [x]) => s + petal(x), 0);
  if (!long.length) return [0, 0, 0];
  let left = share * whole, k = 0;
  while (k < long.length - 1 && left > petal(long[k][0])) left -= petal(long[k++][0]);
  const u = (left / petal(long[k][0])) * 2, up = u < 1, t = up ? u : 2 - u;
  return onPetal(long[k][1], long[k][0], 0.12 + 0.875 * t, up ? -1.1 : 1.1, 0.07).at;
}
/** A leaf of this length that points along `angle`, lying in the plane of the picture. */
export function leaf(k: number, length: number, angle: number): { at: V3; far: number; side: number } {
  const [a, b] = even(k), t = along(a), side = b * 2 - 1, x = side * blade(t) * length * 0.24;
  return { at: [Math.cos(angle) * t * length - Math.sin(angle) * x, Math.sin(angle) * t * length + Math.cos(angle) * x, Math.sin(t * Math.PI) * length * 0.16 - Math.abs(side) * length * 0.07], far: t, side };
}
