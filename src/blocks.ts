import {
  BoxGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Sprite, SpriteMaterial, SRGBColorSpace, type Material, type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Every colour says what a piece of data is, in all steps: yours, from the pages, a fixed rule, or made by the model. */
export type Tone = 'you' | 'page' | 'rule' | 'model' | 'ok' | 'stop' | 'alarm' | 'plain';
export const TONES: Record<Tone, { side: string; face: string; ink: string }> = {
  you: { side: '#ff5a36', face: '#ffe4db', ink: '#5e1a08' },
  page: { side: '#0b7f83', face: '#dcf0ef', ink: '#05484b' },
  rule: { side: '#5a727c', face: '#e9eff0', ink: '#22333b' },
  model: { side: '#6b4fbb', face: '#ece6fb', ink: '#35227a' },
  ok: { side: '#217a3c', face: '#dff3e5', ink: '#12502a' },
  stop: { side: '#b36b00', face: '#fff0cc', ink: '#5f3a00' },
  alarm: { side: '#c0262d', face: '#fde4e4', ink: '#6d0f14' },
  plain: { side: '#c3d1d2', face: '#ffffff', ink: '#10303b' },
};
export const SANS = '"Atkinson Hyperlegible Next Variable", system-ui, sans-serif';
export const MONO = '"Atkinson Hyperlegible Mono Variable", ui-monospace, monospace';

export const clamp = (t: number) => Math.min(1, Math.max(0, t));
export const smooth = (t: number) => { const c = clamp(t); return c * c * (3 - 2 * c); };
export const easeOut = (t: number) => 1 - (1 - clamp(t)) ** 3;
/** 0 to 1 with a little overshoot, starting at second `at`. */
export const pop = (s: number, at: number, len = 0.45) => { const t = clamp((s - at) / len); return t <= 0 ? 0 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2; };
export const grow = (o: Object3D, k: number) => { o.visible = k > 0.001; o.scale.setScalar(Math.max(0.001, k)); };

const SHARP = 3;
export interface Paper { c: CanvasRenderingContext2D; w: number; h: number; map: CanvasTexture; redraw(draw: (c: CanvasRenderingContext2D) => void): void }
/** A sheet to write on, measured in units of the scene. */
export function paper(w: number, h: number, draw?: (c: CanvasRenderingContext2D) => void): Paper {
  const el = document.createElement('canvas');
  el.width = Math.ceil(w * SHARP); el.height = Math.ceil(h * SHARP);
  const c = el.getContext('2d')!;
  const map = new CanvasTexture(el);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const p: Paper = {
    c, w, h, map,
    redraw(d) { c.setTransform(SHARP, 0, 0, SHARP, 0, 0); c.clearRect(0, 0, w, h); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; d(c); map.needsUpdate = true; },
  };
  if (draw) p.redraw(draw);
  return p;
}

const ruler = document.createElement('canvas').getContext('2d')!;
export const widthOf = (text: string, size: number, font = SANS, weight = 700) => { ruler.font = `${weight} ${size}px ${font}`; return ruler.measureText(text).width; };
export function wrap(text: string, width: number, size: number, font = SANS, weight = 700): string[] {
  const out: string[] = [];
  for (const word of text.split(' ')) {
    const longer = out.length ? `${out[out.length - 1]} ${word}` : word;
    if (out.length && widthOf(longer, size, font, weight) <= width) out[out.length - 1] = longer; else out.push(word);
  }
  // one word that is longer than the line
  return out.flatMap((l) => { const parts: string[] = []; let rest = l; while (rest.length > 1 && widthOf(rest, size, font, weight) > width) { let n = rest.length; while (n > 1 && widthOf(rest.slice(0, n), size, font, weight) > width) n--; parts.push(rest.slice(0, n)); rest = rest.slice(n); } return [...parts, rest]; });
}
export function write(c: CanvasRenderingContext2D, lines: string[], x: number, y: number, size: number, color: string, { font = SANS, weight = 700, gap = 1.28, align = 'left' as CanvasTextAlign } = {}) {
  c.font = `${weight} ${size}px ${font}`; c.fillStyle = color; c.textAlign = align;
  lines.forEach((l, i) => c.fillText(l, x, y + i * size * gap));
}

export const matt = (color: string, more: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) => new MeshStandardMaterial({ color, roughness: 0.55, ...more });
export const solid = (w: number, h: number, d: number, m: Material, r = 5) => {
  const o = new Mesh(Math.min(w, h, d) < 4 ? new BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), m);
  o.castShadow = o.receiveShadow = true;
  return o;
};
/** A block with something written on its front. */
export function block(sheet: Paper, tone: Tone, d = 16) {
  const g = new Group();
  const m = 5;
  g.add(solid(sheet.w + m * 2, sheet.h + m * 2, d, matt(TONES[tone].side), 7));
  const face = new Mesh(new PlaneGeometry(sheet.w, sheet.h), new MeshBasicMaterial({ map: sheet.map, toneMapped: false }));
  face.position.z = d / 2 + 0.6;
  g.add(face);
  return g;
}
/** A block that only holds a few lines of text. */
export function note(text: string, tone: Tone, { width = 300, size = 20, sub = '', font = SANS, weight = 700, pad = 10, d = 16, fit = false } = {}) {
  const lines = wrap(text, width - pad * 2, size, font, weight);
  const small = size * 0.72;
  const w = fit ? Math.max(...lines.map((l) => widthOf(l, size, font, weight)), sub ? widthOf(sub, small, MONO, 500) : 0) + pad * 2 : width;
  const h = pad * 2 + size * (0.8 + (lines.length - 1) * 1.28) + (sub ? small * 1.5 : 0);
  const t = TONES[tone];
  const g = block(paper(w, h, (c) => {
    c.fillStyle = t.face; c.fillRect(0, 0, w, h);
    write(c, lines, pad, pad + size * 0.76, size, t.ink, { font, weight });
    if (sub) write(c, [sub], pad, h - pad + 1, small, t.ink, { font: MONO, weight: 500 });
  }), tone, d);
  g.userData.size = { w: w + 10, h: h + 10 };
  return g;
}
/** Text in the air that always faces the viewer. */
export function tag(text: string, size: number, color: string, back = 'rgba(255,255,255,0.86)') {
  const w = widthOf(text, size) + size, h = size * 1.5;
  const s = new Sprite(new SpriteMaterial({ map: paper(w, h, (c) => { c.fillStyle = back; c.beginPath(); c.roundRect(0, 0, w, h, h / 2); c.fill(); write(c, [text], w / 2, h * 0.68, size, color, { align: 'center' }); }).map, toneMapped: false, depthWrite: false }));
  s.scale.set(w, h, 1);
  s.renderOrder = 4;
  return s;
}
export const at = <T extends Object3D>(o: T, x: number, y: number, z = 0): T => { o.position.set(x, y, z); return o; };
