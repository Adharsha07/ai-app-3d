import {
  Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshBasicMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { at, matt, smooth, solid, TONES } from './blocks';
import { BUILD, free, type Station } from './stations';
import type { Trace } from './trace';

/** The part of the canvas that no text covers, in pixels. */
export interface Free { x: number; y: number; w: number; h: number }
export interface World {
  size(w: number, h: number, free: Free): void;
  /** Build all stations for a question and stand in front of the first one. */
  load(t: Trace): void;
  go(step: number): void;
  play(on: boolean): void;
  /** Look around: how far the pointer was dragged, in pixels. */
  drag(dx: number, dy: number): void;
  dispose(): void;
}
const GAP = 1000, HOP_S = 1.9;
const FLOOR = '#dfe9e7';

export function createWorld(canvas: HTMLCanvasElement, still: boolean, arrived: (step: number) => void): World {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  let ratio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  scene.background = new Color(FLOOR);
  const fog = scene.fog = new Fog(FLOOR, 1100, 2600);
  const pm = new PMREMGenerator(renderer), studio = new RoomEnvironment();
  const env = pm.fromScene(studio, 0.04);
  studio.dispose(); pm.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = 0.4;
  scene.add(new HemisphereLight('#ffffff', '#cfdedb', 1.15));
  const sun = new DirectionalLight('#fff3e2', 1.9);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -480, right: 480, top: 480, bottom: -480, near: 50, far: 1800 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.8; sun.shadow.radius = 5;
  scene.add(sun, sun.target);
  const camera = new PerspectiveCamera(32, 1, 5, 6000);

  const long = GAP * (BUILD.length - 1);
  const floor = new Mesh(new PlaneGeometry(long + 9000, 6000), matt(FLOOR, { roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(floor);
  // one line from the first step to the last: the way of the question
  const flat = (o: Mesh, x: number, y: number, z: number) => { o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); o.receiveShadow = true; scene.add(o); return o; };
  const LANE = 150;
  flat(new Mesh(new PlaneGeometry(long, 12), new MeshBasicMaterial({ color: '#b9cccb' })), long / 2, 0.6, LANE);
  const done = flat(new Mesh(new PlaneGeometry(1, 12), new MeshBasicMaterial({ color: TONES.you.side })), 0, 1, LANE);
  const packet = solid(30, 22, 30, matt(TONES.you.side, { emissive: '#ff4a22', emissiveIntensity: 0.2 }), 7);
  scene.add(at(packet, 0, 16, LANE));

  let stations: Station[] = [];
  const view = { w: 1, h: 1, free: { x: 0, y: 0, w: 1, h: 1 } as Free, to: null as Free | null };
  const look = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0 };
  let step = 0, from = 0, trip = 1, there = 0, clock = 0, where = 0;
  let playing = false, gone = false, frame = 0, before = 0, slow = 16, seen = 0;

  function frameUp(k: number) {
    if (!view.to) return;
    const f = view.free, t = view.to;
    for (const key of ['x', 'y', 'w', 'h'] as const) f[key] = Math.abs(t[key] - f[key]) < 0.5 ? t[key] : f[key] + (t[key] - f[key]) * k;
    camera.setViewOffset(view.w, view.h, view.w / 2 - (f.x + f.w / 2), view.h / 2 - (f.y + f.h / 2), view.w, view.h);
  }
  const settled = () => Math.abs(look.yaw - look.tYaw) + Math.abs(look.pitch - look.tPitch) < 0.002 && (['x', 'y', 'w', 'h'] as const).every((k) => view.free[k] === view.to?.[k]);

  function arrive() { trip = 1; there = still ? 99 : 0; where = step; arrived(step); }

  function draw(t: number) {
    frame = 0;
    const real = Math.min(0.25, (t - before) / 1000 || 0.016);
    before = t;
    const dt = still ? 0 : real;
    // a slow device gets fewer pixels
    if (!still && ++seen > 8) {
      slow += (real * 1000 - slow) * 0.08;
      if (slow > 36 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.75); renderer.setPixelRatio(ratio); slow = 16; seen = 0; }
    }
    if (playing) clock += dt;
    frameUp(still ? 1 : Math.min(1, real * 6));
    for (const [now, to] of [['yaw', 'tYaw'], ['pitch', 'tPitch']] as const) look[now] = still ? look[to] : look[now] + (look[to] - look[now]) * Math.min(1, real * 9);
    if (trip < 1) {
      trip = Math.min(1, trip + dt / HOP_S);
      where = from + (step - from) * smooth(trip);
      if (trip >= 1) arrive();
    } else there += dt;

    const x = where * GAP, hop = trip < 1 ? Math.sin(Math.PI * trip) : 0;
    packet.position.x = x;
    packet.position.y = 16 + Math.abs(Math.sin(where * Math.PI * 5)) * 16 * hop;
    packet.rotation.z = -where * Math.PI * 2.5 * (trip < 1 ? 1 : 0);
    done.scale.x = Math.max(0.01, x); done.position.x = x / 2;
    stations.forEach((s, i) => {
      // only what the camera can see is drawn
      s.group.visible = Math.abs(i - where) < 1.35;
      if (s.group.visible) s.act(still ? 99 : i === step && trip >= 1 ? there : i === step || (i === from && trip >= 1) ? 0 : i < step ? 99 : 0);
    });

    const upright = view.free.w < view.free.h * 1.15;
    const tan = Math.tan((camera.fov * Math.PI) / 360) * 2;
    const fit = Math.max((upright ? 492 : 600) / view.free.w, 430 / view.free.h) * (view.h / tan);
    const far = fit * (1 + hop * 0.32) * (still ? 1 : 1 - 0.035 * smooth(there / 8) * (trip < 1 ? 0 : 1));
    const yaw = look.yaw + (still ? 0 : Math.sin(clock * 0.4) * 0.045) - hop * 0.22 * Math.sign(step - from), pitch = 0.17 + look.pitch + hop * 0.12;
    const to = new Vector3(x, 166, 0);
    camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(far).add(to);
    camera.lookAt(to);
    camera.updateProjectionMatrix();
    fog.near = far * 1.3; fog.far = far * 3;
    sun.position.set(x - 330, 640, 520); sun.target.position.set(x, 80, 0);
    renderer.render(scene, camera);
    if (!still && (trip < 1 || there < (stations[step]?.len ?? 0) + 0.3 || playing || !settled())) wake();
    else if (still && !settled()) wake();
  }
  function wake() { if (!frame && !gone && stations.length) frame = requestAnimationFrame(draw); }
  const clear = () => { stations.forEach((s) => { scene.remove(s.group); free(s.group); }); stations = []; };

  return {
    size(w, h, f) {
      const same = view.to && w === view.w && h === view.h;
      Object.assign(view, { w, h, to: f });
      if (!same) { Object.assign(view.free, f); renderer.setSize(w, h, false); camera.aspect = w / h; frameUp(1); }
      before = performance.now();
      wake();
    },
    load(t) {
      clear();
      stations = BUILD.map((b, i) => { const s = b(t); s.group.position.x = i * GAP; scene.add(s.group); return s; });
      step = from = where = 0; trip = 1; there = still ? 99 : 0;
      before = performance.now();
      wake();
    },
    go(s) {
      const next = Math.max(0, Math.min(BUILD.length - 1, s));
      look.tYaw = look.tPitch = 0;
      from = where; step = next;
      before = performance.now();
      // to the place where we are: it plays again
      if (still || Math.abs(from - next) < 0.001) arrive(); else trip = 0;
      wake();
    },
    play(on) { playing = on; before = performance.now(); wake(); },
    drag(dx, dy) {
      look.tYaw = Math.max(-0.8, Math.min(0.8, look.tYaw - dx * 0.0045));
      look.tPitch = Math.max(-0.12, Math.min(0.6, look.tPitch + dy * 0.0035));
      before = performance.now();
      wake();
    },
    dispose() { gone = true; cancelAnimationFrame(frame); clear(); free(scene); env.dispose(); renderer.dispose(); },
  };
}
