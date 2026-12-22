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
  /** To a step (0 is the start page): it plays that step once, and goes on only if the film is playing. */
  go(step: number, now?: boolean): void;
  scrub(share: number): void;
  drag(dx: number, dy: number): void;
  /** `rect` is the part of the screen for the picture; `start` says that it is the one of the start page. */
  size(W: number, H: number, rect: Rect, start: boolean): void;
  dispose(): void;
}
export interface Now { step: number; share: number; marks: number[]; ended: boolean }

/** Seconds from one scene to the next. */
const PASS = 2.3;
const ease = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

const BEADS = {
  vertexShader: `
    attribute vec3 atB; attribute vec4 tintA, tintB; attribute float sizeA, sizeB, waitB, dice;
    uniform float m, window, swirl, spinA, spinB, beat, time, px, calm, mist, haze, veil; uniform vec3 ground;
    varying vec3 tint; varying float dot_;
    vec3 turn(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
    void main() {
      float t = clamp((m * (1.0 + window) - waitB) / window, 0.0, 1.0);
      t = t * t * (3.0 - 2.0 * t);
      vec3 a = turn(position, spinA) * (1.0 + beat), b = turn(atB, spinB);
      vec3 p = mix(a, b, t);
      float mid = sin(3.14159 * t), reach = length(b - a) + 0.4;
      vec3 q = vec3(sin(dice * 91.0 + p.y * 1.7), sin(dice * 57.0 + p.z * 1.3 + 2.0), sin(dice * 33.0 + p.x * 1.1 + 4.0));
      p += q * mid * swirl * min(reach, 9.0) * 0.42;
      float size = mix(sizeA, sizeB, t);
      p += calm * size * 0.16 * vec3(sin(time * 1.3 + dice * 60.0), cos(time * 1.1 + dice * 80.0), sin(time + dice * 40.0));
      vec4 v = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * v;
      dot_ = size * px * projectionMatrix[1][1] / max(-v.z, 0.05);
      gl_PointSize = clamp(dot_, 1.0, 40.0);
      if (size <= 0.0005 || -v.z < 0.4) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      tint = mix(mix(tintA.rgb, tintB.rgb, t), ground, veil * clamp((-v.z - mist) / haze, 0.0, 1.0));
    }`,
  fragmentShader: `
    varying vec3 tint; varying float dot_;
    void main() {
      vec2 c = gl_PointCoord * 2.0 - 1.0; float r = dot(c, c);
      if (dot_ > 2.5 && r > 1.0) discard;
      float up = dot_ > 3.0 ? 0.86 + 0.2 * (-c.y * 0.7 - c.x * 0.4) + 0.12 * (1.0 - r) : 1.0;
      gl_FragColor = vec4(tint * up, 1.0);
    }`,
};
const LETTERS = {
  vertexShader: `
    attribute vec4 box; attribute vec4 ink; uniform float mist, haze, veil; varying vec2 at; varying vec4 tone;
    void main() { at = box.xy + uv * box.zw; vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.0); tone = ink; tone.a *= 1.0 - veil * clamp((-v.z - mist) / haze, 0.0, 1.0); gl_Position = projectionMatrix * v; }`,
  fragmentShader: `
    uniform sampler2D map; varying vec2 at; varying vec4 tone;
    void main() { float a = texture2D(map, at).a * tone.a; if (a < 0.02) discard; gl_FragColor = vec4(tone.rgb, a); }`,
};

