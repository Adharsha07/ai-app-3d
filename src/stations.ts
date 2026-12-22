import {
  BoxGeometry, CatmullRomCurve3, Color, CylinderGeometry, Group, InstancedMesh, LineBasicMaterial, LineSegments, EdgesGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, Quaternion, SphereGeometry, TubeGeometry, Vector3, type Object3D,
} from 'three';
import { at, block, clamp, easeOut, grow, matt, MONO, note, paper, pop, smooth, solid, tag, TONES, widthOf, wrap, write, type Tone } from './blocks';
import { FALLBACK, SUBJECTS, URGENT_REPLY } from './help';
import { CONTEXT, PLACES, type Trace } from './trace';

/**
 * One station per step. Each is built from the values of the question and moves with `act`, given the seconds since the
 * question arrived. A station is about 460 units wide and 340 high, and stands on the floor around x = 0.
 */
export interface Station { group: Group; act: (s: number) => void; /** Seconds until everything has happened. */ len: number }

const white = (more = {}) => matt('#ffffff', more);
const show = (text: string) => text.replace(/\n/g, '↵');

/** The window of the app, with the question and as much of the answer as has arrived. */
function appWindow(t: Trace, whole = false) {
  const W = 430;
  const asked = wrap(t.question, 320, 19, undefined, 500), answered = wrap(t.answer, 372, 19, undefined, 500);
  const H = whole ? Math.max(290, 160 + (asked.length + answered.length) * 24.4) : 290;
  const sheet = paper(W, H);
  const g = block(sheet, 'rule', 18);
  const draw = (question: number, letters: number, sent: boolean) => sheet.redraw((c) => {
    c.fillStyle = '#f7faf9'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#10303b'; c.fillRect(0, 0, W, 40);
    write(c, ['Riverside Clinic · Help'], 16, 27, 18, '#fff');
    if (question > 0) {
      const w = Math.max(...asked.map((l) => widthOf(l, 19, undefined, 500))) + 28, h = asked.length * 24.4 + 18;
      c.globalAlpha = question;
      c.fillStyle = TONES.you.side; c.beginPath(); c.roundRect(W - w - 14, 54, w, h, 14); c.fill();
      c.fillStyle = TONES.you.face; c.beginPath(); c.roundRect(W - w - 12, 56, w - 4, h - 4, 12); c.fill();
      write(c, asked, W - w, 80, 19, TONES.you.ink, { weight: 500 });
      c.globalAlpha = 1;
    }
    if (letters > 0) {
      let left = letters;
      const lines = answered.map((l) => { const part = l.slice(0, Math.max(0, left)); left -= l.length + 1; return part; }).filter(Boolean);
      const y = 66 + asked.length * 24.4 + 22, h = answered.length * 24.4 + 18;
      c.fillStyle = TONES.model.side; c.beginPath(); c.roundRect(14, y, 402, h, 14); c.fill();
      c.fillStyle = TONES.model.face; c.beginPath(); c.roundRect(16, y + 2, 398, h - 4, 12); c.fill();
      write(c, lines, 30, y + 26, 19, TONES.model.ink, { weight: 500 });
      if (sent && t.source) { c.fillStyle = TONES.page.side; const s = `Source: ${t.source.title}`; const w = widthOf(s, 15) + 20; c.beginPath(); c.roundRect(14, y + h + 7, w, 25, 12); c.fill(); write(c, [s], 24, y + h + 25, 15, '#fff'); }
    }
  });
  return { g, draw, H };
}

