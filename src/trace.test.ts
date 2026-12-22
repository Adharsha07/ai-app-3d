import { describe, expect, it } from 'vitest';
import { EXAMPLES, FALLBACK, PAGES } from './help';
import { FLOOR, mask, toTokens, trace } from './trace';

describe('a question on its way through the application', () => {
  it.each([['Worn boots', 'returns-2'], ['Delivery', 'delivery-1'], ['Password', 'account-1'], ['With private data', 'refund-1']])('“%s” is answered from the right page, word for word', (label, id) => {
    const t = trace(EXAMPLES.find((e) => e.label === label)!.text);
    expect(t.hits[0].page.id).toBe(id);
    expect(t.answer).toBe(PAGES.find((p) => p.id === id)!.text);
    expect(t.source?.id).toBe(id);
    expect(t.passed).toBe(true);
  });

  it('says so when no page helps, and shows the model no page', () => {
    const t = trace('What is the capital of France?');
    expect(t.hits.every((h) => !h.used && h.score < FLOOR)).toBe(true);
    expect(t.parts.map((p) => p.kind)).toEqual(['rules', 'question']);
    expect(t.answer).toBe(FALLBACK);
  });

  it('asking with the words of any page ends, with probabilities that make sense', () => {
    for (const p of PAGES) {
      const t = trace(`${p.title} ${p.text}`);
      expect(t.turns.at(-1)!.token.text).toBe('(end)');
      for (const turn of t.turns) {
        expect(turn.choices[0].text).toBe(turn.token.text);
        expect(turn.choices.reduce((s, c) => s + c.p, 0)).toBeLessThanOrEqual(1.000001);
        if (turn.from) expect(t.parts[turn.from.part].tokens[turn.from.at].text.trim()).toBe(turn.token.text.trim());
      }
    }
  });

  it('points at the right words of the rules when it falls back on them', () => {
    const t = trace('zzz');
    for (const turn of t.turns) if (turn.from) expect(t.parts[0].tokens[turn.from.at].text.trim()).toBe(turn.token.text.trim());
  });

  it('hides private details before anything else sees them', () => {
    expect(mask('Mail sam.reed@example.com or call +44 20 7946 0958, card 4111 1111 1111 1111')).toEqual({
      masked: 'Mail [EMAIL] or call [PHONE], card [CARD]', hidden: ['sam.reed@example.com', '4111 1111 1111 1111', '+44 20 7946 0958'],
    });
    const t = trace('My email is sam.reed@example.com, when do I get my refund?');
    expect(JSON.stringify([t.masked, t.tokens, t.parts])).not.toContain('sam.reed');
  });

  it('uses the real tokenizer', () => {
    expect(toTokens('Hello world').map((t) => t.id)).toEqual([15496, 995]);
  });
});
