import { tokenize } from './text';

export type Lexicon = Record<string, Record<string, number>>;
export interface Embedding { vector: number[]; matched: { word: string }[] }

/**
 * A small stand-in for an embedding model. A real one has learned hundreds of numbers from data; here every known word
 * adds weight to one or more subjects, so that each number can be checked by reading the word list.
 */
export function createEmbedder(subjects: readonly string[], lexicon: Lexicon) {
  return (text: string): Embedding => {
    const raw = subjects.map(() => 0);
    const matched: Embedding['matched'] = [];
    for (const word of tokenize(text)) {
      const entry = Object.hasOwn(lexicon, word) ? lexicon[word] : null;
      if (!entry) continue;
      matched.push({ word });
      subjects.forEach((s, i) => { raw[i] += entry[s] ?? 0; });
    }
    const norm = Math.hypot(...raw);
    return { vector: norm ? raw.map((v) => v / norm) : raw, matched };
  };
}

/** The angle between two lists of numbers: 1 for the same direction, 0 for nothing in common. */
export function cosine(a: number[], b: number[]) {
  const d = Math.hypot(...a) * Math.hypot(...b);
  return d ? a.reduce((s, v, i) => s + v * b[i], 0) / d : 0;
}
