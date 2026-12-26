import type { GameResult, Outcome } from '@shared/engine/types';
import type { PublicPlayer } from '@shared/engine/view';
import type { PodiumRow } from './Podium';

export const OUTCOME_TEXT: Record<Outcome, { title: string; body: string; emoji: string }> = {
  caught: { title: 'Crew wins!', body: 'The imposter was caught.', emoji: '🎉' },
  guessed: { title: 'Imposter steals it!', body: 'Caught, but guessed the secret word.', emoji: '🎯' },
  'wrong-eject': { title: 'Imposter wins!', body: 'The crew voted out an innocent player.', emoji: '😈' },
  tie: { title: 'Imposter wins!', body: "The crew couldn't agree on anyone.", emoji: '🤝' },
  parity: { title: 'Imposters win!', body: 'They outnumbered the crew.', emoji: '😈' },
  fled: { title: 'Crew wins!', body: 'The imposter ran away.', emoji: '🏃' },
  'none-correct': { title: 'Crew wins!', body: 'There was no imposter this time.', emoji: '🙅' },
  'none-wrong': { title: 'Imposter wins!', body: 'There was an imposter after all!', emoji: '😈' },
  'zero-innocent': { title: 'Nobody wins!', body: 'There was no imposter… and you voted out an innocent.', emoji: '🤦' },
};

/** Rows for the podium after a game: totals now, with this game's points as deltas. */
export function resultRows(result: GameResult, players: PublicPlayer[]): PodiumRow[] {
  return players
    .filter((p) => !p.spectator || p.score > 0)
    .map((p) => ({
      player: p,
      score: p.score,
      delta: result.points[p.id] ?? 0,
      before: result.totalsBefore[p.id] ?? p.score - (result.points[p.id] ?? 0),
    }));
}
