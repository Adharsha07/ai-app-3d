# Inside an AI application

Ask the help assistant of a made-up clinic a question and travel with your own words through an AI application, in one unbroken 3D shot. A beating heart breaks into your question, and the same beads and words change shape at each of the ten steps (request, checks, tokens, embedding, search, prompt, model, next token, output check, answer) until they come back as the answer. The heartbeat at the bottom is the time line: drag it both ways. "Details" has the full explanation of each step with the values behind it.

## What is real

Everything is worked out in the browser from the question; no AI service is contacted.

- **Real:** the token ids (the public r50k_base tokenizer of GPT-2 and GPT-3), the masking, the search scores, the prompt and its token counts, the check.
- **Small stand-ins, computed live:** the embedding (8 named numbers from a word list) and the language model (it counts which token follows which in the pages it was given).
- **Made up:** the clinic and its help pages. It is a demo to learn from, not medical advice.

## Health care

Patient numbers and dates of birth are hidden before the model sees the text. Words that sound like an emergency stop a question before any AI (`URGENT` in `src/help.ts`; a teaching example, not a clinical rule set). The assistant gives no medical advice.

## Run it

```bash
npm install
npm run dev
npm test
npm run build
node scripts/verify.cjs http://localhost:4173/   # against `npm run preview`, needs Playwright
```

The browser checks have three parts (`walk`, `ends`, `moves`); add one as the last argument to run it alone, or run all three at the same time.

- `src/trace.ts` works out one question.
- `src/steps.ts` has the texts.
- `src/scenes.ts` says where every bead and word is in each scene, with the shapes from `src/kit.ts`.
- `src/film.ts` draws the scenes and moves between them.

"Stop motion" and the system setting for reduced motion both turn the movement off.

## Put it online

Every push to `main` is tested, built and put on GitHub Pages by `.github/workflows/deploy.yml`. This needs one setting: Settings, Pages, Source: "GitHub Actions".
