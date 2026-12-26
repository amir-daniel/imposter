import type { GameResult, PlayerGameSummary, PlayerId } from '@shared/engine/types';
import type { PublicPlayer } from '@shared/engine/view';

export interface Award {
  id: string;
  emoji: string;
  title: string;
  blurb: string;
  winners: PlayerId[];
  value: string;
}

const best = (players: PublicPlayer[], score: (p: PublicPlayer) => number | null, higher = true) => {
  const scored = players.map((p) => ({ p, s: score(p) })).filter((x): x is { p: PublicPlayer; s: number } => x.s !== null && x.s > 0);
  if (!scored.length) return null;
  const target = higher ? Math.max(...scored.map((x) => x.s)) : Math.min(...scored.map((x) => x.s));
  return { winners: scored.filter((x) => x.s === target).map((x) => x.p.id), value: target };
};

/** Session awards for the final podium. */
export function sessionAwards(players: PublicPlayer[]): Award[] {
  const out: Award[] = [];
  const push = (a: Omit<Award, 'winners' | 'value'>, r: ReturnType<typeof best>, fmt: (v: number) => string) => {
    if (r) out.push({ ...a, winners: r.winners, value: fmt(r.value) });
  };
  push(
    { id: 'sneakiest', emoji: '🐍', title: 'Sneakiest Imposter', blurb: 'Most wins as the imposter' },
    best(players, (p) => p.stats.imposterWins),
    (v) => `${v} imposter win${v === 1 ? '' : 's'}`,
  );
  push(
    { id: 'sherlock', emoji: '🔍', title: 'Sherlock', blurb: 'Most votes on actual imposters' },
    best(players, (p) => p.stats.correctVotes),
    (v) => `${v} correct vote${v === 1 ? '' : 's'}`,
  );
  push(
    { id: 'suspicious', emoji: '😬', title: 'Most Suspicious', blurb: 'Most votes while innocent' },
    best(players, (p) => p.stats.suspicion),
    (v) => `${v} vote${v === 1 ? '' : 's'} against them`,
  );
  push(
    { id: 'speed', emoji: '⚡', title: 'Speed Demon', blurb: 'Fastest average typed clue' },
    best(players, (p) => (p.stats.typedClues >= 2 ? p.stats.typedClueMs / p.stats.typedClues : null), false),
    (v) => `${(v / 1000).toFixed(1)}s per clue`,
  );
  push(
    { id: 'hype', emoji: '💬', title: 'Hype Machine', blurb: 'Most reactions sent' },
    best(players, (p) => p.stats.reactions),
    (v) => `${v} reactions`,
  );
  push(
    { id: 'lone-wolf', emoji: '🐺', title: 'Lone Wolf', blurb: 'Only one who spotted the imposter' },
    best(players, (p) => p.stats.loneWolf),
    (v) => `${v} time${v === 1 ? '' : 's'}`,
  );
  return out;
}

/** One or two fun highlights about the game that just ended. */
export function gameHighlights(result: GameResult): Award[] {
  const out: Award[] = [];
  const imposters = new Set(result.imposters);
  const summaries = Object.entries(result.summaries) as [PlayerId, PlayerGameSummary][];
  const ghosts = summaries.filter(([, s]) => s.role === 'imposter' && s.won && s.votesAgainst === 0).map(([id]) => id);
  if (ghosts.length) out.push({ id: 'ghost', emoji: '👻', title: 'Ghost', blurb: 'Not a single vote against them', winners: ghosts, value: '' });
  const detectives = summaries.filter(([, s]) => s.caughtImposter).map(([id]) => id);
  if (detectives.length && detectives.length <= 2)
    out.push({ id: 'sherlock', emoji: '🔍', title: 'Sharp eyes', blurb: 'Spotted the imposter', winners: detectives, value: '' });
  const suspects = summaries.filter(([id, s]) => !imposters.has(id) && s.votesAgainst > 0);
  if (suspects.length) {
    const max = Math.max(...suspects.map(([, s]) => s.votesAgainst));
    if (max >= 2) {
      const winners = suspects.filter(([, s]) => s.votesAgainst === max).map(([id]) => id);
      out.push({ id: 'suspicious', emoji: '😬', title: 'So sus', blurb: `${max} votes while innocent`, winners, value: '' });
    }
  }
  const quick = summaries.filter(([, s]) => s.fastestTypedMs !== null).sort((a, b) => (a[1].fastestTypedMs ?? 0) - (b[1].fastestTypedMs ?? 0))[0];
  if (quick && out.length < 2 && (quick[1].fastestTypedMs ?? 99_999) < 4_000)
    out.push({
      id: 'speed',
      emoji: '⚡',
      title: 'Quick draw',
      blurb: `Clue in ${((quick[1].fastestTypedMs ?? 0) / 1000).toFixed(1)}s`,
      winners: [quick[0]],
      value: '',
    });
  return out.slice(0, 2);
}

/** Places for a podium, where ties share a place. */
export function rankPlayers<T extends { score: number }>(rows: T[]): (T & { place: number })[] {
  const sorted = [...rows].sort((a, b) => b.score - a.score);
  let place = 0;
  let prev: number | null = null;
  return sorted.map((r, i) => {
    if (r.score !== prev) place = i + 1;
    prev = r.score;
    return { ...r, place };
  });
}
