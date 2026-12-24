import * as THREE from 'three';
import { clamp, mix, rgb, SANS, smooth, type V3 } from './kit';
import { film, type Cam, type Film, type Scene, type Word } from './scenes';
import type { Trace } from './trace';

export interface Rect { x: number; y: number; w: number; h: number }
/** The film as one line of time. Everything on screen follows from the second it is at, so it can run both ways. */
export interface Projector {
  /** Without a question there is only the first scene. */
  load(t: Trace | null): void;
  play(on: boolean): void;
  /** Stops the heartbeat of the start page. */
  rest(on: boolean): void;
  /** To a step (0 is the start page): it plays that step once, and goes on only if the film is playing. */
  go(step: number): void;
  scrub(share: number): void;
  drag(dx: number, dy: number): void;
  /** `rect` is the part of the screen for the picture. Only the size for the film decides how the scenes are laid out, not that of the start page or beside the details. */
  size(W: number, H: number, rect: Rect, use: 'start' | 'film' | 'beside'): void;
  dispose(): void;
}
export interface Now { step: number; share: number; marks: number[]; ended: boolean }

/** Seconds from one scene to the next. */
const PASS = 1.7;
const ease = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
/** How far along the way a word or a piece of ribbon is, when they leave one after the other. */
const queue = (pass: number, turn: number) => ease(clamp(pass * 1.4 - turn * 0.4));

/** The room: one colour, with a lamp behind the picture. Things fade into it above the title and below the picture. */
const ROOM = `
  uniform vec3 ground, lit, rim; uniform vec4 stage; uniform vec2 rows;
  vec3 room(vec2 f) {
    float d = length((f - stage.xy) / stage.zw);
    vec3 c = mix(ground, lit, 1.0 - smoothstep(0.0, 1.0, d));
    c = mix(c, rim, smoothstep(0.6, 2.1, d));
    return c + (fract(sin(dot(f, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 170.0;
  }
  float clear(vec2 f) { return smoothstep(rows.x - 14.0, rows.x + 40.0, f.y) * (1.0 - 0.82 * smoothstep(rows.y - 30.0, rows.y + 14.0, f.y)); }`;
/** Where a bead is on its way from one pose to the next. */
const MOVE = `
  attribute vec3 atB; attribute float sizeA, sizeB, waitB, dice;
  uniform float m, window, swirl, spinA, spinB, beat, time, calm;
  vec3 turn(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
  vec4 move(out float t) {
    t = clamp((m * (1.0 + window) - waitB) / window, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);
    vec3 a = turn(position, spinA) * (1.0 + beat), b = turn(atB, spinB), p = mix(a, b, t);
    float mid = sin(3.14159 * t), reach = length(b - a) + 0.4, size = mix(sizeA, sizeB, t);
    vec3 q = vec3(sin(dice * 91.0 + p.y * 1.7), sin(dice * 57.0 + p.z * 1.3 + 2.0), sin(dice * 33.0 + p.x * 1.1 + 4.0));
    p += q * mid * swirl * min(reach, 9.0) * 0.42;
    p += calm * size * 0.1 * vec3(sin(time * 1.3 + dice * 60.0), cos(time * 1.1 + dice * 80.0), sin(time + dice * 40.0));
    return vec4(p, size);
  }`;
const LIGHT = 'vec3 sun = normalize(vec3(-0.45, 0.66, 0.6));';

