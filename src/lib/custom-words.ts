import { CUSTOM_DEFINITION_MAX, type CustomWord } from '@shared/settings';

const MAX_WORDS = 200;
const WORD_MAX = 24;

// Splits on a dash with a space before it, so "Spider-Man" stays one word and an empty hint ("Word - - definition") works.
const SEPARATOR = /\s+-(?=\s|$)/;

/** Parses one custom word per line: "Word", "Word - hint" or "Word - hint - definition" (hint may be left empty). */
export function parseCustomWords(text: string): CustomWord[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, MAX_WORDS)
    .map((line) => {
      const [word = '', hint = '', ...rest] = line.split(SEPARATOR).map((part) => part.trim());
      const definition = rest.join(' - ');
      return {
        word: word.slice(0, WORD_MAX),
        ...(hint ? { hint: hint.slice(0, WORD_MAX) } : {}),
        ...(definition ? { definition: definition.slice(0, CUSTOM_DEFINITION_MAX) } : {}),
      };
    })
    .filter((w) => w.word);
}

export function formatCustomWords(words: CustomWord[]): string {
  return words
    .map((w) => {
      if (w.definition) return `${w.word} - ${w.hint ? `${w.hint} ` : ''}- ${w.definition}`;
      return w.hint ? `${w.word} - ${w.hint}` : w.word;
    })
    .join('\n');
}
