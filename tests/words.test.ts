import { CATEGORY_IDS } from '@shared/settings';
import { containsWord, judgeGuess } from '@shared/text';
import { CATEGORY_META } from '@shared/words/bank';
import { wordBank } from '@shared/words/data';
import { describe, expect, it } from 'vitest';

describe('word packs', () => {
  it('ship every category with at least 200 words and matching lobby metadata', () => {
    expect(wordBank.packs.map((p) => p.id).sort()).toEqual([...CATEGORY_IDS].sort());
    for (const pack of wordBank.packs) {
      expect(pack.words.length).toBeGreaterThanOrEqual(200);
      const meta = CATEGORY_META[pack.id as keyof typeof CATEGORY_META];
      expect({ name: pack.name, emoji: pack.emoji }).toEqual(meta);
    }
  });
});

describe('text rules', () => {
  it('accepts close free-text guesses and rejects different words', () => {
    expect(judgeGuess('the Eiffel tower', 'Eiffel Tower')).toBe(true);
    expect(judgeGuess('pancakes', 'Pancake')).toBe(true);
    expect(judgeGuess('Elefant', 'Elephant')).toBe(false);
    expect(judgeGuess('Elephnt', 'Elephant')).toBe(true);
    expect(judgeGuess('Cat', 'Bat')).toBe(false);
  });

  it('spots the secret word inside a clue', () => {
    expect(containsWord('hotdogs', 'Hot Dog')).toBe(true);
    expect(containsWord('Tower', 'Eiffel Tower')).toBe(true);
    expect(containsWord('Paris', 'Eiffel Tower')).toBe(false);
  });
});
