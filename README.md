# Inside an AI application

Ask the help assistant of a made-up clinic a question and follow it in 3D through an AI application, in ten steps: request, checks, tokens, embedding, search, prompt, model, next token, output check, answer. Each step is explained in plain words and in technical terms, with the values behind it.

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

`src/trace.ts` works out one question, `src/steps.ts` has the texts, `src/stations.ts` builds one 3D station per step and `src/world.ts` moves the camera.