/** 1: the app packs the question into a request. */
function request(t: Trace): Station {
  const group = new Group();
  const app = appWindow(t);
  group.add(at(app.g, 0, 180, -30));
  const json = ['POST /chat', '{', ...wrap(`"message": "${t.question}",`, 270, 15, MONO, 500).map((l) => `  ${l}`), '  "session": "s-4821",', '  "stream": true', '}'];
  const sheet = paper(310, json.length * 20 + 18, (c) => { c.fillStyle = '#10303b'; c.fillRect(0, 0, 310, 400); write(c, json, 14, 25, 15, '#ffe4db', { font: MONO, weight: 500, gap: 20 / 15 }); });
  const packet = block(sheet, 'you', 14);
  group.add(packet);
  let was = '';
  return {
    group, len: 3,
    act(s) {
      const k = clamp((s - 0.3) / 0.4), key = k.toFixed(2);
      if (key !== was) { app.draw(k, 0, false); was = key; }
      const p = pop(s, 1.2, 0.7);
      grow(packet, p);
      packet.position.set(46, 74 + p * sheet.h * 0.22, 40 + p * 26);
    },
  };
}

/** 2: four checks before anything clever happens. An emergency goes no further. */
function gateway(t: Trace): Station {
  const group = new Group();
  const checks: [string, string, Tone, string][] = [
    ['Signed in?', 'Yes', 'ok', '#48d597'], ['Too often?', 'No', 'ok', '#48d597'],
    ['Urgent?', t.urgent ? 'Yes' : 'No', t.urgent ? 'alarm' : 'ok', t.urgent ? '#ff3b3b' : '#48d597'],
    ['Private?', t.hidden.length ? `${t.hidden.length} hidden` : 'No', t.hidden.length ? 'stop' : 'ok', t.hidden.length ? '#ffb020' : '#48d597'],
  ];
  const packet = solid(34, 28, 34, matt(TONES.you.side, { emissive: '#ff4a22', emissiveIntensity: 0.25 }), 8);
  group.add(packet);
  const gates = checks.map(([name, result, tone, color], i) => {
    const x = (i - 1.5) * 116, g = at(new Group(), x, 0);
    for (const e of [-1, 1]) g.add(at(solid(11, 150, 26, white()), e * 42, 75));
    g.add(at(solid(108, 38, 30, matt('#22333b'), 8), 0, 162));
    const lamp = matt('#8fa3ad', { emissive: '#8fa3ad', emissiveIntensity: 0.3 });
    g.add(at(solid(78, 8, 4, lamp, 2), 0, 150, 17));
    g.add(at(note(name, 'plain', { size: 18, fit: true, pad: 7, d: 6, width: 160 }), 0, 212));
    const answer = at(note(result, tone, { size: 19, fit: true, pad: 7, d: 8, width: 160 }), 0, 176, 26);
    g.add(answer);
    group.add(g);
    return { x, lamp, answer, color: new Color(color) };
  });
  // an emergency stops in the third gate
  const end = t.urgent ? gates[2].x : 250;
  const passed = at(note(t.urgent ? URGENT_REPLY : t.masked, t.urgent ? 'alarm' : 'you', { width: 420, size: 20 }), 0, 0, 0);
  group.add(passed);
  const high = (passed.userData.size as { h: number }).h;
  passed.position.set(0, 256 + high / 2, 0);
  const grey = new Color('#8fa3ad');
  return {
    group, len: 4.6,
    act(s) {
      const x = Math.min(end, -250 + 500 * clamp((s - 0.2) / 3.6));
      packet.position.set(x, 22 + Math.abs(Math.sin(s * 5)) * (s < 3.8 ? 5 : 0), 0);
      packet.visible = x < 249;
      if (x === end) packet.position.y = 22;
      gates.forEach((g) => {
        const k = clamp((x - g.x + 20) / 34);
        g.lamp.color.copy(grey).lerp(g.color, k); g.lamp.emissive.copy(g.lamp.color); g.lamp.emissiveIntensity = 0.3 + k * 0.7;
        grow(g.answer, k <= 0 ? 0 : pop(k, 0, 1));
      });
      grow(passed, pop(s, 3.5));
    },
  };
}

