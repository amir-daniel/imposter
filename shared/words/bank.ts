import { pick, type Rng, shuffle } from '../rng';
import { type CategoryId, CUSTOM_CATEGORY, type Settings } from '../settings';
import { normalize } from '../text';

export type Difficulty = 'easy' | 'medium' | 'hard';
export interface WordEntry {
  word: string;
  hint: string;
  decoy: string;
  difficulty: Difficulty;
}
export interface WordPack {
  id: string;
  name: string;
  emoji: string;
  words: WordEntry[];
}
export interface WordBank {
  packs: WordPack[];
}

/** Lightweight category metadata so the UI doesn't need to load every word. */
export const CATEGORY_META: Record<CategoryId, { name: string; emoji: string }> = {
  food: { name: 'Food & Drinks', emoji: '🍕' },
  animals: { name: 'Animals', emoji: '🦊' },
  places: { name: 'Places', emoji: '🏛️' },
  jobs: { name: 'Jobs', emoji: '👩‍🚒' },
  sports: { name: 'Sports & Games', emoji: '⚽' },
  movies: { name: 'Movies & TV', emoji: '🎬' },
  household: { name: 'Household Items', emoji: '🛋️' },
  geography: { name: 'Countries & Cities', emoji: '🌍' },
  people: { name: 'Famous People', emoji: '🌟' },
  vehicles: { name: 'Vehicles', emoji: '🚗' },
  nature: { name: 'Nature', emoji: '🌿' },
  tech: { name: 'Tech & Gadgets', emoji: '📱' },
};
export const CUSTOM_META = { name: 'Custom', emoji: '📝' };

export interface ChosenWord {
  key: string;
  categoryId: string;
  categoryName: string;
  word: string;
  hint: string | null;
  decoy: string;
}

const wordKey = (categoryId: string, word: string) => `${categoryId}:${normalize(word)}`;

interface Candidate {
  categoryId: string;
  categoryName: string;
  entry: { word: string; hint?: string; decoy?: string };
}

function candidates(bank: WordBank, settings: Settings): Candidate[] {
  const out: Candidate[] = [];
  const wanted = new Set(settings.categories);
  for (const pack of bank.packs) {
    if (!wanted.has(pack.id)) continue;
    for (const entry of pack.words) {
      if (settings.difficulties.includes(entry.difficulty)) out.push({ categoryId: pack.id, categoryName: pack.name, entry });
    }
  }
  if (wanted.has(CUSTOM_CATEGORY) || out.length === 0) {
    for (const cw of settings.customWords) {
      out.push({ categoryId: CUSTOM_CATEGORY, categoryName: CUSTOM_META.name, entry: { word: cw.word, hint: cw.hint } });
    }
  }
  return out;
}

/**
 * Picks the secret word for a game, avoiding words already used this session.
 * When every candidate has been used the pool is recycled.
 */
export function chooseWord(bank: WordBank, settings: Settings, used: ReadonlySet<string>, rng: Rng): ChosenWord {
  let pool = candidates(bank, settings);
  if (pool.length === 0) pool = candidates(bank, { ...settings, categories: bank.packs.map((p) => p.id), difficulties: ['easy', 'medium', 'hard'] });
  const fresh = pool.filter((c) => !used.has(wordKey(c.categoryId, c.entry.word)));
  const chosen = pick(rng, fresh.length ? fresh : pool);
  return {
    key: wordKey(chosen.categoryId, chosen.entry.word),
    categoryId: chosen.categoryId,
    categoryName: chosen.categoryName,
    word: chosen.entry.word,
    hint: chosen.entry.hint?.trim() || null,
    decoy: chosen.entry.decoy ?? fallbackDecoy(bank, settings, chosen, rng),
  };
}

function fallbackDecoy(bank: WordBank, settings: Settings, chosen: Candidate, rng: Rng): string {
  const same = settings.customWords.map((c) => c.word).filter((w) => normalize(w) !== normalize(chosen.entry.word));
  if (same.length) return pick(rng, same);
  const any = bank.packs.flatMap((p) => p.words.map((w) => w.word));
  return any.length ? pick(rng, any) : 'Mystery';
}

/** Eight options for the imposter's last-chance guess: the word plus seven from the same category. */
export function guessOptions(bank: WordBank, settings: Settings, chosen: ChosenWord, rng: Rng, count = 8): string[] {
  const exclude = new Set([normalize(chosen.word), normalize(chosen.decoy)]);
  let pool: string[];
  if (chosen.categoryId === CUSTOM_CATEGORY) pool = settings.customWords.map((c) => c.word);
  else pool = bank.packs.find((p) => p.id === chosen.categoryId)?.words.map((w) => w.word) ?? [];
  pool = pool.filter((w) => !exclude.has(normalize(w)));
  if (pool.length < count - 1) {
    const extra = bank.packs.flatMap((p) => p.words.map((w) => w.word)).filter((w) => !exclude.has(normalize(w)));
    pool = [...new Set([...pool, ...shuffle(rng, extra).slice(0, count * 2)])];
  }
  const others = shuffle(rng, [...new Set(pool)]).slice(0, count - 1);
  return shuffle(rng, [chosen.word, ...others]);
}
