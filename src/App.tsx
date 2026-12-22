import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type PointerEvent as Drag } from 'react';
import { EXAMPLES, URGENT_REPLY } from './help';
import { STEPS } from './steps';
import type { Now, Projector } from './film';
import type { Trace } from './trace';

const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The time line drawn as a heartbeat: one beat for each step. */
function pulse(marks: number[]) {
  let d = 'M0 20';
  for (const m of marks) { const x = m * 1000; d += ` L${x - 13} 20 L${x - 8} 15 L${x - 4} 24 L${x} 3 L${x + 5} 33 L${x + 9} 20`; }
  return `${d} L1000 20`;
}

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null), board = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLElement>(null), top = useRef<HTMLElement>(null);
  const show = useRef<Projector | null>(null);
  const run = useRef<((q: string) => Trace) | null>(null);
  const measure = useRef(() => {});
  const next = useRef<Trace | null | undefined>(undefined);
  const [text, setText] = useState(EXAMPLES[3].text);
  const [t, setT] = useState<Trace | null>(null);
  /** The page where you choose a question comes before the film. */
  const [asking, setAsking] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState<Now>({ step: 0, share: 0, marks: [], ended: false });
  const [open, setOpen] = useState(false);
  const [rested, setRested] = useState(false);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<'loading' | 'on' | 'flat' | 'failed'>('loading');

  useEffect(() => {
    let live = true, stop = () => {};
    (async () => {
      const [{ trace }] = await Promise.all([import('./trace'), document.fonts.load('800 20px "Atkinson Hyperlegible Next Variable"'), document.fonts.load('700 20px "Atkinson Hyperlegible Next Variable"')]);
      if (!live) return;
      run.current = trace;
      setReady(true);
      try {
        const { createProjector } = await import('./film');
        if (!live) return;
        const p = createProjector(canvas.current!, board.current!, still, setNow);
        const fit = () => {
          const f = foot.current!.getBoundingClientRect(), y = top.current!.getBoundingClientRect().bottom - 4, W = window.innerWidth, H = window.innerHeight, start = !!foot.current!.querySelector('form'), side = !!document.querySelector('aside') && f.width < W;
          // on a wide start page the heart has the right half for itself
          p.size(W, H, start && W >= 900 ? { x: W * 0.52, y: H * 0.06, w: W * 0.48, h: H * 0.88 } : { x: 0, y, w: f.width, h: Math.max(150, f.top - y - 12) }, start ? 'start' : side ? 'beside' : 'film');
        };
        measure.current = fit;
        fit();
        const watch = new ResizeObserver(fit);
        watch.observe(foot.current!);
        window.addEventListener('resize', fit);
        stop = () => { watch.disconnect(); window.removeEventListener('resize', fit); p.dispose(); show.current = null; };
        p.load(null);
        show.current = p;
        setState('on');
      } catch (e) { console.warn(e); setState('flat'); }
    })().catch(() => { if (live) setState('failed'); });
    return () => { live = false; stop(); };
  }, []);

  const LAST = t?.urgent ? STEPS.findIndex((s) => s.id === 'gateway') : STEPS.length - 1;
  const at = Math.max(0, Math.min(LAST, now.step - 1)), step = STEPS[at];
  const go = (s: number) => { const to = Math.max(0, Math.min(LAST, s)); if (show.current) show.current.go(to + 1); else setNow((n) => ({ ...n, step: to + 1 })); };
  const ask = (q: string) => {
    if (!run.current || !q.trim()) return;
    next.current = run.current(q.trim());
    setText(q); setT(next.current); setAsking(false); setOpen(false); setRested(false); show.current?.rest(false); setPlaying(!still && !!show.current);
    if (!show.current) setNow((n) => ({ ...n, step: 1 }));
  };
  const again = () => { next.current = null; setT(null); setPlaying(false); setAsking(true); setOpen(false); };
  // the film is made once the words below it have their size
  useLayoutEffect(() => {
    const p = show.current;
    if (next.current === undefined || !p) return;
    measure.current();
    const film = next.current;
    next.current = undefined;
    const start = () => { p.load(film); p.play(!!film && !still); if (film && still) p.go(1); };
    if (still) { start(); return; }
    // the words are on screen before the work begins
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(start); });
    return () => cancelAnimationFrame(frame);
  }, [t, asking]);
  const toggle = () => { if (!playing && now.ended) show.current?.go(1); show.current?.play(!playing); setPlaying(!playing); };
  useEffect(() => { if (now.ended && playing) { setPlaying(false); show.current?.play(false); } }, [now.ended, playing]);

  const hand = useRef<{ x: number; y: number } | null>(null);
  const drag = {
    onPointerDown: (e: Drag) => { hand.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); },
    onPointerMove: (e: Drag) => { const h = hand.current; if (!h) return; show.current?.drag(e.clientX - h.x, e.clientY - h.y); hand.current = { x: e.clientX, y: e.clientY }; },
    onPointerUp: () => { hand.current = null; },
    onPointerCancel: () => { hand.current = null; },
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const on = e.target as HTMLElement;
      if (e.key === 'Escape') setOpen(false);
      if (asking || on.closest('input, pre')) return;
      if (e.key === 'ArrowRight') go(at + 1);
      if (e.key === 'ArrowLeft') go(at - 1);
      if (e.key === ' ' && !still && !on.closest('button')) { e.preventDefault(); toggle(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const line = pulse(now.marks.slice(1));
  return (
    <div className={`app ${state} ${asking ? 'asking' : ''} ${open ? 'open' : ''}`}>
      <canvas ref={canvas} aria-hidden="true" {...drag} />
      <div ref={board} className="board" aria-hidden="true" />
      <header ref={top}>
        <h1>Inside an AI application</h1>
        {!asking ? <button className="ghost" onClick={again}>New question</button>
          : !still && state === 'on' && <button className="ghost" onClick={() => { show.current?.rest(!rested); setRested(!rested); }}>{rested ? 'Start motion' : 'Stop motion'}</button>}
      </header>
      <main ref={foot} className="foot">
        {asking ? (
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); ask(text); }}>
            <h2>Ask a clinic’s AI. Then travel with your words.</h2>
            <label htmlFor="q">Your question</label>
            <div className="row">
              <input id="q" value={text} onChange={(e) => setText(e.target.value)} maxLength={120} autoComplete="off" enterKeyHint="go" />
              <button className="solid" disabled={!ready}>{ready ? 'Follow it' : 'Loading…'}</button>
            </div>
            <div className="picks" role="group" aria-label="Questions to try">
              {EXAMPLES.map((x) => <button type="button" className="ghost" key={x.label} disabled={!ready} onClick={() => ask(x.text)}>{x.label}</button>)}
            </div>
            <p className="fine">The clinic is made up. This is a demo to learn from, not medical advice. Everything stays in your browser.</p>
            {state === 'failed' && <p role="alert">Something could not be loaded. Please reload the page.</p>}
          </form>
        ) : t && (
          <>
            <div className="words" key={at} role="status">
              <h2>{step.title}</h2>
              <p>{t.urgent && at === LAST && <b className="alarm">{URGENT_REPLY} </b>}{step.plain(t)}</p>
            </div>
            <div className="nav">
              <button className="ghost" onClick={() => go(at - 1)} disabled={at === 0}>Back</button>
              {!still && <button className="ghost play" onClick={toggle}>{playing ? 'Pause' : 'Play'}</button>}
              {at < LAST ? <button className="ghost next" onClick={() => go(at + 1)}>Next</button> : <button className="solid next" onClick={again}>Ask again</button>}
              <button className="ghost how" aria-expanded={open} onClick={() => { setOpen(!open); setPlaying(false); show.current?.play(false); }}>Details</button>
            </div>
            <div className="time">
              <svg viewBox="0 0 1000 36" preserveAspectRatio="none" aria-hidden="true">
                <path d={line} />
                <path d={line} className="done" style={{ clipPath: `inset(-4px ${100 - now.share * 100}% -4px 0)` }} />
              </svg>
              <i style={{ left: `${now.share * 100}%` }} />
              <input type="range" min={0} max={1000} step={1} value={Math.round(now.share * 1000)} aria-label="Move through the film" aria-valuetext={`Step ${at + 1} of ${LAST + 1}: ${step.title}`}
                onChange={(e) => { setPlaying(false); show.current?.play(false); show.current?.scrub(+e.target.value / 1000); }} />
            </div>
          </>
        )}
      </main>
      {open && !asking && t && (
        <aside aria-label="Details of this step">
          <button className="ghost" autoFocus onClick={() => setOpen(false)}>Close</button>
          <h3>{step.title}</h3>
          <p className="tech">{step.tech}</p>
          <dl>{step.full(t).map(([lead, text]) => <div key={lead}><dt>{lead}</dt><dd>{text}</dd></div>)}</dl>
          <h4>The real values</h4>
          <pre tabIndex={0}>{step.data(t)}</pre>
        </aside>
      )}
    </div>
  );
}
