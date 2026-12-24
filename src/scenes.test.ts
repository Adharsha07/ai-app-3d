import { beforeAll, describe, expect, it } from 'vitest';
import { EXAMPLES } from './help';
import { follow, letters, sentence, type Pose, type Rgb } from './kit';
import { film } from './scenes';
import { STEPS } from './steps';
import { trace } from './trace';

// a canvas that only knows how wide a letter is, and says that every part of the paper has ink
beforeAll(() => {
  const pen = { font: '', fillStyle: '', textAlign: '', textBaseline: '', fillText() {}, measureText: (t: string) => ({ width: t.length * 30 }), getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }) };
  Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => pen }) } });
});
const white = (): Rgb => [255, 255, 255];
const sound = (p: Pose) => (['at', 'size', 'wait'] as const).every((k) => p[k].every(Number.isFinite)) && p.size.every((x) => x >= 0) && p.wait.every((x) => x >= 0 && x <= 1);

describe('the film', () => {
  it.each(EXAMPLES.flatMap((e) => [[e.label, 0.8, e.text], [e.label, 2.3, e.text]] as const))('“%s” in a picture of shape %f has every scene, with sound numbers', (label, shape, text) => {
    const t = trace(text), f = film(t, 1500, shape);
    expect(f.scenes.length).toBe(label === 'Urgent' ? 3 : STEPS.length + 1);
    f.scenes.forEach((s, i) => {
      for (const x of s.frames) { expect(x.pose.size.length, `beads of scene ${i}`).toBe(1500); expect(sound(x.pose), `scene ${i}`).toBe(true); }
      for (const p of [0, 0.4, 1]) {
        const c = s.cam(p);
        expect([...c.look, c.yaw, c.pitch, c.w, c.h, c.fov, c.deep, c.mist, c.haze, c.veil, c.wall, c.dark].every(Number.isFinite), `camera of scene ${i}`).toBe(true);
        if (s.word) f.words.forEach((_, k) => { const w = s.word!(k, p); if (w) expect([...w.at, ...w.right, ...w.up, w.size, w.alpha].every(Number.isFinite), `word ${k} of scene ${i}`).toBe(true); });
        for (const l of s.labels) expect([...l.at, l.show(p)].every(Number.isFinite)).toBe(true);
      }
    });
    if (f.ribbon) for (const k of ['wound', 'bore', 'paper', 'night', 'along'] as const) expect(f.ribbon[k].every(Number.isFinite), k).toBe(true);
  });

  it('never shows a private detail once it is hidden', () => {
    const t = trace('My patient number is 4471-2093, when do I get my scan results?'), f = film(t, 1500, 2);
    expect(JSON.stringify([f.words, f.scenes.slice(2).map((s) => s.labels.map((l) => l.text))])).not.toMatch(/4471|2093/);
    for (const s of STEPS.slice(1)) expect(JSON.stringify([s.plain(t), s.full(t), s.data(t)]), s.id).not.toMatch(/4471|2093/);
  });

  it.each(EXAMPLES.map((e) => [e.label, e.text]))('“%s” stays 3 to 6 seconds on every step, with time to read it', (_label, text) => {
    const t = trace(text);
    film(t, 1500, 2).scenes.slice(1).forEach((s, i) => {
      expect(s.hold, STEPS[i].id).toBeGreaterThanOrEqual(3);
      expect(s.hold, STEPS[i].id).toBeLessThanOrEqual(6);
      // the words are on the screen while the picture changes too
      expect(STEPS[i].plain(t).split(/\s+/).length / (s.hold + 1.6), STEPS[i].id).toBeLessThan(5);
    });
  });

  it('starts with the heart alone', () => expect(film(null, 1500, 1).scenes.length).toBe(1));
});

describe('hiding a private detail in the lettering', () => {
  it.each([
    ['My number is 4471-2093, thanks', 'My number is [PATIENT NO], thanks'],
    ['call +44 20 7946 0958 today', 'call [PHONE] today'],
    ['sam.reed@example.com', '[EMAIL]'],
    ['4471-2093 and 12/04/1986', '[PATIENT NO] and [BIRTH DATE]'],
    ['nothing to hide here', 'nothing to hide here'],
  ])('“%s”', (asked, masked) => {
    const was = sentence(asked, 2, white), beads = letters(was, 900), { sheet, keep } = follow(was, beads, masked, white);
    expect(sheet.pieces.map((p) => p.text).join(' ')).toBe(masked);
    expect(keep.ranges.length).toBe(sheet.pieces.length);
    // every bead is used, once and in order
    let end = 0;
    for (const [from, to] of keep.ranges) { expect(from).toBe(end); expect(to).toBeGreaterThanOrEqual(from); end = to; }
    expect(end).toBe(900);
  });
});
