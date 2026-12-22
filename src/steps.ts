import { FALLBACK, PAGES, SUBJECTS } from './help';
import { CONTEXT, FLOOR, TOP, WORDS, type Trace } from './trace';

export interface Step {
  id: string;
  title: string;
  /** The usual technical name. */
  tech: string;
  /** What you see, in a few words. */
  plain: (t: Trace) => string;
  /** Everything there is to know about this step: a short lead and the point itself. */
  full: (t: Trace) => [string, string][];
  /** The real values behind the picture. */
  data: (t: Trace) => string;
}

const KINDS: Record<string, string> = { EMAIL: 'an email address', CARD: 'a card number', PHONE: 'a phone number', 'PATIENT NO': 'a patient number', 'BIRTH DATE': 'a date of birth' };
const used = (t: Trace) => t.hits.filter((h) => h.used);
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const pct = (p: number) => `${(p * 100).toFixed(p < 0.01 ? 2 : 0)}%`;
const list = (words: string[]) => words.map((w) => `“${w}”`).join(', ');

export const STEPS: Step[] = [
  {
    id: 'request', title: 'Your words leave your screen', tech: 'HTTP request, JSON',
    plain: () => 'The AI is not in your browser. The app packs your words into a small message and sends them to its server.',
    full: () => [
      ['Only the front', 'The window you type in is only the front of the app. The AI model runs on computers somewhere else.'],
      ['What is in the message', 'Your question, the number of your session, so that the server knows who is asking, and “stream”, which asks for the answer in pieces as it is written.'],
      ['How it travels', 'As an HTTP POST request with a JSON body, over an encrypted connection.'],
      ['Why not straight to the model', 'The server holds the secret key to the AI model. If the key were in your browser, anyone could copy it. The server is also the place for all the checks that follow.'],
      ['In this demo', 'Nothing is sent. This page works out every step itself, so your question stays in your browser.'],
    ],
    data: (t) => `POST /chat\n${JSON.stringify({ message: t.question, session: 's-4821', stream: true }, null, 2)}`,
  },
  {
    id: 'gateway', title: 'A quick check before any AI', tech: 'API gateway, auth, triage rules, PHI filter',
    plain: (t) => (t.urgent
      ? `Ordinary code reads your words first. It found “${t.urgent}”, which may be an emergency. So it stops here and never asks the AI.`
      : `Ordinary code reads your words first. Is it urgent? Is something private in it? ${t.hidden.length ? `It hid ${t.hidden.length === 1 ? KINDS[/\[([A-Z ]+)\]/.exec(t.masked)?.[1] ?? ''] ?? 'a private detail' : `${t.hidden.length} private details`}, so the AI never sees ${t.hidden.length === 1 ? 'it' : 'them'}.` : 'This time there was nothing to hide.'}`),
    full: (t) => [
      ['Signed in?', 'The server checks the session, so that only known users get any further. In this demo the answer is always yes.'],
      ['Too often?', 'A rate limiter counts the questions per minute. It stops abuse and keeps the costs in check. In this demo it always says 1 of 20.'],
      ['Urgent?', `Rules look for words that sound like an emergency, such as chest pain, trouble breathing or heavy bleeding. If they find any, the app shows the emergency advice at once and never asks the AI. They would rather stop once too often than miss one. ${t.urgent ? `Here they found “${t.urgent}”.` : 'Here they found nothing.'}`],
      ['Private?', `Patterns look for patient and insurance numbers, dates of birth, email addresses, phone numbers and card numbers. Each one is replaced by a placeholder such as [PATIENT NO], so neither the AI nor the log ever holds it. ${t.urgent ? 'An emergency stops before this check.' : t.hidden.length ? `Here ${many(t.hidden.length, 'detail was', 'details were')} hidden.` : 'Here there was nothing to hide.'}`],
      ['Ordinary code, not AI', 'The same words always give the same result, so these rules can be tested one by one. That matters most where a mistake can hurt someone.'],
      ['What it can miss', 'Patterns only find what looks like the pattern. A name or a street address would get through here. Real clinics use much longer rule lists, tested by medical staff, and often a second program that is trained to spot private details.'],
    ],
    data: (t) => `session: valid (demo)\nrate:    1 of 20 per minute (demo)\nurgent:  ${t.urgent ? `yes, “${t.urgent}”` : 'no'}\n${t.urgent ? 'result:  stopped, emergency advice shown' : `hidden:  ${t.hidden.length}\ntext:    ${t.masked}`}`,
  },
  {
    id: 'tokens', title: 'Words turn into numbers', tech: 'Tokenizer, byte pair encoding',
    plain: (t) => `An AI model can’t read letters. Your question is cut into ${many(t.tokens.length, 'piece')}, called tokens, and each piece is swapped for its fixed number.`,
    full: (t) => [
      ['How it is cut', 'Common words are one piece, rare words are several. A space usually belongs to the word after it.'],
      ['Where the pieces come from', 'The list was made once, from a very large amount of text: it starts with single characters and joins the pair that occurs most often, again and again, until the list is full. This is called byte pair encoding.'],
      ['What the number means', 'Only the place of the piece in that list. It says nothing about the meaning yet.'],
      ['These numbers are real', 'They come from r50k_base, the public tokenizer of GPT-2 and GPT-3, with 50,257 entries. Newer models use bigger lists, but work the same way.'],
      ['Why it matters', 'The length of a text and the price of an answer are both counted in tokens. It is also why models can be bad at spelling or at counting letters: they never see the letters.'],
      ...(t.hidden.length ? [['The placeholder is cut too', 'The words in square brackets are rare, so they fall into several pieces.'] as [string, string]] : []),
    ],
    data: (t) => t.tokens.map((x) => `${String(x.id).padStart(5)}  ${JSON.stringify(x.text)}`).join('\n'),
  },
  {
    id: 'numbers', title: 'Your meaning gets a shape', tech: 'Embedding model',
    plain: (t) => (t.matched.length ? `The app works out what your question is about. ${list(t.matched)} ${t.matched.length === 1 ? 'makes' : 'make'} these petals long. The same meaning in other words gives nearly the same shape.` : 'The app works out what your question is about. It knows none of these words, so every petal stays short.'),
    full: (t) => [
      ['A list of numbers', 'An embedding model turns the meaning of a text into a list of numbers, called a vector. Texts that mean similar things get similar numbers, even in other words: “pill” and “tablet” both make the medicine petal long.'],
      ['The flower', `Every petal is one number. This demo has ${SUBJECTS.length}, one for each subject. A zero is still drawn as a short petal.`],
      ['Your question', t.matched.length ? `${list(t.matched)} set the numbers here.` : 'This demo’s word list knows none of the words in your question, so all numbers are zero.'],
      ['All flowers can be compared', 'The numbers are scaled so that the whole list has length 1. A long question and a short one then count the same.'],
      ['Nothing private', 'The numbers are made from the text after private details were taken out.'],
      ['In a real app', 'The list has hundreds to thousands of numbers, and they have no names. The model has learned them from a large amount of text. This demo uses a small word list made by hand, so that you can check each value.'],
    ],
    data: (t) => SUBJECTS.map((s, i) => `${s.padEnd(9)} ${t.vector[i].toFixed(2)}`).join('\n'),
  },
  {
    id: 'search', title: 'It looks for the same shape', tech: 'Vector search, retrieval',
    plain: (t) => (used(t).length ? `Every page of the clinic has a shape too. The app lays yours over each of them and takes the ${used(t).length === 1 ? 'one' : used(t).length} most alike.` : 'Every page of the clinic has a shape too. None of them looks like yours, so the app takes none.'),
    full: (t) => [
      ['Made long before', `Every help page was turned into numbers long before you asked, and stored in a searchable index. This clinic has ${PAGES.length} pages.`],
      ['Two scores in one', `${Math.round((1 - WORDS) * 100)}% of the score is how alike the meanings are (cosine similarity). ${Math.round(WORDS * 100)}% is the share of your words that also stand on the page. Meaning finds other words for the same thing, and equal words keep it exact. This mix is called hybrid search.`],
      ['What is taken', `At most ${TOP} pages, and only with a score of ${FLOOR.toFixed(2)} or more. ${used(t).length ? `Here that is ${many(used(t).length, 'page')}.` : 'Here no page has that, so the model will get none.'}`],
      ['The orange outline', 'That is your own flower, laid over each page that was found. The better the petals match, the closer the meanings. The number below also counts equal words, which the shape can’t show.'],
      ['Why an app does this', 'The answer then rests on the clinic’s own pages, and not on what a model once learned somewhere. When a page changes, the next answer changes too, and nobody has to train the model again. This is called retrieval-augmented generation, or RAG.'],
    ],
    data: (t) => ['page                 near  same  score', ...t.hits.map((h) => `${h.page.title.padEnd(19)} ${h.near.toFixed(2)}  ${h.same.toFixed(2)}  ${h.score.toFixed(2)}${h.used ? ' ✓' : ''}`)].join('\n'),
  },
  {
    id: 'prompt', title: 'One long ribbon of text', tech: 'Prompt, context window',
    plain: (t) => `The model remembers nothing about this clinic. So the app joins the clinic’s rules (grey), ${used(t).length ? 'the pages it found (green)' : 'no pages this time'} and your question (orange) into one text.`,
    full: (t) => [
      ['Everything it needs', 'The model knows only what is in this text and what it learned in training. It has no memory of this clinic or of earlier questions.'],
      ['First the rules', 'What the assistant is, what it must never do, and what to say if the pages don’t help. In this clinic: no medical advice, and only facts from the pages.'],
      ['Then the pages', used(t).length ? 'The pages from the search, best one first.' : 'Usually the pages from the search. This time there are none.'],
      ['Your question last', 'With the private details already taken out.'],
      ['How long it is', `Together ${t.tokensIn} tokens. The most a model can take in at once is called the context window. In this example it is ${CONTEXT.toLocaleString('en')} tokens, and large models today take far more. The rows of small holes in the ribbon show where one token ends and the next begins.`],
      ['In a longer chat', 'The app would also add what was said before, every time. This demo answers one question at a time.'],
      ['A known risk', 'Someone can hide orders to the model inside a question or a page. This is called prompt injection. Rules help against it but don’t rule it out, which is one more reason to check the answer later.'],
    ],
    data: (t) => t.parts.map((p) => `### ${p.title} (${p.tokens.length})\n${p.text}`).join('\n\n'),
  },
  {
    id: 'model', title: 'This is what the model sees', tech: 'Transformer layers, attention',
    plain: (t) => `You are inside that ribbon now. The model takes in all ${t.tokensIn} pieces at once, layer by layer. The orange beams show where it looks to find its next words.`,
    full: () => [
      ['All at once', 'The model doesn’t read from left to right. All tokens go in together, each as its own long list of numbers.'],
      ['Attention', 'In every layer, each token looks back at the tokens before it and takes over what matters to it. That is how “it” can find out what it stands for.'],
      ['Layer after layer', 'Each layer refines the numbers a little more. After the last layer, the numbers of the last token say what could come next.'],
      ['The rings', 'The six pairs of beaded strands stand for layers. A real model has dozens.'],
      ['The beams are real', 'They show where the model on this page finds its first words. It looks for the place where the same words occurred before, and reads on from there. Large models have learned this trick too, among very many others.'],
      ['What is different here', 'The model on this page is not a transformer. It is a tiny one that counts which token follows which in the text it was given, so that everything can run in your browser. A real model has billions of numbers, learned in training.'],
    ],
    data: (t) => `tokens in: ${t.tokensIn}\nlooks back at:\n${t.turns.slice(0, 6).map((x) => (x.from ? `  ${t.parts[x.from.part].title}, token ${x.from.at + 1}: ${JSON.stringify(t.parts[x.from.part].tokens[x.from.at].text)}` : '  the end of a text')).join('\n')}`,
  },
  {
    id: 'word', title: 'The answer grows word by word', tech: 'Next-token prediction, decoding',
    plain: (t) => `At every fork the model gives each possible next word a chance. The likeliest one grows on, the others stay a leaf. This answer took ${many(t.tokensOut, 'fork')}.`,
    full: (t) => [
      ['One token at a time', 'The model gives every token it knows a chance to be next. One is picked and added to the text, and the whole thing starts again with the longer text.'],
      ['The leaves', 'Each leaf is a word that was possible. The bigger the leaf, the bigger its chance. The picture shows the four likeliest at each fork; all others share the rest.'],
      ['The flower at the end', 'The end of a text is a token too, shown as (end). It is how a model says that it is done.'],
      ['How one is picked', 'Here it is always the likeliest, which is called greedy decoding. Real apps can also let the model pick at random among the likely ones. Then the same question can get different answers.'],
      ['No way back', 'A token that is written stays. The model can’t cross it out, only go on from it.'],
      ['Where the chances come from', `The tiny model on this page counts which token follows the two before it in ${used(t).length ? 'the pages it was given, and a page with a higher score counts for more' : 'the clinic’s own text for questions its pages can’t answer'}. A real model works them out with billions of learned numbers.`],
    ],
    data: (t) => t.turns.map((x) => x.choices.map((c) => `${JSON.stringify(c.text)} ${pct(c.p)}`).join('  ')).join('\n'),
  },
  {
    id: 'check', title: 'Can every word be traced back?', tech: 'Output guardrails, grounding',
    plain: (t) => (t.source ? 'An AI can sound right and be wrong, which is dangerous in health care. So ordinary code compares the answer with the clinic’s page. If too little of it is there, you never see it.' : 'No page helped, so only the clinic’s own fixed text is allowed. Ordinary code checks that the model made nothing up.'),
    full: (t) => [
      ['Why check at all', 'A model writes what is likely, not what is true. It can make up a dose, a date or a rule and sound just as sure. This is often called a hallucination.'],
      ['The check', t.source ? `For each sentence, code counts how many of its important words stand on the page it came from. At least 80% must be there. Here the lowest is ${pct(Math.min(...t.claims.map((c) => c.share)))}.` : `Without a page there is only one text that is allowed: “${FALLBACK}” The code checks that the answer is exactly this.`],
      ['The threads', 'Each thread joins a token of the answer to the place where the model read it.'],
      ['If it fails', 'The answer is not shown. A real app then gives a fixed text or hands over to a person.'],
      ['In this demo', 'The tiny model can only reuse words from the text it was given, so its answers nearly always pass. A real model writes freely, and there this check matters much more.'],
      ['What it can miss', 'The same words can still say something else: a missing “not” would get through. Real apps often add a second model as a judge, filters for harmful text, and people who read samples.'],
    ],
    data: (t) => t.claims.map((c) => (t.source ? `${pct(c.share).padStart(4)}  ${c.text}` : ` own  ${c.text}`)).join('\n') + `\nresult: ${t.passed ? 'passed' : 'failed'}`,
  },
  {
    id: 'answer', title: 'And back to you', tech: 'Streaming, logging',
    plain: () => 'You get the answer together with its source, so you can check it yourself. The app keeps a short note of what happened, without your private details.',
    full: (t) => [
      ['Piece by piece', 'The server sends the answer in pieces (server-sent events), so that you can start to read before it is finished. An app that checks first, like this one, holds the text back until the check has passed.'],
      ['With its source', t.source ? `The small flower is the page “${t.source.title}”. You can read there whether the answer is right.` : 'This time there is no source, and the app says so instead of guessing.'],
      ['The log', 'The app writes down how many tokens went in and out, which pages were used and how the check went. Private details are not in it. People use it to find mistakes and to improve the pages and the rules.'],
      ['What it costs', `Model providers charge for tokens, in and out. Here that is ${t.tokensIn} in and ${t.tokensOut} out.`],
      ['No medical advice', 'This assistant helps with appointments, results and paperwork. It doesn’t say what illness you have or which medicine to take. It offers a call from a nurse for that.'],
      ['Made up', 'The clinic and its pages are invented. This is a demo to learn from.'],
    ],
    data: (t) => JSON.stringify({ tokens_in: t.tokensIn, tokens_out: t.tokensOut, pages: used(t).map((h) => h.page.id), source: t.source?.id ?? null, check: t.passed ? 'passed' : 'failed' }, null, 2),
  },
];
