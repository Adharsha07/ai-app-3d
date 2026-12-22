import { Tiktoken } from 'js-tiktoken/lite';
import ranks from 'js-tiktoken/ranks/r50k_base';
import { cosine, createEmbedder } from './sim/embed';
import { tokenize } from './sim/text';
import { FALLBACK, LEXICON, PAGES, RULES, SUBJECTS, URGENT, type Page } from './help';

/**
 * One question on its way through an AI application, worked out for real: the tokens come from the public tokenizer of
 * GPT-2 and GPT-3, the scores and counts from the numbers in `help.ts`, and the next words from a very small language
 * model that counts which token follows which. Nothing here is a recording.
 */
export interface Token { id: number; text: string }
/** How near a page is in meaning (`near`), how many words it shares (`same`), and both together. */
export interface Hit { page: Page; near: number; same: number; score: number; used: boolean }
export interface Part { kind: 'rules' | 'page' | 'question'; title: string; text: string; tokens: Token[] }
export interface Choice { text: string; p: number }
/** One turn of the model: the candidates it weighed, and where in the prompt the likeliest one was read. */
export interface Turn { token: Token; choices: Choice[]; from: { part: number; at: number } | null }
export interface Claim { text: string; share: number; page: Page | null }
export interface Trace {
  question: string;
  /** The words that sounded like an emergency. Then the question ends at the checks and never reaches the AI. */
  urgent: string | null;
  masked: string;
  hidden: string[];
  tokens: Token[];
  vector: number[];
  matched: string[];
  hits: Hit[];
  parts: Part[];
  turns: Turn[];
  answer: string;
  source: Page | null;
  claims: Claim[];
  passed: boolean;
  tokensIn: number;
  tokensOut: number;
}

/** A page needs at least this score to be shown to the model. */
export const FLOOR = 0.5;
export const TOP = 3;
/** Search by meaning finds other words for the same thing; a share for equal words keeps it exact. */
export const WORDS = 0.3;
/** The end of a text is a token too: it is how a model says that it is done. */
const END = 50256;
export const CONTEXT = 1024;

const bpe = new Tiktoken(ranks);
export const toTokens = (text: string): Token[] => bpe.encode(text).map((id) => ({ id, text: bpe.decode([id]) }));

const embed = createEmbedder(SUBJECTS, LEXICON);
export const PLACES = PAGES.map((page) => ({ page, vector: embed(`${page.title}. ${page.text}`).vector }));

/** Private details never leave the app. */
export function mask(text: string) {
  const hidden: string[] = [];
  const swap = (kind: string) => (found: string) => { hidden.push(found); return `[${kind}]`; };
  const masked = text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]*\w/g, swap('EMAIL'))
    .replace(/\b(?:\d[ -]?){13,16}\b/g, swap('CARD'))
    .replace(/\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b/g, swap('BIRTH DATE'))
    .replace(/\b\d{4}-\d{4}\b|(?<=(?:patient|insurance) (?:number|no\.?|id) (?:is )?)[\w-]*\d[\w-]*/gi, swap('PATIENT NO'))
    .replace(/\+?\d[\d ()-]{7,}\d/g, swap('PHONE'));
  return { masked, hidden };
}