/** 3: the text falls apart into tokens, each with its number. */
function tokens(t: Trace): Station {
  const group = new Group();
  const all = t.tokens.slice(0, 28);
  const top = note(t.masked, 'you', { width: 420, size: 20 });
  const high = (top.userData.size as { h: number }).h;
  group.add(top);
  let x = 0, row = 0;
  const rows: { o: Group; x: number; w: number }[][] = [[]];
  for (const token of all) {
    const o = note(show(token.text.trim() || '␣'), 'you', { size: 23, sub: String(token.id), fit: true, pad: 8, width: 420 });
    const { w } = o.userData.size as { w: number };
    if (x + w > 450 && rows[row].length) { row++; rows.push([]); x = 0; }
    rows[row].push({ o, x, w });
    x += w + 8;
  }
  const step = Math.min(76, 220 / rows.length);
  const small = Math.min(1, step / 66);
  const tiles = rows.flatMap((r, j) => {
    const wide = r[r.length - 1].x + r[r.length - 1].w;
    return r.map(({ o, x: left, w }) => { group.add(o); return { o, x: (left + w / 2 - wide / 2) * small, y: 36 * small + 6 + (rows.length - 1 - j) * step }; });
  });
  const roof = Math.max(210, rows.length * step + 50) + high / 2;
  top.position.set(0, roof, 0);
  return {
    group, len: 1.4 + all.length * 0.11,
    act(s) {
      tiles.forEach(({ o, x: tx, y }, i) => {
        const k = clamp((s - 0.5 - i * 0.11) / 0.55), e = easeOut(k);
        o.visible = k > 0;
        const bounce = k < 1 ? 0 : Math.max(0, Math.sin((s - 1.05 - i * 0.11) * 9)) * Math.exp(-(s - 1.05 - i * 0.11) * 5) * 7;
        o.position.set(tx, roof + (y - roof) * e * e + bounce, 24 * Math.sin(k * Math.PI));
        o.rotation.x = (1 - e) * -1.2;
        o.scale.setScalar(small * (0.4 + 0.6 * e));
      });
    },
  };
}

/** 4: the meaning of the question as a list of numbers. */
function numbers(t: Trace): Station {
  const group = new Group();
  group.add(at(note(t.masked, 'you', { width: 420, size: 18 }), 0, 316, -10));
  const base = solid(456, 62, 60, white());
  group.add(at(base, 0, 31, -4));
  const bars = t.vector.map((v, i) => {
    const x = (i - 3.5) * 55;
    const bar = solid(36, 1, 36, matt(v > 0.005 ? TONES.you.side : '#c3d1d2'), 0.1);
    group.add(bar);
    group.add(at(tag(SUBJECTS[i], 17, '#10303b', 'rgba(255,255,255,0)'), x, i % 2 ? 19 : 44, 34));
    const value = tag(v.toFixed(2), 18, v > 0.005 ? TONES.you.ink : '#48626c');
    group.add(value);
    return { x, bar, v, value };
  });
  return {
    group, len: 2.6,
    act(s) {
      bars.forEach(({ x, bar, v, value }, i) => {
        const h = 4 + v * 165 * easeOut((s - 0.5 - i * 0.12) / 0.9);
        bar.scale.y = h;
        bar.position.set(x, 62 + h / 2, -4);
        value.position.set(x, 80 + h, 10);
        value.visible = s > 0.5 + i * 0.12;
      });
    },
  };
}

/** Every subject is a corner of a cube, and a list of numbers is a place between them. */
const CORNERS = SUBJECTS.map((_, i) => new Vector3(i & 1 ? 1 : -1, i & 4 ? -1 : 1, i & 2 ? 1 : -1));
export function place(vector: number[], out = new Vector3()) {
  const sum = vector.reduce((a, b) => a + b, 0);
  out.set(0, 0, 0);
  if (sum) vector.forEach((v, i) => out.addScaledVector(CORNERS[i], v / sum));
  return out;
}

