export const CLUE_MAX_CHARS = 30;

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N} ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Comparison key for names and words. Falls back to the raw text when nothing is left, e.g. names made only of emoji. */
export const textKey = (s: string) => normalize(s) || tidy(s).toLowerCase();

export function singular(token: string): string {
  if (token.length > 4 && token.endsWith('ies')) return `${token.slice(0, -3)}y`;
  if (token.length > 4 && /(ches|shes|sses|xes|zes)$/.test(token)) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1);
  return token;
}

export const tokens = (s: string) => normalize(s).split(' ').filter(Boolean).map(singular);

/** Collapse whitespace and trim user-typed text. */
export const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
    prev = cur;
  }
  return prev[b.length] ?? 0;
}

export type ClueCheck = { ok: true; text: string } | { ok: false; reason: 'empty' | 'too-long' | 'too-many-words' | 'contains-word' };

/** Validates a typed clue against the player's own secret word. */
export function checkClue(raw: string, maxWords: number, secretWord: string | null): ClueCheck {
  const text = tidy(raw);
  if (!text) return { ok: false, reason: 'empty' };
  if (text.length > CLUE_MAX_CHARS) return { ok: false, reason: 'too-long' };
  if (text.split(' ').length > maxWords) return { ok: false, reason: 'too-many-words' };
  if (secretWord && containsWord(text, secretWord)) return { ok: false, reason: 'contains-word' };
  return { ok: true, text };
}

/** True when `text` contains the secret word (or one of its significant words). */
export function containsWord(text: string, secret: string): boolean {
  const t = tokens(text);
  const joined = t.join('');
  const s = tokens(secret);
  if (!s.length) return false;
  if (joined.includes(s.join(''))) return true;
  const significant = s.filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return significant.some((w) => t.includes(w));
}

const STOP_WORDS = new Set(['the', 'and', 'of', 'for', 'with', 'new', 'big', 'old', 'red', 'man']);

/** Lenient comparison for the imposter's free-text last-chance guess. */
export function judgeGuess(guess: string, word: string): boolean {
  const strip = (s: string) =>
    tokens(s)
      .filter((w, i) => !(i === 0 && (w === 'the' || w === 'a' || w === 'an')))
      .join('');
  const g = strip(guess);
  const w = strip(word);
  if (!g || !w) return false;
  if (g === w) return true;
  return w.length > 5 && levenshtein(g, w) <= 1;
}