const BEADS = {
  vertexShader: `${MOVE}
    attribute vec4 tintA, tintB; uniform float px, mist, haze, veil; uniform vec3 lamp;
    varying vec3 tint; varying float dot_, far, glow;
    void main() {
      float t; vec4 b = move(t); vec4 v = modelViewMatrix * vec4(b.xyz, 1.0);
      gl_Position = projectionMatrix * v;
      dot_ = b.w * px * projectionMatrix[1][1] / max(-v.z, 0.05);
      gl_PointSize = clamp(dot_, 1.0, 90.0);
      if (b.w <= 0.0005 || -v.z < 0.4) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      tint = mix(tintA.rgb, tintB.rgb, t);
      far = veil * clamp((-v.z - mist) / haze, 0.0, 1.0);
      glow = lamp.y * exp(-pow((b.x - lamp.x) / lamp.z, 2.0));
    }`,
  fragmentShader: `${ROOM}
    varying vec3 tint; varying float dot_, far, glow;
    void main() {
      ${LIGHT}
      vec2 c = gl_PointCoord * 2.0 - 1.0; float r = dot(c, c), soft = 2.4 / max(dot_, 1.0);
      float a = dot_ < 2.5 ? 1.0 : 1.0 - smoothstep(1.0 - soft, 1.0 + soft * 0.4, r);
      if (a < 0.02) discard;
      vec3 n = vec3(c.x, -c.y, sqrt(max(0.0, 1.0 - r)));
      float day = smoothstep(-0.5, 1.0, dot(n, sun));
      vec3 bead = tint * mix(0.62, 1.09, day);
      bead = mix(bead, ground, 0.16 * (1.0 - day));
      bead += 0.32 * pow(max(dot(n, normalize(sun + vec3(0.0, 0.0, 1.0))), 0.0), 30.0);
      vec3 k = mix(tint, bead, smoothstep(2.5, 7.0, dot_)) + glow * vec3(0.5, 0.46, 0.4);
      vec3 back = room(gl_FragCoord.xy);
      gl_FragColor = vec4(mix(back, mix(k, back, far), clear(gl_FragCoord.xy)), a);
    }`,
};
/** Every bead again, pressed flat against the wall and blurred. Shadows are drawn on a small layer of their own, which is quick, and softens them further. */
const SHADOWS = {
  vertexShader: `${MOVE}
    uniform float px, wall; varying float weight;
    void main() {
      float t; vec4 b = move(t); vec3 p = b.xyz; float gap = max(0.0, p.z - wall);
      p.xy += vec2(0.42, -0.62) * gap; p.z = wall;
      vec4 v = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * v;
      float size = b.w * 2.2 + gap * 0.1, dot_ = size * px * projectionMatrix[1][1] / max(-v.z, 0.05);
      gl_PointSize = clamp(dot_, 1.0, 64.0);
      // a bead spread over a bigger spot leaves less shadow at each point
      weight = clamp(4.0 * (b.w * b.w) / (size * size), 0.0, 1.0);
      if (b.w <= 0.0005 || -v.z < 0.4 || fract(dice * 7.31) > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }`,
  fragmentShader: 'varying float weight; void main() { gl_FragColor = vec4(weight * (1.0 - smoothstep(0.0, 1.0, length(gl_PointCoord * 2.0 - 1.0)))); }',
};
const LETTERS = {
  vertexShader: `
    attribute vec4 box, ink; uniform float mist, haze, veil; varying vec2 at; varying vec4 tone;
    void main() { at = box.xy + uv * box.zw; vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.0); tone = ink; tone.a *= 1.0 - veil * clamp((-v.z - mist) / haze, 0.0, 1.0); gl_Position = projectionMatrix * v; }`,
  fragmentShader: `${ROOM}
    uniform sampler2D map; varying vec2 at; varying vec4 tone;
    void main() { float a = texture2D(map, at).a * tone.a * clear(gl_FragCoord.xy); if (a < 0.02) discard; gl_FragColor = vec4(tone.rgb, a); }`,
};
const LETTER_SHADOWS = {
  vertexShader: `
    attribute vec4 box, ink; uniform float wall; varying vec2 at; varying float alpha;
    void main() { at = box.xy + uv * box.zw; vec4 p = instanceMatrix * vec4(position, 1.0); float gap = max(0.0, p.z - wall); alpha = ink.a * (1.0 - smoothstep(0.8, 1.6, gap)); p.xy += vec2(0.42, -0.62) * gap; p.z = wall; gl_Position = projectionMatrix * modelViewMatrix * p; }`,
  fragmentShader: 'uniform sampler2D blur; varying vec2 at; varying float alpha; void main() { gl_FragColor = vec4(0.8 * alpha * texture2D(blur, at).a); }',
};
const RIBBON = {
  vertexShader: `
    attribute vec3 bore, paper, night; attribute vec2 along; uniform float pass, spin, mist, haze, veil;
    varying vec3 tint, view, side; varying vec2 way; varying float far, deep;
    vec3 turn(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
    void main() {
      float k = clamp(pass * 1.4 - along.x * 0.4, 0.0, 1.0); k = k * k * k * (k * (k * 6.0 - 15.0) + 10.0);
      vec3 a = turn(position, spin), p = mix(a, bore, k), n = normalize(mix(normalize(vec3(a.x, 0.0, a.z)), normalize(vec3(bore.xy, 0.0)), k));
      vec4 v = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * v; view = v.xyz; side = normalMatrix * n; way = along; tint = mix(paper, night, k); deep = k;
      far = veil * clamp((-v.z - mist) / haze, 0.0, 1.0);
    }`,
  fragmentShader: `${ROOM}
    uniform float shown, rolled; varying vec3 tint, view, side; varying vec2 way; varying float far, deep;
    void main() {
      if (way.x > shown || way.x < rolled) discard;
      ${LIGHT}
      vec3 n = normalize(side); float out_ = step(dot(n, view), 0.0); n *= out_ * 2.0 - 1.0;
      float day = 0.5 + 0.5 * dot(n, sun), rimlight = pow(1.0 - abs(dot(n, normalize(view))), 3.0);
      vec3 front = tint * mix(0.66, 1.04, day) + 0.12 * pow(max(dot(n, normalize(sun + vec3(0.0, 0.0, 1.0))), 0.0), 14.0) - rimlight * 0.12;
      // the inside lies in the shade while the ribbon is wound up, and is lit once you fly through it
      vec3 back = mix(mix(tint * 0.42, ground, 0.45), tint * mix(0.62, 1.0, day), deep);
      vec3 c = mix(back, front, out_);
      c *= 1.0 - 0.16 * smoothstep(0.86, 0.95, abs(way.y));
      vec3 wall = room(gl_FragCoord.xy);
      gl_FragColor = vec4(mix(wall, mix(c, wall, far), clear(gl_FragCoord.xy)), 1.0);
    }`,
};
const BEAM = {
  vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform float power; varying vec2 at;
    void main() { float y = sin(3.14159 * at.y), x = at.x - 0.8, trail = x < 0.0 ? pow(1.0 + x / 0.8, 3.0) * 0.3 : 0.0, core = exp(-x * x * 9000.0), halo = exp(-x * x * 260.0) * 0.45; gl_FragColor = vec4(vec3(1.0, 0.95, 0.86) * (trail + core + halo) * pow(y, 0.55) * power, 1.0); }`,
};

export function createProjector(canvas: HTMLCanvasElement, board: HTMLElement, still: boolean, tell: (n: Now) => void): Projector {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.2, 600);
  const small = Math.min(window.innerWidth, window.innerHeight) < 600, N = small ? 26000 : 52000;

  /** What all the shaders know: the room, the air in it, and where the beads are. */
  const know = Object.fromEntries(['m', 'window', 'swirl', 'spinA', 'spinB', 'beat', 'time', 'px', 'calm', 'mist', 'haze', 'veil', 'wall', 'dark', 'pass', 'spin', 'shown', 'rolled', 'power'].map((k) => [k, { value: 0 }])) as Record<string, { value: number }>;
  const air = { ...know, ground: { value: new THREE.Vector3() }, lit: { value: new THREE.Vector3() }, rim: { value: new THREE.Vector3() }, stage: { value: new THREE.Vector4() }, rows: { value: new THREE.Vector2() }, lamp: { value: new THREE.Vector3(0, 0, 1) } };
  const paint = (code: { vertexShader: string; fragmentShader: string }, more: THREE.ShaderMaterialParameters = {}, own: Record<string, { value: unknown }> = {}) => new THREE.ShaderMaterial({ ...code, ...more, uniforms: { ...air, ...own } });
  const see = <T extends THREE.Object3D>(x: T, order: number, where: THREE.Object3D = scene) => { x.frustumCulled = false; x.renderOrder = order; where.add(x); return x; };
  const dusk = new THREE.Scene(), layer = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), size = { value: new THREE.Vector2(1, 1) }, spot = { value: 0 };

  const wall = new THREE.BufferGeometry();
  wall.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  see(new THREE.Mesh(wall, paint({ vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }', fragmentShader: `${ROOM}
    uniform sampler2D layer; uniform vec2 size; uniform float dark;
    void main() { vec2 f = gl_FragCoord.xy; float s = dark < 0.02 ? 0.0 : texture2D(layer, f / size).r; gl_FragColor = vec4(mix(room(f), rim * 0.72, s * dark * 0.6 * clear(f)), 1.0); }` }, { depthTest: false, depthWrite: false }, { layer: { value: layer.texture }, size })), -9);

  const beads = new THREE.BufferGeometry();
  const slot = (name: string, size: number, bytes = false) => { const a = new THREE.BufferAttribute(bytes ? new Uint8Array(N * size) : new Float32Array(N * size), size, bytes); a.setUsage(THREE.DynamicDrawUsage); beads.setAttribute(name, a); return a; };
  const S = { atA: slot('position', 3), atB: slot('atB', 3), tintA: slot('tintA', 4, true), tintB: slot('tintB', 4, true), sizeA: slot('sizeA', 1), sizeB: slot('sizeB', 1), waitB: slot('waitB', 1), dice: slot('dice', 1) };
  for (let i = 0; i < N; i++) (S.dice.array as Float32Array)[i] = (i * 0.61803) % 1;
  // shadows on top of each other never get darker than one shadow
  const dim = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, depthTest: false, depthWrite: false } as const;
  see(new THREE.Points(beads, paint(SHADOWS, dim, { px: spot })), 0, dusk);
  see(new THREE.Points(beads, paint(BEADS, { alphaToCoverage: true })), 0);
  const beam = see(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), paint(BEAM, { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending })), 3);

  let shape = 1, movie: Film | null = null, trace: Trace | null = null, sizes: number[] = [], tape: THREE.Mesh | null = null;
  let words: { mesh: THREE.InstancedMesh; ink: THREE.InstancedBufferAttribute; drop: () => void } | null = null;
  let labels: { el: HTMLElement; scene: number; at: V3; show: (p: number) => number; side: number }[] = [];
  let arrive: number[] = [], leave: number[] = [], total = 0, cuts: { scene: number; frame: number; from: number; to: number }[] = [], shown = -1;
  let s = 0, until = 0, seek: { from: number; to: number; t: number } | null = null, playing = false, last = 0, raf = 0, told = '';
  /** The last picture of a film that is left for the start page. */
  let parting: Scene | null = null;
  let W = 1, H = 1, goal: Rect = { x: 0, y: 0, w: 1, h: 1 }, rect: Rect | null = null, top = 0, hand = { x: 0, y: 0 };
  /** The small movements run on their own clock, which stops when nothing else moves. */
  let clock = 0, life = 0, rested = false, fresh = 2;

  /** All words on one picture, sharp and blurred. */
  function write(list: string[]) {
    words?.drop(); words = null; sizes = [];
    if (!list.length) return;
    const F = 46, ROW = 60, SIDE = 2048, sheet = () => { const c = document.createElement('canvas'); c.width = c.height = SIDE; const g = c.getContext('2d')!; g.font = `700 ${F}px ${SANS}`; g.fillStyle = '#fff'; g.textBaseline = 'middle'; return { c, g }; };
    const sharp = sheet(), soft = sheet(), spots = new Map<string, { x: number; y: number; w: number }>();
    // only the shadow of the letters lands on the second sheet
    soft.g.shadowColor = '#fff'; soft.g.shadowBlur = 9; soft.g.shadowOffsetX = SIDE * 2;
    let x = 2, y = 0;
    const places = list.map((text) => {
      let q = spots.get(text);
      if (!q) { const w = sharp.g.measureText(text).width; if (x + w + 14 > SIDE) { x = 2; y += ROW; } q = { x, y, w: w + 8 }; sharp.g.fillText(text, x + 4, y + ROW / 2); soft.g.fillText(text, x + 4 - SIDE * 2, y + ROW / 2); spots.set(text, q); x += w + 16; }
      return q;
    });
    sizes = places.map((q) => q.w / F);
    const plane = new THREE.PlaneGeometry(1, 1), box = new Float32Array(places.length * 4), ink = new THREE.InstancedBufferAttribute(new Float32Array(places.length * 4), 4);
    places.forEach((q, i) => box.set([q.x / SIDE, 1 - (q.y + ROW) / SIDE, q.w / SIDE, ROW / SIDE], i * 4));
    plane.setAttribute('box', new THREE.InstancedBufferAttribute(box, 4)); plane.setAttribute('ink', ink);
    const map = new THREE.CanvasTexture(sharp.c), blur = new THREE.CanvasTexture(soft.c); map.anisotropy = 8;
    const mesh = see(new THREE.InstancedMesh(plane, paint(LETTERS, { transparent: true, depthWrite: false, side: THREE.DoubleSide }, { map: { value: map } }), places.length), 2);
    const under = see(new THREE.InstancedMesh(plane, paint(LETTER_SHADOWS, { ...dim, side: THREE.DoubleSide }, { blur: { value: blur } }), places.length), 1, dusk);
    under.instanceMatrix = mesh.instanceMatrix;
    words = { mesh, ink, drop: () => { scene.remove(mesh); dusk.remove(under); plane.dispose(); map.dispose(); blur.dispose(); (mesh.material as THREE.Material).dispose(); (under.material as THREE.Material).dispose(); mesh.dispose(); } };
  }

  function build(t: Trace | null) {
    trace = t;
    movie = film(t, N, shape);
    if (parting) movie.scenes.unshift(parting);
    arrive = []; leave = []; cuts = []; shown = -1;
    let at = 0;
    movie.scenes.forEach((x, i) => {
      arrive.push(at); leave.push(at + x.hold); at += x.hold + PASS;
      x.frames.forEach((f, k) => cuts.push({ scene: i, frame: k, from: arrive[i] + f.from * x.hold, to: arrive[i] + f.to * x.hold }));
    });
    total = leave[leave.length - 1];
    write(movie.words);
    if (tape) { scene.remove(tape); tape.geometry.dispose(); (tape.material as THREE.Material).dispose(); tape = null; }
    if (movie.ribbon) {
      const r = movie.ribbon, g = new THREE.BufferGeometry(), many = r.along.length / 2, index: number[] = [];
      for (let i = 0; i + 3 < many; i += 2) index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
      g.setAttribute('position', new THREE.BufferAttribute(r.wound, 3)); g.setAttribute('bore', new THREE.BufferAttribute(r.bore, 3)); g.setAttribute('paper', new THREE.BufferAttribute(r.paper, 3)); g.setAttribute('night', new THREE.BufferAttribute(r.night, 3)); g.setAttribute('along', new THREE.BufferAttribute(r.along, 2)); g.setIndex(index);
      tape = see(new THREE.Mesh(g, paint(RIBBON, { side: THREE.DoubleSide })), -1);
    }
    labels.forEach((l) => l.el.remove());
    labels = movie.scenes.flatMap((sc, i) => sc.labels.map((l) => { const el = document.createElement('span'); el.textContent = l.text; el.className = l.kind ?? ''; board.append(el); return { el, scene: i, at: l.at, show: l.show, side: l.side ?? 0 }; }));
  }

  /** Which scene, how far into it (0 to 1), and how far on the way to the next. */
  function moment(at: number) {
    let i = arrive.length - 1;
    while (i > 0 && at < arrive[i]) i--;
    const hold = leave[i] - arrive[i];
    return { i, p: hold ? clamp((at - arrive[i]) / hold) : 1, pass: i < arrive.length - 1 ? clamp((at - leave[i]) / PASS) : 0 };
  }

  const v3 = new THREE.Vector3(), basis = new THREE.Matrix4(), R3 = new THREE.Vector3(), U3 = new THREE.Vector3(), N3 = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), one = new THREE.Vector3();
  const turnOf = (w: Word, q: THREE.Quaternion) => { R3.set(...w.right); U3.set(...w.up); N3.crossVectors(R3, U3); return q.setFromRotationMatrix(basis.makeBasis(R3, U3, N3)); };

  function draw(time: number) {
    if (!movie || !rect) return;
    const { i, p, pass } = moment(s), here = movie.scenes[i], next = movie.scenes[i + 1] as Scene | undefined, e = ease(pass), u = know;

    // beads: between which two poses
    let k = cuts.length - 1;
    while (k > 0 && s < cuts[k].from) k--;
    const a = cuts[k], b = cuts[Math.min(k + 1, cuts.length - 1)], fa = movie.scenes[a.scene].frames[a.frame], fb = movie.scenes[b.scene].frames[b.frame];
    if (shown !== k) {
      S.atA.array.set(fa.pose.at); S.tintA.array.set(fa.pose.tint); S.sizeA.array.set(fa.pose.size); S.atB.array.set(fb.pose.at); S.tintB.array.set(fb.pose.tint); S.sizeB.array.set(fb.pose.size); S.waitB.array.set(fb.pose.wait);
      Object.values(S).forEach((x) => { x.needsUpdate = true; });
      shown = k;
    }
    const progress = (scene: number) => (scene === i ? p : scene < i ? 1 : 0);
    u.m.value = b !== a && s > a.to ? clamp((s - a.to) / Math.max(0.01, b.from - a.to)) : 0;
    u.window.value = fb.window ?? 0.5; u.swirl.value = fb.swirl ?? 0.3; u.spinA.value = fa.spin?.(progress(a.scene)) ?? 0; u.spinB.value = fb.spin?.(progress(b.scene)) ?? 0;
    const h = (time * 1.15) % 1, pulse = Math.exp(-((h - 0.12) ** 2) / 0.003) + 0.6 * Math.exp(-((h - 0.36) ** 2) / 0.004);
    u.beat.value = still || movie.scenes[a.scene].frames[a.frame + 1] ? 0 : pulse * (movie.scenes[a.scene].beat ?? 0);
    u.time.value = time; u.calm.value = still ? 0 : 1;

    // camera
    const ca = here.cam(p), cb = next ? next.cam(0) : ca, c = Object.fromEntries((['yaw', 'pitch', 'w', 'h', 'fov', 'deep', 'mist', 'haze', 'veil', 'wall', 'dark'] as const).map((n) => [n, mix(ca[n], cb[n], e)])) as unknown as Cam;
    const at = ca.look.map((v, d) => mix(v, cb.look[d], e)), tan = Math.tan((c.fov * Math.PI) / 360), sway = still ? 0 : 1, yaw = c.yaw + hand.x + sway * 0.03 * Math.sin(time * 0.5), pitch = clamp(c.pitch + hand.y + sway * 0.02 * Math.sin(time * 0.37), -1.3, 1.3);
    // seen from the side, one end comes nearer: step back so that it still fits
    const far = Math.max(c.h / 2, ((c.w / 2) * Math.abs(Math.cos(c.yaw))) / (rect.w / rect.h)) / tan + (c.w / 2) * Math.abs(Math.sin(c.yaw)) + c.deep;
    camera.position.set(at[0] + Math.sin(yaw) * Math.cos(pitch) * far, at[1] + Math.sin(pitch) * far, at[2] + Math.cos(yaw) * Math.cos(pitch) * far);
    camera.lookAt(at[0], at[1], at[2]);
    // the picture sits in the part of the screen that the words leave free
    camera.fov = c.fov; camera.aspect = rect.w / rect.h;
    camera.setViewOffset(rect.w, rect.h, -rect.x, -rect.y, W, H);
    camera.updateMatrixWorld();
    const ratio = renderer.getPixelRatio();
    u.px.value = (H * ratio) / 2; u.mist.value = far + c.mist; u.haze.value = Math.max(0.01, c.haze); u.veil.value = c.veil; u.wall.value = c.wall; u.dark.value = c.dark;

    // words
    if (words) {
      const { mesh, ink } = words;
      for (let n = 0; n < sizes.length; n++) {
        const wa = here.word?.(n, p) ?? null, wb = pass > 0 ? next?.word?.(n, 0) ?? null : null, w = wa ?? wb;
        let alpha = 0;
        if (w) {
          const x = wa && wb ? queue(pass, wb.turn ?? (n % 17) / 17) : 0, z = wa && wb ? wb : w, turn = wb?.turn;
          alpha = wa && wb ? mix(wa.alpha, wb.alpha, x) : wa ? wa.alpha * (1 - smooth(0, 0.4, pass)) : w.alpha * (turn === undefined ? smooth(0.55, 1, pass) : smooth(0.3 + turn * 0.6, 0.38 + turn * 0.6, pass));
          if (alpha > 0.01) {
            turnOf(w, qa); if (z !== w) qa.slerp(turnOf(z, qb), x);
            const size = mix(w.size, z.size, x);
            v3.set(mix(w.at[0], z.at[0], x), mix(w.at[1], z.at[1], x), mix(w.at[2], z.at[2], x));
            basis.compose(v3, qa, one.set(sizes[n] * size, (60 / 46) * size, 1));
            mesh.setMatrixAt(n, basis);
            ink.setXYZW(n, mix(w.tint[0], z.tint[0], x) / 255, mix(w.tint[1], z.tint[1], x) / 255, mix(w.tint[2], z.tint[2], x) / 255, alpha);
          }
        }
        if (alpha <= 0.01) { mesh.setMatrixAt(n, basis.makeScale(0, 0, 0)); ink.setW(n, 0); }
      }
      mesh.instanceMatrix.needsUpdate = true; ink.needsUpdate = true;
    }

    // the ribbon unrolls before its first scene and rolls up after its second
    if (tape) {
      const r = movie.ribbon!, first = r.scene + (parting ? 1 : 0);
      tape.visible = (i === first - 1 && pass > 0) || i === first || i === first + 1;
      u.shown.value = i < first ? clamp((pass - 0.32) / 0.62) : 1.01; u.rolled.value = i > first ? pass * 1.6 - 0.01 : -0.01;
      u.pass.value = i < first ? 0 : i > first ? 1 : pass; u.spin.value = r.spin(i < first ? 0 : i > first ? 1 : p);
    }

    const ray = here.beam, light = ray && pass === 0 ? smooth(0.08, 0.14, p) * (1 - smooth(0.53, 0.58, p)) : 0;
    beam.visible = light > 0.01; u.power.value = light;
    if (ray) { beam.scale.set(4, ray.h, 1); beam.position.set(ray.at(p) - 1.2, 0.05, 0.35); air.lamp.value.set(ray.at(p), light, 0.5); } else air.lamp.value.y = 0;

    // colour of the room, and of the letters on it
    const ga = rgb(here.ground), gb = next ? rgb(next.ground) : ga, ground = ga.map((v, d) => mix(v, gb[d], e) / 255), bright = 0.299 * ground[0] + 0.587 * ground[1] + 0.114 * ground[2], root = document.documentElement;
    air.ground.value.set(ground[0], ground[1], ground[2]);
    const lift = mix(1.5, 1.08, smooth(0.15, 0.7, bright)), glow = mix(0.03, 0.2, smooth(0.3, 0.8, bright));
    air.lit.value.set(...(ground.map((v) => mix(Math.min(1, v * lift), 1, glow)) as V3)); air.rim.value.set(...(ground.map((v) => v * mix(0.7, 0.86, bright)) as V3));
    air.stage.value.set((rect.x + rect.w / 2) * ratio, (H - rect.y - rect.h / 2) * ratio, Math.max(rect.w * 0.5, rect.h * 0.75) * ratio, rect.h * 0.75 * ratio);
    air.rows.value.set((H - rect.y - rect.h) * ratio, (H - top) * ratio);
    root.style.setProperty('--ground', ground.map((v) => Math.round(v * 255)).join(' ')); root.style.setProperty('--ink', bright > 0.55 ? '#1d1020' : '#ffffff'); root.style.setProperty('--on', bright > 0.55 ? '#ffffff' : '#1d1020');

    if (c.dark > 0.02) { renderer.setRenderTarget(layer); renderer.clear(); renderer.render(dusk, camera); renderer.setRenderTarget(null); }
    renderer.clear();
    renderer.render(scene, camera);
    for (const l of labels) {
      const show = l.scene === i ? l.show(p) * (1 - smooth(0, 0.3, pass)) : l.scene === i + 1 ? l.show(0) * smooth(0.7, 1, pass) : 0;
      l.el.style.opacity = show.toFixed(2);
      l.el.style.visibility = show > 0.01 ? 'visible' : 'hidden';
      if (show <= 0.01) continue;
      v3.set(...l.at).project(camera);
      const half = l.el.offsetWidth / 2 + 8, x = clamp(((v3.x + 1) / 2) * W + l.side * half, half, W - half), y = ((1 - v3.y) / 2) * H;
      l.el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }

    const now: Now = { step: pass > 0.35 ? i + 1 : i, share: total ? s / total : 0, marks: arrive.map((x, n) => (x + leave[n]) / 2 / total), ended: !!trace && s >= total }, key = `${now.step} ${now.share.toFixed(4)} ${total.toFixed(1)} ${now.ended}`;
    if (key !== told) { told = key; tell(now); }
  }

  function tick(ms: number) {
    // a slow device skips pictures, not time
    const dt = Math.min(0.1, (ms - last) / 1000 || 0);
    last = ms;
    if (seek) {
      seek.t = Math.min(1, seek.t + dt / 0.4);
      s = mix(seek.from, seek.to, smooth(0, 1, seek.t));
      if (seek.t === 1) seek = null;
    } else s = Math.min(playing ? total : Math.max(until, s), s + dt);
    const moving = !!seek || s < until || (playing && s < total);
    if (moving) { hand.x *= 1 - dt * 0.25; hand.y *= 1 - dt * 0.25; }
    let glides = false;
    if (rect) { const k = 1 - Math.exp(-dt * 3.2); for (const d of ['x', 'y', 'w', 'h'] as const) if (rect[d] !== goal[d]) { glides = true; rect[d] = Math.abs(goal[d] - rect[d]) < 0.5 ? goal[d] : mix(rect[d], goal[d], k); } }
    const want = moving || (!trace && !rested) ? 1 : 0;
    life = Math.abs(want - life) < 0.005 ? want : mix(life, want, 1 - Math.exp(-dt * 4));
    clock += dt * life;
    // a picture that stands still is not drawn again
    if (moving || life || glides || fresh > 0) { fresh--; draw(clock); }
    raf = requestAnimationFrame(tick);
  }
  const wake = () => { fresh = 2; if (still) draw(0); else if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };

  return {
    load(t) {
      // from the end of a film the beads fly home into the heart
      const old = movie && trace && !t && !still ? movie.scenes[moment(s).i] : null;
      if (old) {
        const c = old.cam(moment(s).p), pose = [...cuts].reverse().find((x) => x.from <= s) ?? cuts[0];
        parting = { hold: 0, ground: old.ground, labels: [], cam: () => c, frames: [{ from: 0, to: 1, pose: movie!.scenes[pose.scene].frames[pose.frame].pose }] };
      } else parting = null;
      build(t); s = 0; until = old ? total : 0; seek = null; hand = { x: 0, y: 0 }; wake();
    },
    rest(on) { rested = on; wake(); },
    play(on) { playing = on; if (!on) until = s; wake(); },
    go(step) {
      if (!movie) return;
      hand = { x: 0, y: 0 };
      const i = clamp(step, 0, leave.length - 1), start = i ? leave[i - 1] : 0;
      until = leave[i];
      if (still) { s = until; draw(0); return; }
      if (Math.abs(s - start) > 0.05) seek = { from: s, to: start, t: 0 };
      wake();
    },
    scrub(share) { seek = null; s = clamp(share) * total; until = s; if (still) { const m = moment(s); s = leave[m.pass > 0.35 ? m.i + 1 : m.i]; } wake(); },
    drag(dx, dy) { hand.x -= dx * 0.006; hand.y = clamp(hand.y + dy * 0.004, -0.8, 0.8); wake(); },
    size(w, h, r, use) {
      // a new window size counts at once; from the start page to the film the picture glides
      const jump = still || !rect || w !== W || h !== H;
      W = w; H = h; goal = r; top = use === 'start' ? -60 : r.y;
      if (jump) { rect = { ...r }; renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); renderer.setSize(W, H, false); renderer.getDrawingBufferSize(size.value); layer.setSize(Math.ceil(W / 2.5), Math.ceil(H / 2.5)); spot.value = layer.height / 2; }
      const was = shape;
      if (use === 'film') shape = clamp(r.w / r.h, 0.7, 3.4);
      if (movie && trace && Math.abs(was / shape - 1) > 0.12) { const m = moment(s); build(trace); s = arrive[m.i] + m.p * (leave[m.i] - arrive[m.i]) + m.pass * PASS; until = Math.max(s, Math.min(until, total)); }
      wake();
    },
    dispose() { cancelAnimationFrame(raf); labels.forEach((l) => l.el.remove()); words?.drop(); layer.dispose(); renderer.dispose(); },
  };
}