/** 5: the pages that mean something similar are close by. */
function search(t: Trace): Station {
  const group = new Group();
  const R = 80;
  const cube = at(new Group(), -88, 176, 0);
  group.add(cube);
  cube.add(new LineSegments(new EdgesGeometry(new BoxGeometry(R * 2, R * 2, R * 2)), new LineBasicMaterial({ color: '#8fa9ae' })));
  CORNERS.forEach((c, i) => cube.add(at(tag(SUBJECTS[i], 15, '#22333b'), c.x * R * 1.06, c.y * R * 1.17, c.z * R * 1.06)));
  const used = t.hits.filter((h) => h.used);
  const spot = (vector: number[], i: number) => place(vector).multiplyScalar(R * 0.86).add(new Vector3(Math.sin(i * 2.4) * 9, Math.cos(i * 1.7) * 9, Math.sin(i * 4.1) * 9));
  const ball = new SphereGeometry(7, 20, 14);
  const pages = PLACES.map(({ page, vector }, i) => {
    const rank = used.findIndex((h) => h.page.id === page.id);
    const o = new Mesh(ball, matt('#8fb3b5'));
    o.position.copy(spot(vector, i));
    o.castShadow = true;
    cube.add(o);
    return { o, rank };
  });
  const goal = place(t.vector).multiplyScalar(R * 0.86);
  const you = new Mesh(new SphereGeometry(11, 24, 18), matt(TONES.you.side, { emissive: '#ff4a22', emissiveIntensity: 0.35 }));
  cube.add(you);
  const teal = new Color(TONES.page.side), pale = new Color('#8fb3b5');
  const lines = used.map((_, k) => {
    const to = pages.find((p) => p.rank === k)!.o.position;
    const line = new Mesh(new CylinderGeometry(2, 2, 1, 8), new MeshBasicMaterial({ color: TONES.you.side }));
    line.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(goal).normalize());
    cube.add(line);
    return { line, to };
  });
  const list = used.length
    ? used.map((h, i) => at(note(h.page.title, 'page', { width: 160, size: 18, sub: `score ${h.score.toFixed(2)}` }), 144, 268 - i * 84, 20))
    : [at(note('No page is close enough', 'stop', { width: 160, size: 20, sub: `best: ${t.hits[0].score.toFixed(2)}` }), 144, 200, 20)];
  list.forEach((o) => group.add(o));
  return {
    group, len: 4.4,
    act(s) {
      cube.rotation.y = -0.5 + Math.sin(s * 0.32) * 0.32;
      const k = easeOut((s - 0.4) / 1.3);
      you.position.set(goal.x, goal.y + (1 - k) * 190, goal.z);
      grow(you, pop(s, 0.3));
      lines.forEach(({ line, to }, i) => {
        const g = smooth((s - 1.8 - i * 0.35) / 0.5);
        line.visible = g > 0;
        line.scale.y = Math.max(0.01, goal.distanceTo(to) * g);
        line.position.copy(goal).lerp(to, g / 2);
      });
      pages.forEach(({ o, rank }) => {
        const g = rank < 0 ? 0 : smooth((s - 2.1 - rank * 0.35) / 0.3);
        (o.material as MeshStandardMaterial).color.copy(pale).lerp(teal, g);
        o.scale.setScalar(1 + g * 0.45);
      });
      list.forEach((o, i) => grow(o, pop(s, 2.2 + i * 0.35)));
    },
  };
}

const toneOf = { rules: 'rule', page: 'page', question: 'you' } as const satisfies Record<string, Tone>;