export function createProjector(canvas: HTMLCanvasElement, board: HTMLElement, still: boolean, tell: (n: Now) => void): Projector {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.2, 600);
  const small = Math.min(window.innerWidth, window.innerHeight) < 600, N = small ? 20000 : 34000;

  // the beads
  const air = { mist: { value: 0 }, haze: { value: 1 }, veil: { value: 0 }, ground: { value: new THREE.Vector3() } };
  const beads = new THREE.BufferGeometry(), look = new THREE.ShaderMaterial({ ...BEADS, uniforms: { ...Object.fromEntries(['m', 'window', 'swirl', 'spinA', 'spinB', 'beat', 'time', 'px', 'calm'].map((k) => [k, { value: 0 }])), ...air } });
  const slot = (name: string, size: number, bytes = false) => { const a = new THREE.BufferAttribute(bytes ? new Uint8Array(N * size) : new Float32Array(N * size), size, bytes); a.setUsage(THREE.DynamicDrawUsage); beads.setAttribute(name, a); return a; };
  const S = { atA: slot('position', 3), atB: slot('atB', 3), tintA: slot('tintA', 4, true), tintB: slot('tintB', 4, true), sizeA: slot('sizeA', 1), sizeB: slot('sizeB', 1), waitB: slot('waitB', 1), dice: slot('dice', 1) };
  for (let i = 0; i < N; i++) (S.dice.array as Float32Array)[i] = (i * 0.61803) % 1;
  const cloud = new THREE.Points(beads, look);
  cloud.frustumCulled = false;
  scene.add(cloud);

  // the light that reads the question
  const glow = document.createElement('canvas'); glow.width = 64; glow.height = 4;
  { const g = glow.getContext('2d')!, f = g.createLinearGradient(0, 0, 64, 0); f.addColorStop(0, 'rgba(255,255,255,0)'); f.addColorStop(0.92, 'rgba(255,255,255,.35)'); f.addColorStop(0.96, '#fff'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 4); }
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(glow), transparent: true, depthWrite: false }));
  beam.position.z = 0.3; beam.visible = false;
  scene.add(beam);

  let shape = 1, edge = -11, movie: Film | null = null, trace: Trace | null = null, words: THREE.InstancedMesh | null = null, sizes: { w: number }[] = [];
  let labels: { el: HTMLElement; scene: number; at: V3; show: (p: number) => number; side: number }[] = [];
  let arrive: number[] = [], leave: number[] = [], total = 0;
  let cuts: { scene: number; frame: number; from: number; to: number }[] = [], shown = '';
  let s = 0, until = 0, seek: { from: number; to: number; t: number } | null = null, playing = false, last = 0, raf = 0, told = '';
  let parting: Scene | null = null;
  let W = 1, H = 1, goal: Rect = { x: 0, y: 0, w: 1, h: 1 }, rect: Rect | null = null, hand = { x: 0, y: 0 };

  function build(t: Trace | null) {
    trace = t;
    movie = film(t, N, shape, edge);
    if (parting) movie.scenes.unshift(parting);
    arrive = []; leave = []; cuts = [];
    let at = 0;
    movie.scenes.forEach((x, i) => {
      arrive.push(at); leave.push(at + x.hold); at += x.hold + PASS;
      x.frames.forEach((f, k) => cuts.push({ scene: i, frame: k, from: arrive[i] + f.from * x.hold, to: arrive[i] + f.to * x.hold }));
    });
    total = leave[leave.length - 1];
    shown = '';
    // all words on one picture
    if (words) { scene.remove(words); words.geometry.dispose(); (words.material as THREE.ShaderMaterial).uniforms.map.value.dispose(); (words.material as THREE.Material).dispose(); words.dispose(); words = null; }
    const F = 46, ROW = 60, SIDE = 2048, paper = document.createElement('canvas');
    paper.width = paper.height = SIDE;
    const g = paper.getContext('2d')!; g.font = `700 ${F}px ${SANS}`; g.fillStyle = '#fff'; g.textBaseline = 'middle';
    const spots = new Map<string, { x: number; y: number; w: number }>();
    let x = 2, y = 0;
    const places = movie.words.map((text) => {
      let q = spots.get(text);
      if (!q) { const w = g.measureText(text).width; if (x + w + 8 > SIDE) { x = 2; y += ROW; } q = { x, y, w }; g.fillText(text, x + 2, y + ROW / 2); spots.set(text, q); x += w + 10; }
      return q;
    });
    sizes = places.map((q) => ({ w: (q.w + 4) / F }));
    if (places.length) {
      const plane = new THREE.PlaneGeometry(1, 1), box = new Float32Array(places.length * 4);
      places.forEach((q, i) => box.set([q.x / SIDE, 1 - (q.y + ROW) / SIDE, (q.w + 4) / SIDE, ROW / SIDE], i * 4));
      plane.setAttribute('box', new THREE.InstancedBufferAttribute(box, 4));
      plane.setAttribute('ink', new THREE.InstancedBufferAttribute(new Float32Array(places.length * 4), 4));
      const map = new THREE.CanvasTexture(paper); map.anisotropy = 8; map.premultiplyAlpha = false;
      words = new THREE.InstancedMesh(plane, new THREE.ShaderMaterial({ ...LETTERS, uniforms: { map: { value: map }, ...air }, transparent: true, depthWrite: false, side: THREE.DoubleSide }), places.length);
      words.frustumCulled = false; words.renderOrder = 2;
      scene.add(words);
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
    const { i, p, pass } = moment(s), here = movie.scenes[i], next = movie.scenes[i + 1], e = ease(pass);
    const spin = (c: { scene: number; frame: number }) => { const sc = movie!.scenes[c.scene], f = sc.frames[c.frame]; return f.spin?.(c.scene === i ? p : c.scene < i ? 1 : 0) ?? 0; };

    // beads: between which two poses
    let k = cuts.length - 1;
    while (k > 0 && s < cuts[k].from) k--;
    const a = cuts[k], b = cuts[Math.min(k + 1, cuts.length - 1)], u = look.uniforms, moving = b !== a && s > a.to;
    if (shown !== `${k}`) {
      const pa = movie.scenes[a.scene].frames[a.frame].pose, pb = movie.scenes[b.scene].frames[b.frame].pose;
      S.atA.array.set(pa.at); S.tintA.array.set(pa.tint); S.sizeA.array.set(pa.size); S.atB.array.set(pb.at); S.tintB.array.set(pb.tint); S.sizeB.array.set(pb.size); S.waitB.array.set(pb.wait);
      Object.values(S).forEach((x) => { x.needsUpdate = true; });
      shown = `${k}`;
    }
    const f = movie.scenes[b.scene].frames[b.frame];
    u.m.value = moving ? clamp((s - a.to) / Math.max(0.01, b.from - a.to)) : 0;
    u.window.value = f.window ?? 0.5; u.swirl.value = f.swirl ?? 0.3; u.spinA.value = spin(a); u.spinB.value = spin(b);
    const h = (time * 1.15) % 1, pulse = Math.exp(-((h - 0.12) ** 2) / 0.003) + 0.6 * Math.exp(-((h - 0.36) ** 2) / 0.004);
    u.beat.value = still ? 0 : pulse * (movie.scenes[a.scene].beat ?? 0) * (movie.scenes[a.scene].frames[a.frame + 1] ? 0 : 1);
    u.time.value = time; u.calm.value = still ? 0 : 1;

    // camera
    const ca = here.cam(p), cb = next ? next.cam(0) : ca, c = Object.fromEntries((['yaw', 'pitch', 'w', 'h', 'fov', 'deep', 'mist', 'haze', 'veil'] as const).map((n) => [n, mix(ca[n], cb[n], e)])) as unknown as Cam;
    const at = ca.look.map((v, d) => mix(v, cb.look[d], e)), tan = Math.tan((c.fov * Math.PI) / 360), sway = still ? 0 : 1, yaw = c.yaw + hand.x + sway * 0.03 * Math.sin(time * 0.5);
    // seen from the side, one end comes nearer: step back so that it still fits
    const far = Math.max(c.h / 2, (c.w / 2) * Math.abs(Math.cos(c.yaw)) / (rect.w / rect.h)) / tan + (c.w / 2) * Math.abs(Math.sin(c.yaw)) + c.deep, pitch = clamp(c.pitch + hand.y + sway * 0.02 * Math.sin(time * 0.37), -1.3, 1.3);
    camera.position.set(at[0] + Math.sin(yaw) * Math.cos(pitch) * far, at[1] + Math.sin(pitch) * far, at[2] + Math.cos(yaw) * Math.cos(pitch) * far);
    camera.lookAt(at[0], at[1], at[2]);
    // the picture sits in the part of the screen that the words leave free
    camera.fov = c.fov; camera.aspect = rect.w / rect.h;
    camera.setViewOffset(rect.w, rect.h, -rect.x, -rect.y, W, H);
    camera.updateMatrixWorld();
    u.px.value = (H * renderer.getPixelRatio()) / 2;
    air.mist.value = far + c.mist; air.haze.value = Math.max(0.01, c.haze); air.veil.value = c.veil;

    // words
    if (words) {
      const ink = words.geometry.getAttribute('ink') as THREE.InstancedBufferAttribute;
      for (let n = 0; n < sizes.length; n++) {
        const wa = here.word?.(n, p) ?? null, wb = pass > 0 ? next?.word?.(n, 0) ?? null : null, w = wa ?? wb;
        let alpha = 0;
        if (w && (wa || wb)) {
          const x = wa && wb ? ease(clamp(pass * 1.3 - (n % 17) / 17 * 0.3)) : 0, z = wa && wb ? wb : w;
          alpha = wa && wb ? mix(wa.alpha, wb.alpha, x) : wa ? wa.alpha * (1 - smooth(0, 0.4, pass)) : wb!.alpha * smooth(0.55, 1, pass);
          if (alpha > 0.01) {
            turnOf(w, qa); if (z !== w) qa.slerp(turnOf(z, qb), x);
            const size = mix(w.size, z.size, x);
            v3.set(mix(w.at[0], z.at[0], x), mix(w.at[1], z.at[1], x), mix(w.at[2], z.at[2], x));
            basis.compose(v3, qa, one.set(sizes[n].w * size, (60 / 46) * size, 1));
            words.setMatrixAt(n, basis);
            ink.setXYZW(n, mix(w.tint[0], z.tint[0], x) / 255, mix(w.tint[1], z.tint[1], x) / 255, mix(w.tint[2], z.tint[2], x) / 255, alpha);
          }
        }
        if (alpha <= 0.01) { words.setMatrixAt(n, basis.makeScale(0, 0, 0)); ink.setW(n, 0); }
      }
      words.instanceMatrix.needsUpdate = true; ink.needsUpdate = true;
    }

    beam.visible = !!here.beam && pass === 0 && p > 0.1 && p < 0.57;
    if (here.beam) { const { w, h: tall, at: x } = here.beam; beam.scale.set(w * 0.16, tall, 1); beam.position.set(x(p) * w - w * 0.08, 0.2, 0.3); }

    // colour of the room, and of the letters on it
    const ga = rgb(here.ground), gb = next ? rgb(next.ground) : ga, ground = ga.map((v, d) => Math.round(mix(v, gb[d], e)));
    const light = (0.299 * ground[0] + 0.587 * ground[1] + 0.114 * ground[2]) / 255 > 0.55, root = document.documentElement;
    air.ground.value.set(ground[0] / 255, ground[1] / 255, ground[2] / 255); root.style.setProperty('--ground', ground.join(' ')); root.style.setProperty('--ink', light ? '#1d1020' : '#ffffff'); root.style.setProperty('--on', light ? '#ffffff' : '#1d1020');

    renderer.render(scene, camera);
    labels.forEach((l) => {
      const show = l.scene === i ? l.show(p) * (1 - smooth(0, 0.3, pass)) : l.scene === i + 1 ? l.show(0) * smooth(0.7, 1, pass) : 0;
      l.el.style.opacity = show.toFixed(2);
      l.el.style.visibility = show > 0.01 ? 'visible' : 'hidden';
      if (show <= 0.01) return;
      v3.set(...l.at).project(camera);
      const half = l.el.offsetWidth / 2 + 8, x = clamp(((v3.x + 1) / 2) * W + l.side * half, half, W - half), y = ((1 - v3.y) / 2) * H;
      l.el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    });

    const now: Now = { step: pass > 0.35 ? i + 1 : i, share: total ? s / total : 0, marks: arrive.map((x, n) => (x + leave[n]) / 2 / total), ended: s >= total }, key = `${now.step} ${now.share.toFixed(4)} ${total.toFixed(1)}`;
    if (key !== told) { told = key; tell(now); }
  }

  function tick(ms: number) {
    const dt = Math.min(0.05, (ms - last) / 1000 || 0);
    last = ms;
    if (seek) {
      seek.t = Math.min(1, seek.t + dt / 0.55);
      s = mix(seek.from, seek.to, smooth(0, 1, seek.t));
      if (seek.t === 1) seek = null;
    } else s = Math.min(playing ? total : Math.max(until, s), s + dt);
    hand.x *= 1 - dt * 0.25; hand.y *= 1 - dt * 0.25;
    if (rect) { const k = 1 - Math.exp(-dt * 3.2); for (const d of ['x', 'y', 'w', 'h'] as const) rect[d] = Math.abs(goal[d] - rect[d]) < 0.5 ? goal[d] : mix(rect[d], goal[d], k); }
    draw(ms / 1000);
    raf = requestAnimationFrame(tick);
  }
  const wake = () => { if (still) draw(0); else if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };

  return {
    load(t) {
      // from the end of a film the beads fly home into the heart
      const old = movie && trace && !t && !still ? { ...movie.scenes[moment(s).i] } : null;
      if (old) {
        const { p } = moment(s), c = old.cam(p), pose = [...cuts].reverse().find((x) => x.from <= s) ?? cuts[0];
        parting = { hold: 0, ground: old.ground, labels: [], cam: () => c, frames: [{ from: 0, to: 1, pose: movie!.scenes[pose.scene].frames[pose.frame].pose }] };
      } else parting = null;
      build(t); s = 0; until = old ? total : 0; seek = null; hand = { x: 0, y: 0 }; wake();
    },
    play(on) { playing = on; if (!on) until = s; wake(); },
    go(step, now) {
      if (!movie) return;
      hand = { x: 0, y: 0 };
      const i = clamp(step, 0, leave.length - 1), start = i ? leave[i - 1] : 0;
      until = leave[i];
      if (still) { s = until; draw(0); return; }
      if (now) { s = start; seek = null; } else if (Math.abs(s - start) > 0.05) seek = { from: s, to: start, t: 0 };
      wake();
    },
    scrub(share) { seek = null; s = clamp(share) * total; until = s; if (still) { const m = moment(s); s = leave[m.pass > 0.35 ? m.i + 1 : m.i]; } wake(); },
    drag(dx, dy) { hand.x -= dx * 0.006; hand.y = clamp(hand.y + dy * 0.004, -0.8, 0.8); wake(); },
    size(w, h, r, start) {
      // a new window size counts at once; from the start page to the film the picture glides
      const jump = still || !rect || w !== W || h !== H;
      W = w; H = h; goal = r;
      if (jump) { rect = { ...r }; renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); renderer.setSize(W, H, false); }
      const was = shape;
      if (!start) shape = clamp(r.w / r.h, 0.7, 3.4); else edge = r.x > 0 ? 11 : -11;
      if (movie && trace && Math.abs(was / shape - 1) > 0.12) { const m = moment(s); build(trace); s = arrive[m.i] + m.p * (leave[m.i] - arrive[m.i]) + m.pass * PASS; until = Math.max(s, Math.min(until, total)); }
      wake();
    },
    dispose() { cancelAnimationFrame(raf); labels.forEach((l) => l.el.remove()); renderer.dispose(); },
  };
}
