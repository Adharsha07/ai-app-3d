import { PAGES, SUBJECTS } from './help';
import { CONTEXT, FLOOR, WORDS, type Trace } from './trace';

export interface Step {
  id: string;
  title: string;
  /** The usual technical name. */
  tech: string;
  plain: (t: Trace) => string;
  technical: (t: Trace) => string;
  /** The real values behind the picture. */
  data: (t: Trace) => string;
}

const KINDS: Record<string, string> = { EMAIL: 'an email address', CARD: 'a card number', PHONE: 'a phone number', 'PATIENT NO': 'a patient number', 'BIRTH DATE': 'a date of birth' };
const used = (t: Trace) => t.hits.filter((h) => h.used);
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const pct = (p: number) => `${(p * 100).toFixed(p < 0.01 ? 2 : 0)}%`;

export const STEPS: Step[] = [
  {
    id: 'request', title: 'Your words leave your screen', tech: 'HTTP request, JSON',
    plain: () => 'The AI is not in your browser. The app packs your words into a small message and sends them to its server.',
    technical: () => 'The client sends a POST request with a JSON body. “stream” asks the server to send the answer in pieces, as it is written.',
    data: (t) => `POST /chat\n${JSON.stringify({ message: t.question, session: 's-4821', stream: true }, null, 2)}`,
  },
  {
    id: 'gateway', title: 'A quick check before any AI', tech: 'API gateway, auth, triage rules, PHI filter',
    plain: (t) => (t.urgent
      ? `Ordinary code reads your words first. It found “${t.urgent}”, which may be an emergency. So it stops here and never asks the AI.`
      : `Ordinary code reads your words first. Is it urgent? Is something private in it? ${t.hidden.length ? `It hid ${t.hidden.length === 1 ? KINDS[/\[([A-Z ]+)\]/.exec(t.masked)?.[1] ?? ''] ?? 'a private detail' : `${t.hidden.length} private details`}, so the AI never sees ${t.hidden.length === 1 ? 'it' : 'them'}.` : 'This time there was nothing to hide.'}`),
    technical: () => 'Session check, rate limiter, red-flag rules for emergencies, then pattern matching for health identifiers (PHI), which are replaced by placeholders. All of this is deterministic code, not a model. Real clinics use much longer rule lists, tested by medical staff.',
    data: (t) => `session: valid (demo)\nrate:    1 of 20 per minute (demo)\nurgent:  ${t.urgent ? `yes, “${t.urgent}”` : 'no'}\nhidden:  ${t.hidden.length}\n${t.urgent ? 'result:  stopped, emergency advice shown' : `text:    ${t.masked}`}`,
  },
  {
    id: 'tokens', title: 'Words turn into numbers', tech: 'Tokenizer, byte pair encoding',
    plain: (t) => `An AI model can’t read letters. Your question is cut into ${many(t.tokens.length, 'piece')}, called tokens, and each piece is swapped for its fixed number.`,
    technical: () => 'These are the real token ids of r50k_base, the public tokenizer of GPT-2 and GPT-3, with 50,257 entries. Newer models use bigger lists, but work the same way. A space usually belongs to the word after it.',
    data: (t) => t.tokens.map((x) => `${String(x.id).padStart(5)}  ${JSON.stringify(x.text)}`).join('\n'),
  },
  {
    id: 'numbers', title: 'Your meaning gets a shape', tech: 'Embedding model',
    plain: (t) => (t.matched.length ? `The app works out what your question is about. ${t.matched.map((m) => `“${m}”`).join(', ')} ${t.matched.length === 1 ? 'makes' : 'make'} these petals long. The same meaning in other words gives nearly the same shape.` : 'The app works out what your question is about. It knows none of these words, so every petal stays short.'),
    technical: () => `A real embedding model has learned hundreds to thousands of numbers that have no names. This demo uses ${SUBJECTS.length} named ones and a hand-made word list, scaled to length 1, so that you can check each value. Every petal is one number; a zero is still drawn as a short petal.`,
    data: (t) => SUBJECTS.map((s, i) => `${s.padEnd(9)} ${t.vector[i].toFixed(2)}`).join('\n'),
  },
  {
    id: 'search', title: 'It looks for the same shape', tech: 'Vector search, retrieval',
    plain: (t) => (used(t).length ? `Every page of the clinic has a shape too. The app lays yours over each of them and takes the ${used(t).length === 1 ? 'one' : used(t).length} most alike.` : 'Every page of the clinic has a shape too. None of them looks like yours, so the app takes none.'),
    technical: () => `Hybrid search over ${PAGES.length} pages: ${1 - WORDS} × cosine similarity + ${WORDS} × share of equal words. A page needs at least ${FLOOR.toFixed(2)}. Each petal is one of the 8 numbers of a page, so equal shapes mean a high cosine similarity.`,
    data: (t) => ['page                 near  same  score', ...t.hits.map((h) => `${h.page.title.padEnd(19)} ${h.near.toFixed(2)}  ${h.same.toFixed(2)}  ${h.score.toFixed(2)}${h.used ? ' ✓' : ''}`)].join('\n'),
  },
  {
    id: 'prompt', title: 'One long thread of text', tech: 'Prompt, context window',
    plain: (t) => `The model remembers nothing about this clinic. So the app joins the clinic’s rules (grey), ${used(t).length ? 'the pages it found (green)' : 'no pages this time'} and your question (orange) into one text.`,
    technical: (t) => `System instructions, retrieved passages and the user message, in this order. Together ${t.tokensIn} tokens; the context window of this example holds ${CONTEXT.toLocaleString('en')}. Large models today hold far more.`,
    data: (t) => t.parts.map((p) => `### ${p.title} (${p.tokens.length})\n${p.text}`).join('\n\n'),
  },
  {
    id: 'model', title: 'This is what the model sees', tech: 'Transformer layers, attention',
    plain: (t) => `You are inside that thread now. The model takes in all ${t.tokensIn} pieces at once, layer by layer. The orange beams show where it looks to find its next words.`,
    technical: () => 'In a transformer, attention mixes information between tokens and each layer refines it. The 6 rings stand for layers; a real model has dozens. The beams are real for the tiny model on this page, which finds the same words again and reads on from there.',
    data: (t) => `tokens in: ${t.tokensIn}\nlooks back at:\n${t.turns.slice(0, 5).map((x) => (x.from ? `  ${t.parts[x.from.part].title}, token ${x.from.at + 1}: ${JSON.stringify(t.parts[x.from.part].tokens[x.from.at].text)}` : '  the end of a text')).join('\n')}`,
  },
  {
    id: 'word', title: 'The answer grows word by word', tech: 'Next-token prediction, decoding',
    plain: (t) => `At every fork the model gives each possible next word a chance. The likeliest one grows on, the others wither. This answer took ${many(t.tokensOut, 'fork')}.`,
    technical: () => 'Greedy decoding: always the likeliest token. The chances are worked out live by a tiny model that counts which token follows which in the prompt’s pages. A real model calculates them with billions of learned numbers, and can also pick at random for variety.',
    data: (t) => t.turns.map((x) => x.choices.slice(0, 3).map((c) => `${JSON.stringify(c.text)} ${pct(c.p)}`).join('  ')).join('\n'),
  },
  {
    id: 'check', title: 'Can every word be traced back?', tech: 'Output guardrails, grounding',
    plain: (t) => (t.source ? 'An AI can sound right and be wrong, which is dangerous in health care. So ordinary code follows the answer back to the clinic’s page. Too few threads, and you would never see it.' : 'No page helped, so only the clinic’s own fixed text is allowed. Ordinary code checks that the model made nothing up.'),
    technical: () => 'Each thread joins a token of the answer to the token in the source it was read from. The check itself is the share of each sentence’s content words that occur in the source; it needs at least 80%. Real apps often add a second model as a judge, and filters for harmful text.',
    data: (t) => t.claims.map((c) => (t.source ? `${pct(c.share).padStart(4)}  ${c.text}` : ` own  ${c.text}`)).join('\n') + `\nresult: ${t.passed ? 'passed' : 'failed'}`,
  },
  {
    id: 'answer', title: 'And back to you', tech: 'Streaming, logging',
    plain: () => 'You get the answer together with its source, so you can check it yourself. The app keeps a short note of what happened, without your private details.',
    technical: () => 'Server-sent events carry the tokens to the client. The log keeps token counts, page ids and the result of the check. Tokens in and out are also what a model provider charges for. Apps that check first, like this one, hold the text back until the check has passed.',
    data: (t) => JSON.stringify({ tokens_in: t.tokensIn, tokens_out: t.tokensOut, pages: used(t).map((h) => h.page.id), source: t.source?.id ?? null, check: t.passed ? 'passed' : 'failed' }, null, 2),
  },
];