/** 6: everything the model will read, in one stack. */
function prompt(t: Trace): Station {
  const group = new Group();
  const n = t.parts.length, H = 47, step = H + 11, top = 26 + n * step;
  group.add(at(new LineSegments(new EdgesGeometry(new BoxGeometry(452, top, 90)), new LineBasicMaterial({ color: TONES.model.side })), 0, top / 2 + 4));
  const label = at(note(`${t.tokensIn} of ${CONTEXT.toLocaleString('en')} tokens used`, 'model', { width: 420, size: 20, fit: true, pad: 8 }), 0, top + 36);
  group.add(label);
  const slabs = t.parts.map((p, i) => {
    const tone = toneOf[p.kind], ink = TONES[tone].ink;
    const count = `${p.tokens.length} tokens`;
    const first = wrap(p.text, 396, 15, undefined, 500);
    const o = block(paper(416, H, (c) => {
      c.fillStyle = TONES[tone].face; c.fillRect(0, 0, 416, H);
      write(c, [p.title], 11, 21, 19, ink);
      write(c, [count], 405, 20, 15, ink, { align: 'right', font: MONO, weight: 500 });
      write(c, [first[0] + (first.length > 1 ? ' …' : '')], 11, 41, 15, ink, { weight: 500 });
    }), tone, 40);
    group.add(o);
    return { o, y: 4 + top - 14 - H / 2 - i * step };
  });
  return {
    group, len: 1.6 + n * 0.45,
    act(s) {
      slabs.forEach(({ o, y }, i) => { const k = easeOut((s - 0.4 - i * 0.45) / 0.7); o.visible = k > 0; o.position.set((1 - k) * (i % 2 ? 330 : -330), y + (1 - k) * 60, (1 - k) * 90); o.rotation.y = (1 - k) * (i % 2 ? -0.8 : 0.8); });
      grow(label, pop(s, 0.6 + n * 0.45));
    },
  };
}

/** 7: all tokens rise through the layers of the model at the same time. */
function model(t: Trace): Station {
  const group = new Group();
  const all = t.parts.flatMap((p) => p.tokens.map(() => ({ tone: toneOf[p.kind] })));
  const cols = 24, gap = 17.5, rows = Math.ceil(all.length / cols);
  const spot = (i: number) => new Vector3(((i % cols) - (cols - 1) / 2) * gap, 12, (Math.floor(i / cols) - (rows - 1) / 2) * gap);
  const cubes = new InstancedMesh(new BoxGeometry(13, 13, 13), matt('#ffffff'), all.length);
  const beams = new InstancedMesh(new BoxGeometry(2, 1, 2), new MeshBasicMaterial({ transparent: true, opacity: 0.38, depthWrite: false }), all.length);
  const m = new Matrix4(), q = new Quaternion();
  all.forEach((a, i) => { cubes.setMatrixAt(i, m.makeTranslation(spot(i))); cubes.setColorAt(i, new Color(TONES[a.tone].side)); beams.setColorAt(i, new Color(TONES[a.tone].side)); });
  cubes.castShadow = true;
  beams.frustumCulled = false;
  group.add(cubes, beams);
  const LAYERS = 6, low = 78, high = 34;
  const layers = Array.from({ length: LAYERS }, (_, i) => {
    const glass = matt('#8d74d8', { transparent: true, opacity: 0.3, roughness: 0.1, emissive: TONES.model.side, emissiveIntensity: 0, depthWrite: false });
    const o = at(solid(cols * gap + 22, 9, rows * gap + 34, glass, 4), 0, low + i * high);
    o.castShadow = false;
    group.add(o);
    return glass;
  });
  const roof = low + LAYERS * high;
  const out = new Mesh(new SphereGeometry(15, 28, 20), matt(TONES.model.side, { emissive: TONES.model.side, emissiveIntensity: 0.5 }));
  group.add(at(out, 0, roof + 16));
  // the last token looks back at the words that decide what comes next
  const start = t.parts.map((_, i) => t.parts.slice(0, i).reduce((n, x) => n + x.tokens.length, 0));
  const back = t.turns.slice(0, 5).flatMap((turn) => (turn.from ? [start[turn.from.part] + turn.from.at] : []));
  const end = spot(all.length - 1);
  const arcs = back.map((i) => {
    const to = spot(i), mid = end.clone().lerp(to, 0.5).setY(20 + Math.min(44, end.distanceTo(to) * 0.3));
    const o = new Mesh(new TubeGeometry(new CatmullRomCurve3([end.clone().setY(20), mid, to.clone().setY(20)]), 24, 1.6, 6), new MeshBasicMaterial({ color: TONES.you.side }));
    group.add(o);
    return o;
  });
  const label = at(note('The next word', 'model', { size: 20, fit: true, pad: 8, width: 300 }), 0, roof + 62);
  group.add(label);
  return {
    group, len: 5,
    act(s) {
      const climb = s < 0.6 ? 0 : s > 90 ? 1 : ((s - 0.6) / 2.6);
      const level = Math.min(1, climb) * (roof - 18);
      for (let i = 0; i < all.length; i++) {
        const p = spot(i), wave = clamp(level - (i % cols) * 0.8);
        const h = Math.max(0.01, level * (wave > 0 ? 1 : 0));
        beams.setMatrixAt(i, m.compose(new Vector3(p.x, 18 + h / 2, p.z), q, new Vector3(1, h, 1)));
      }
      beams.instanceMatrix.needsUpdate = true;
      layers.forEach((g, i) => { const d = level - (low + i * high - 18); g.emissiveIntensity = d < 0 ? 0 : 0.12 + Math.exp(-d / 26) * 0.9; });
      arcs.forEach((o, i) => { o.visible = s > 1 + i * 0.25; });
      grow(out, pop(s, 3.2));
      grow(label, pop(s, 3.5));
    },
  };
}