/** The very small language model: how often each token follows the two before it, counted in the pages it was given. */
function generate(texts: { part: number; tokens: Token[]; weight: number }[]): Turn[] {
  const turns: Turn[] = [];
  const START = -1;
  let a = START, b = START;
  while (turns.length < 60) {
    const seen = new Map<number, { score: number; from: { part: number; at: number } | null }>();
    for (const { part, tokens, weight } of texts) {
      const ids = [START, START, ...tokens.map((t) => t.id), END];
      for (let i = 2; i < ids.length; i++) {
        const near = (ids[i - 1] === b ? (ids[i - 2] === a ? 1 : 0.12) : 0) + 0.0015;
        const was = seen.get(ids[i]) ?? { score: 0, from: null };
        if (near > 0.1 && (!was.from || near === 1.0015)) was.from = i - 2 < tokens.length ? { part, at: i - 2 } : null;
        was.score += near * weight;
        seen.set(ids[i], was);
      }
    }
    const sum = [...seen.values()].reduce((s, v) => s + v.score, 0);
    const ranked = [...seen].sort((x, y) => y[1].score - x[1].score || x[0] - y[0]);
    const name = (id: number) => (id === END ? '(end)' : bpe.decode([id]));
    const [id, { from }] = ranked[0];
    turns.push({ token: { id, text: name(id) }, choices: ranked.slice(0, 4).map(([x, v]) => ({ text: name(x), p: v.score / sum })), from });
    if (id === END) break;
    [a, b] = [b, id];
  }
  return turns;
}

const sentences = (text: string) => text.split(/(?<=[.!?])\s+/).filter(Boolean);

export function trace(question: string): Trace {
  const { masked, hidden } = mask(question);
  const tokens = toTokens(masked);
  // the mask itself says nothing about the subject
  const about = masked.replace(/\b(?:my (?:email|card|phone|patient|insurance)(?: number| no| id)? is|i was born on)\b/gi, ' ').replace(/\[[A-Z ]+\]/g, ' ');
  const { vector, matched } = embed(about);
  const asked = [...new Set(tokenize(about))];
  const hits: Hit[] = PLACES.map(({ page, vector: v }) => {
    const near = cosine(vector, v);
    const has = new Set(tokenize(`${page.title} ${page.text}`));
    const same = asked.filter((w) => has.has(w)).length / Math.max(1, asked.length);
    return { page, near, same, score: (1 - WORDS) * near + WORDS * same, used: false };
  })
    .sort((x, y) => y.score - x.score || x.page.id.localeCompare(y.page.id)).slice(0, 5);
  hits.forEach((h, i) => { h.used = i < TOP && h.score >= FLOOR; });
  const used = hits.filter((h) => h.used);

  const parts: Part[] = [
    { kind: 'rules', title: 'Rules of the clinic', text: `${RULES} ${FALLBACK}`, tokens: [] },
    ...used.map((h) => ({ kind: 'page' as const, title: `Page: ${h.page.title}`, text: h.page.text, tokens: [] })),
    { kind: 'question', title: 'Your question', text: masked, tokens: [] },
  ];
  parts.forEach((p) => { p.tokens = toTokens(p.text); });

  const turns = generate(used.length
    ? used.map((h, i) => ({ part: i + 1, tokens: parts[i + 1].tokens, weight: h.score ** 4 }))
    : [{ part: 0, tokens: toTokens(FALLBACK), weight: 1 }]);
  if (!used.length) {
    // the way out is the last part of the rules
    const shift = parts[0].tokens.length - toTokens(` ${FALLBACK}`).length;
    turns.forEach((t) => { if (t.from) t.from.at += shift; });
  }
  const answer = bpe.decode(turns.filter((t) => t.token.id !== END).map((t) => t.token.id));

  const claims = sentences(answer).map((text): Claim => {
    const mine = tokenize(text);
    const best = used.map((h) => { const has = new Set(tokenize(h.page.text)); return { page: h.page, share: mine.filter((w) => has.has(w)).length / Math.max(1, mine.length) }; })
      .sort((x, y) => y.share - x.share)[0];
    return { text, share: best?.share ?? 0, page: best?.page ?? null };
  });
  return {
    question, urgent: URGENT.exec(question)?.[0] ?? null, masked, hidden, tokens, vector, matched: matched.map((m) => m.word), hits, parts, turns, answer, claims,
    source: used.length ? claims[0]?.page ?? null : null,
    passed: used.length ? claims.every((c) => c.share >= 0.8) : answer === FALLBACK,
    tokensIn: parts.reduce((n, p) => n + p.tokens.length, 0), tokensOut: turns.length,
  };
}
