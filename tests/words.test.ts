import { createRng } from '@shared/rng';
import { CATEGORY_IDS, CUSTOM_CATEGORY, DEFAULT_SETTINGS } from '@shared/settings';
import { containsWord, judgeGuess } from '@shared/text';
import { CATEGORY_META, chooseWord } from '@shared/words/bank';
import { wordBank } from '@shared/words/data';
import { describe, expect, it } from 'vitest';
import { formatCustomWords, parseCustomWords } from '@/lib/custom-words';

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

  it('handles words in other alphabets', () => {
    expect(judgeGuess('שוקו', 'שוקו')).toBe(true);
    expect(judgeGuess('שוקו', 'קפה')).toBe(false);
    expect(containsWord('שוקו חם', 'שוקו')).toBe(true);
    expect(containsWord('חלב', 'שוקו')).toBe(false);
  });
});

describe('custom words', () => {
  it('reads an optional hint and definition after dashes', () => {
    const text = 'Pizza night - Friday - Our weekly takeaway\nSpider-Man\nBeach - Sand\nGrandma - - Dad’s mum';
    const words = parseCustomWords(text);
    expect(words).toEqual([
      { word: 'Pizza night', hint: 'Friday', definition: 'Our weekly takeaway' },
      { word: 'Spider-Man' },
      { word: 'Beach', hint: 'Sand' },
      { word: 'Grandma', definition: 'Dad’s mum' },
    ]);
    expect(parseCustomWords(formatCustomWords(words))).toEqual(words);
  });

  it('keeps custom words in other alphabets apart', () => {
    const settings = { ...DEFAULT_SETTINGS, categories: [CUSTOM_CATEGORY], customWords: [{ word: 'שוקו' }, { word: 'קפה' }, { word: 'תה' }] };
    const rng = createRng(3);
    const used = new Set<string>();
    for (let i = 0; i < 3; i++) used.add(chooseWord(wordBank, settings, used, rng).key);
    expect(used.size).toBe(3);
  });
});