/** 8: the model picks one token, adds it to the text and starts again. */
function nextWord(t: Trace): Station {
  const group = new Group();
  const turns = t.turns, SLOW = 3, slow = 1.5, fast = 0.28;
  const startOf = (i: number) => 0.4 + Math.min(i, SLOW) * slow + Math.max(0, i - SLOW) * fast;
  const len = startOf(turns.length) + 0.4;
  const said = paper(430, 96), plate = block(said, 'model', 14);
  group.add(at(plate, 0, 290, -10));
  group.add(at(solid(452, 10, 80, white()), 0, 5));
  const cols = [0, 1, 2, 3].map((i) => {
    const x = (i - 1.5) * 112;
    const bar = solid(64, 1, 44, matt(i ? '#b9a9e6' : TONES.model.side), 0.1);
    const name = paper(100, 34), label = new Mesh(new PlaneGeometry(100, 34), new MeshBasicMaterial({ map: name.map, toneMapped: false, transparent: true }));
    const pct = paper(80, 28), share = new Mesh(new PlaneGeometry(80, 28), new MeshBasicMaterial({ map: pct.map, toneMapped: false, transparent: true }));
    group.add(bar, at(label, x, 22, 46), share);
    return { x, bar, name, pct, share, h: 0 };
  });
  let shown = -2;
  return {
    group, len,
    act(s) {
      let i = -1;
      while (i + 1 < turns.length && s >= startOf(i + 1)) i++;
      const turn = turns[Math.max(0, i)], t0 = startOf(Math.max(0, i)), long = i < SLOW ? slow : fast;
      const chosen = i >= 0 && s - t0 > long * 0.62;
      const key = i * 2 + (chosen ? 1 : 0);
      if (key !== shown) {
        shown = key;
        const words = turns.slice(0, Math.max(0, i)).map((x) => x.token.text).join('');
        const add = chosen && turn.token.text !== '(end)' ? turn.token.text : '';
        said.redraw((c) => {
          c.fillStyle = TONES.model.face; c.fillRect(0, 0, 430, 96);
          const lines = wrap(`${words}${add}` || ' ', 404, 20).slice(-3);
          write(c, lines, 12, 27, 20, TONES.model.ink);
          if (turn.token.text !== '(end)' || !chosen) { c.fillStyle = TONES.you.side; c.fillRect(14 + widthOf(lines[lines.length - 1], 20), 11 + (lines.length - 1) * 25.6, 3, 20); }
        });
        cols.forEach((col, k) => {
          const choice = turn.choices[k];
          const tone = k === 0 && chosen ? 'model' : 'plain';
          col.name.redraw((c) => { c.fillStyle = tone === 'model' ? TONES.model.side : '#fff'; c.beginPath(); c.roundRect(0, 0, 100, 34, 8); c.fill(); const text = choice ? show(choice.text.trim() || '␣') : ''; write(c, [text], 50, 24, Math.min(21, (21 * 90) / Math.max(1, widthOf(text, 21))), tone === 'model' ? '#fff' : '#10303b', { align: 'center' }); });
          const p = choice ? choice.p * 100 : 0;
          col.pct.redraw((c) => { if (choice) write(c, [p < 1 ? '<1%' : `${Math.round(p)}%`], 40, 21, 21, '#35227a', { align: 'center' }); });
        });
      }
      cols.forEach((col, k) => {
        const want = 4 + (turn.choices[k]?.p ?? 0) * 170;
        const before = 4 + (i > 0 ? turns[i - 1].choices[k]?.p ?? 0 : 0) * 170;
        const h = i < 0 ? 4 : before + (want - before) * easeOut((s - t0) / (long * 0.5));
        col.bar.scale.y = h; col.bar.position.set(col.x, 10 + h / 2, 0);
        col.share.position.set(col.x, Math.max(54, 26 + h), h < 28 ? 48 : 24);
      });
    },
  };
}

