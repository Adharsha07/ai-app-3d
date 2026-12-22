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
    id: 'request', title: 'The app sends your question', tech: 'HTTP request, JSON',
    plain: () => 'The window you type in is only the front. It packs your question into a small message and sends it to the app’s server. The AI model is not in your browser.',
    technical: () => 'The client sends a POST request with a JSON body. “stream” asks the server to send the answer in pieces, as it is written.',
    data: (t) => `POST /chat\n${JSON.stringify({ message: t.question, session: 's-4821', stream: true }, null, 2)}`,
  },
  {
    id: 'gateway', title: 'The server checks it first', tech: 'API gateway, auth, triage rules, PHI filter',
    plain: (t) => (t.urgent
      ? `Before any AI is involved, ordinary code looks for words that sound like an emergency. It found “${t.urgent}”, so your question stops here. The app shows what to do right away and never asks the AI.`
      : `Before any AI is involved, ordinary code checks who is asking, whether it sounds like an emergency, and whether private details should be hidden. ${t.hidden.length ? `Here it hid ${t.hidden.length === 1 ? KINDS[/\[([A-Z ]+)\]/.exec(t.masked)?.[1] ?? ''] ?? 'a private detail' : `${t.hidden.length} private details`}, so the model never sees ${t.hidden.length === 1 ? 'it' : 'them'}.` : 'There was nothing to hide this time.'}`),
    technical: () => 'Session check, rate limiter, red-flag rules for emergencies, then pattern matching for health identifiers (PHI), which are replaced by placeholders. All of this is deterministic code, not a model. Real clinics use much longer rule lists, tested by medical staff.',
    data: (t) => `session: valid (demo)\nrate:    1 of 20 per minute (demo)\nurgent:  ${t.urgent ? `yes, “${t.urgent}”` : 'no'}\nhidden:  ${t.hidden.length}\n${t.urgent ? 'result:  stopped, emergency advice shown' : `text:    ${t.masked}`}`,
  },
  {
    id: 'tokens', title: 'The text is cut into tokens', tech: 'Tokenizer, byte pair encoding',
    plain: (t) => `A model can’t read letters. The text is cut into pieces called tokens, and each piece has a fixed number. Common words are one piece, rare words are several. Your question became ${many(t.tokens.length, 'token')}.`,
    technical: () => 'These are the real token ids of r50k_base, the public tokenizer of GPT-2 and GPT-3, with 50,257 entries. Newer models use bigger lists, but work the same way. A space usually belongs to the word after it.',
    data: (t) => t.tokens.map((x) => `${String(x.id).padStart(5)}  ${JSON.stringify(x.text)}`).join('\n'),
  },
  {
    id: 'numbers', title: 'Its meaning becomes numbers', tech: 'Embedding model',
    plain: (t) => (t.matched.length ? `The app turns the meaning of the question into a list of numbers. Questions that mean similar things get similar numbers, even in other words. Here ${t.matched.map((m) => `“${m}”`).join(', ')} set the numbers.` : 'The app turns the meaning of the question into a list of numbers. This demo’s small list knows none of these words, so every number stays at zero.'),
    technical: () => `A real embedding model has learned hundreds to thousands of numbers that have no names. This demo uses ${SUBJECTS.length} named ones and a hand-made word list, scaled to length 1, so that you can check each value.`,
    data: (t) => SUBJECTS.map((s, i) => `${s.padEnd(9)} ${t.vector[i].toFixed(2)}`).join('\n'),
  },
  {
    id: 'search', title: 'It finds the pages that fit', tech: 'Vector search, retrieval',
    plain: (t) => (used(t).length ? `Every help page was turned into numbers long before you asked. Each ball is one page, and pages about the same thing lie close together. Your question lands among them, and the app takes the best ${used(t).length}.` : 'Every help page was turned into numbers long before you asked. Each ball is one page. Your question is not close to any of them, so the app takes none.'),
    technical: () => `Hybrid search over ${PAGES.length} pages: ${1 - WORDS} × cosine similarity + ${WORDS} × share of equal words. A page needs at least ${FLOOR.toFixed(2)}. The cube shows the 8 numbers as a place between 8 corners; nearness in it is only a hint.`,
    data: (t) => ['page                 near  same  score', ...t.hits.map((h) => `${h.page.title.padEnd(19)} ${h.near.toFixed(2)}  ${h.same.toFixed(2)}  ${h.score.toFixed(2)}${h.used ? ' ✓' : ''}`)].join('\n'),
  },
  {
    id: 'prompt', title: 'Everything goes into one text', tech: 'Prompt, context window',
    plain: (t) => `The model remembers nothing about this clinic. So the app writes one long text: the rules, ${used(t).length ? 'the pages it found' : 'no pages this time'}, and your question. The model only knows what is in this text and what it learned in training.`,
    technical: (t) => `System instructions, retrieved passages and the user message, in this order. Together ${t.tokensIn} tokens; the context window of this example holds ${CONTEXT.toLocaleString('en')}. Large models today hold far more.`,
    data: (t) => t.parts.map((p) => `### ${p.title} (${p.tokens.length})\n${p.text}`).join('\n\n'),
  },
  {
    id: 'model', title: 'The model reads it all at once', tech: 'Transformer layers, attention',
    plain: (t) => `All ${t.tokensIn} tokens go up through the layers of the model together. In each layer every token looks back at the ones that matter to it. The red arcs show what the last word looks at: the words it is about to use.`,
    technical: () => 'In a transformer, attention mixes information between tokens and each layer refines it. This picture has 6 layers and a real model has dozens. The arcs are real for the tiny model on this page, which finds the same words again and reads on from there.',
    data: (t) => `tokens in: ${t.tokensIn}\nlooks back at:\n${t.turns.slice(0, 5).map((x) => (x.from ? `  ${t.parts[x.from.part].title}, token ${x.from.at + 1}: ${JSON.stringify(t.parts[x.from.part].tokens[x.from.at].text)}` : '  the end of a text')).join('\n')}`,
  },
  {
    id: 'word', title: 'It picks the next word, again and again', tech: 'Next-token prediction, decoding',
    plain: (t) => `The model writes one token at a time. It gives every possible next token a chance, one is picked and added, and it all starts again. This answer took ${t.tokensOut} rounds. The last one means “I am done”.`,
    technical: () => 'Greedy decoding: always the likeliest token. The chances are worked out live by a tiny model that counts which token follows which in the prompt’s pages. A real model calculates them with billions of learned numbers, and can also pick at random for variety.',
    data: (t) => t.turns.map((x) => x.choices.slice(0, 3).map((c) => `${JSON.stringify(c.text)} ${pct(c.p)}`).join('  ')).join('\n'),
  },
  {
    id: 'check', title: 'The answer is checked', tech: 'Output guardrails, grounding',
    plain: (t) => (t.source ? 'A model can write things that sound right and are wrong, which is dangerous in health care. So ordinary code compares each sentence with the page it came from. If too little of it is there, the answer is not shown.' : 'No page helped, so the only answer allowed is the clinic’s own text for that. The app checks that the model used exactly this text and made nothing up.'),
    technical: () => 'Share of each sentence’s content words that occur in the source passage; it needs at least 80%. Real apps often add a second model as a judge, and filters for harmful text.',
    data: (t) => t.claims.map((c) => (t.source ? `${pct(c.share).padStart(4)}  ${c.text}` : ` own  ${c.text}`)).join('\n') + `\nresult: ${t.passed ? 'passed' : 'failed'}`,
  },
  {
    id: 'answer', title: 'You read the answer', tech: 'Streaming, logging',
    plain: () => 'The answer appears in the window piece by piece, with its source, so you can check it yourself. The app also writes down what happened, without your private details, so that people can find mistakes and improve it.',
    technical: () => 'Server-sent events carry the tokens to the client. The log keeps token counts, page ids and the result of the check. Tokens in and out are also what a model provider charges for. Apps that check first, like this one, hold the text back until the check has passed.',
    data: (t) => JSON.stringify({ tokens_in: t.tokensIn, tokens_out: t.tokensOut, pages: used(t).map((h) => h.page.id), source: t.source?.id ?? null, check: t.passed ? 'passed' : 'failed' }, null, 2),
  },
];
