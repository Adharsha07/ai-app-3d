import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent as Drag } from 'react';
import { EXAMPLES, URGENT_REPLY } from './help';
import { STEPS } from './steps';
import type { Trace } from './trace';
import type { World } from './world';

const HOSPITAL = 'https://adharsha07.github.io/ai-hospital-3d/';
const END = STEPS.length - 1;
/** An emergency ends at the checks. */
const lastOf = (t: Trace | null) => (t?.urgent ? STEPS.findIndex((s) => s.id === 'gateway') : END);
/** Time to read the plain words, after a look at the picture. */
const stayMs = (text: string) => Math.max(8000, 3500 + (text.split(/\s+/).length / 200) * 60_000);
const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const card = useRef<HTMLElement>(null);
  const top = useRef<HTMLElement>(null);
  const world = useRef<World | null>(null);
  const run = useRef<((q: string) => Trace) | null>(null);
  const [text, setText] = useState(EXAMPLES[0].text);
  const [t, setT] = useState<Trace | null>(null);
  /** -1 is the page where you choose a question. */
  const [to, setTo] = useState(-1);
  const LAST = lastOf(t);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [state, setState] = useState<'loading' | 'on' | 'flat' | 'failed'>('loading');

  useEffect(() => {
    let live = true;
    let stop = () => {};
    (async () => {
      const [{ trace }] = await Promise.all([
        import('./trace'),
        document.fonts.load('700 20px "Atkinson Hyperlegible Next Variable"'), document.fonts.load('500 20px "Atkinson Hyperlegible Mono Variable"'),
      ]);
      if (!live) return;
      run.current = trace;
      const first = trace(EXAMPLES[0].text);
      setT(first);
      try {
        const { createWorld } = await import('./world');
        if (!live) return;
        const w = createWorld(canvas.current!, still, setAt);
        const measure = () => {
          const c = card.current!.getBoundingClientRect(), h = top.current!.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
          // the text is at the side on a wide screen and at the bottom on a narrow one
          w.size(W, H, c.width < W * 0.6 ? { x: c.right, y: h.bottom, w: W - c.right, h: H - h.bottom } : { x: 0, y: h.bottom, w: W, h: Math.max(150, c.top - h.bottom) });
        };
        measure();
        const watch = new ResizeObserver(measure);
        watch.observe(card.current!);
        window.addEventListener('resize', measure);
        stop = () => { watch.disconnect(); window.removeEventListener('resize', measure); w.dispose(); world.current = null; };
        w.load(first);
        world.current = w;
        setState('on');
      } catch { setState('flat'); }
    })().catch(() => { if (live) setState('failed'); });
    return () => { live = false; stop(); };
  }, []);

  const go = useCallback((s: number) => { setTo(s); if (world.current) world.current.go(s); else setAt(s); }, []);
  const ask = (q: string) => {
    if (!run.current || !q.trim()) return;
    const next = run.current(q.trim());
    setText(q); setT(next); setAt(0);
    world.current?.load(next);
    setPlaying(!still);
    setTo(0);
  };
  const choose = () => { setPlaying(false); setTo(-1); setAt(0); world.current?.go(0); };
  const jump = (s: number) => go(Math.max(0, Math.min(LAST, s)));

  const step = STEPS[at];
  const there = to === at;
  const words = useMemo(() => (t ? step.plain(t) : ''), [t, step]);
  useEffect(() => { world.current?.play(playing); }, [playing, state]);
  useEffect(() => {
    if (!playing || !there) return;
    if (at === LAST) { const end = window.setTimeout(() => setPlaying(false), 6000); return () => window.clearTimeout(end); }
    // the eighth picture has the most to show
    const wait = window.setTimeout(() => go(at + 1), Math.max(stayMs(words), step.id === 'word' && t ? 6500 + t.turns.length * 280 : 0));
    return () => window.clearTimeout(wait);
  }, [playing, there, at, words, step, t, go, LAST]);

  const hand = useRef<{ x: number; y: number } | null>(null);
  const drag = {
    onPointerDown: (e: Drag) => { hand.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); },
    onPointerMove: (e: Drag) => { const h = hand.current; if (!h) return; world.current?.drag(e.clientX - h.x, e.clientY - h.y); hand.current = { x: e.clientX, y: e.clientY }; },
    onPointerUp: () => { hand.current = null; },
    onPointerCancel: () => { hand.current = null; },
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (to < 0 || (e.target as HTMLElement).closest('input, pre')) return;
      if (e.key === 'ArrowRight' && to < LAST) jump(to + 1);
      if (e.key === 'ArrowLeft' && to > 0) jump(to - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  return (
    <div className={`app ${state}`}>
      <canvas ref={canvas} aria-hidden="true" {...drag} />
      <header ref={top}>
        <h1>Inside an AI application</h1>
        {to >= 0 && t ? <button className="btn" onClick={choose}>New question</button> : <a href={HOSPITAL}>The same idea as a hospital</a>}
      </header>
      <main ref={card} className="card">
        {to < 0 ? (
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); ask(text); }}>
            <h2>What happens when you ask an AI app something?</h2>
            <p>This is the help assistant of a made-up clinic. Ask it something and follow your question through all {STEPS.length} steps, with the real values of each.</p>
            <label htmlFor="q">Your question</label>
            <div className="row">
              <input id="q" value={text} onChange={(e) => setText(e.target.value)} maxLength={140} autoComplete="off" enterKeyHint="go" />
              <button className="btn main" disabled={!t}>{t ? 'Follow it' : 'Loading…'}</button>
            </div>
            <div className="picks" role="group" aria-label="Questions to try">
              {EXAMPLES.map((x) => <button type="button" key={x.label} disabled={!t} onClick={() => ask(x.text)}>{x.label}</button>)}
            </div>
            <p className="tech">A demo to learn from, not medical advice. Everything stays in your browser.</p>
            {state === 'failed' && <p role="alert">Something could not be loaded. Please reload the page.</p>}
          </form>
        ) : t && (
          <>
            <ol className="dots" aria-label="Steps">
              {STEPS.map((s, i) => <li key={s.id}><button className={i <= at ? 'got' : ''} aria-current={i === to ? 'step' : undefined} aria-label={`Step ${i + 1}: ${s.title}`} title={s.title} disabled={i > LAST} onClick={() => jump(i)}>{i + 1}</button></li>)}
            </ol>
            <div className="words" key={at}>
              <div role="status">
                <h2>{step.title}</h2>
                {t.urgent && at === LAST && <p className="alarm">{URGENT_REPLY}</p>}
                <p>{words}</p>
              </div>
              <p className="tech"><b>{step.tech}.</b> {step.technical(t)}</p>
              <details>
                <summary>See the data</summary>
                <pre tabIndex={0}>{step.data(t)}</pre>
              </details>
            </div>
            <div className="nav">
              <button className="btn" onClick={() => jump(to - 1)} disabled={to === 0}>Back</button>
              {!still && <button className="btn" onClick={() => { if (!playing && at === LAST) jump(0); setPlaying(!playing); }}>{playing ? 'Pause' : 'Play'}</button>}
              {to < LAST ? <button className="btn main" onClick={() => jump(to + 1)}>Next step</button> : <button className="btn main" onClick={choose}>Ask something else</button>}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