/** 9: each sentence of the answer is compared with the page it came from. */
function check(t: Trace): Station {
  const group = new Group();
  const claims = t.claims.slice(0, 3);
  let y = 300;
  const rows = claims.map((c) => {
    const o = note(c.text, 'model', { width: 340, size: 19 });
    const { h } = o.userData.size as { h: number };
    at(o, -50, y - h / 2, 0);
    const good = !t.source || c.share >= 0.8;
    const mark = at(note(t.source ? `${Math.round(c.share * 100)}% found` : 'Fixed text', good ? 'ok' : 'stop', { size: 17, fit: true, pad: 7, width: 140, d: 12 }), 176, y - h / 2, 14);
    group.add(o, mark);
    const mid = y - h / 2;
    y -= h + 10;
    return { mark, mid };
  });
  const page = note(t.source ? t.source.text : FALLBACK, t.source ? 'page' : 'rule', { width: 430, size: 18, sub: t.source ? `Page: ${t.source.title}` : 'From the rules' });
  const { h } = page.userData.size as { h: number };
  group.add(at(page, 0, h / 2 + 8, 30));
  const beam = new Mesh(new BoxGeometry(450, 4, 60), new MeshBasicMaterial({ color: '#48d597', transparent: true, opacity: 0.6 }));
  group.add(beam);
  return {
    group, len: 3.6,
    act(s) {
      const k = clamp((s - 0.5) / 2.2);
      beam.visible = k > 0 && k < 1;
      beam.position.set(0, 316 - k * 306, 12);
      rows.forEach(({ mark, mid }) => grow(mark, pop(s, 0.5 + ((316 - mid) / 306) * 2.2)));
    },
  };
}

/** 10: the answer appears word by word, and the app writes down what happened. */
function answer(t: Trace): Station {
  const group = new Group();
  const app = appWindow(t, true);
  group.add(at(app.g, 0, 61 + app.H / 2, -20));
  const log = note(`in ${t.tokensIn} · out ${t.tokensOut} · pages ${t.parts.length - 2} · check ${t.passed ? 'passed' : 'failed'}`, 'plain', { width: 430, size: 15, font: MONO, weight: 500 });
  group.add(at(log, 0, 26, 40));
  const say = 2.6;
  let was = -1;
  return {
    group, len: say + 1.4,
    act(s) {
      const n = Math.floor(t.answer.length * clamp((s - 0.4) / say)) + (s > say + 0.5 ? 1 : 0);
      if (n !== was) { app.draw(1, n, s > say + 0.5); was = n; }
      grow(log, pop(s, say + 0.7));
    },
  };
}

export const BUILD = [request, gateway, tokens, numbers, search, prompt, model, nextWord, check, answer];

/** Give back the memory of everything in here. */
export const free = (o: Object3D) => o.traverse((c) => {
  const m = c as Mesh;
  m.geometry?.dispose();
  for (const x of [m.material ?? []].flat()) { (x as MeshBasicMaterial).map?.dispose(); x.dispose(); }
});
