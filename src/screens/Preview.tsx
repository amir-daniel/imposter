import { emptyStats, type GameResult, type VoteRecord } from '@shared/engine/types';
import type { PublicPlayer } from '@shared/engine/view';
import type { ReactNode } from 'react';
import { ClueBoard } from '@/components/ClueBoard';
import { GameRecap } from '@/components/GameRecap';
import { Podium } from '@/components/Podium';
import { RoleCard } from '@/components/RoleCard';
import { VoteRevealShow } from '@/components/VoteRevealShow';
import { FrozenNow } from '@/lib/clock';
import { Awards } from './FinalScreen';

/**
 * Dev-only gallery of game screens with fixed data and a frozen clock, used by the Playwright
 * visual tests (live games are random, so they can't be screenshot-compared directly).
 */
const NOW = 1_800_000_000_000;

const mk = (id: string, name: string, emoji: string, score: number, stats = {}): PublicPlayer => ({
  id,
  name,
  emoji,
  connected: true,
  spectator: false,
  score,
  departed: false,
  stats: { ...emptyStats(), ...stats },
});

const players: PublicPlayer[] = [
  mk('a', 'Maya', '🦊', 9, { imposterWins: 2, correctVotes: 3, reactions: 14 }),
  mk('b', 'Noam', '🐼', 7, { correctVotes: 5, typedClues: 6, typedClueMs: 9_000 }),
  mk('c', 'Lia', '🐸', 7, { suspicion: 4, loneWolf: 1 }),
  mk('d', 'Omer', '🐙', 4),
  mk('e', 'Dana', '🦄', 2),
];

const record: VoteRecord = {
  cycle: 0,
  runoff: false,
  open: false,
  candidates: ['a', 'b', 'c', 'd', 'e'],
  votes: { a: 'c', b: 'a', c: 'a', d: 'a', e: 'c' },
  tally: { a: 3, c: 2 },
  ejected: 'a',
  noneWon: false,
  wasImposter: true,
  tie: false,
  calledBy: null,
};

const LIGHTHOUSE = 'Coastal tower whose bright light guides ships';

const result: GameResult = {
  gameId: 3,
  winner: 'crew',
  outcome: 'caught',
  word: 'Lighthouse',
  definition: LIGHTHOUSE,
  decoy: 'Windmill',
  undercover: false,
  categoryId: 'places',
  categoryName: 'Places',
  imposters: ['a'],
  order: ['a', 'b', 'c', 'd', 'e'],
  history: [record],
  clues: [],
  guess: { imposterId: 'a', guess: 'Castle', correct: false },
  points: { a: 0, b: 2, c: 1, d: 2, e: 1 },
  totalsBefore: { a: 9, b: 5, c: 6, d: 2, e: 1 },
  summaries: {},
  endedAt: NOW,
};

const clues = [
  { playerId: 'a', cycle: 0, round: 1, text: 'Ships', kind: 'typed' as const, at: 1 },
  { playerId: 'b', cycle: 0, round: 1, text: 'Beam', kind: 'typed' as const, at: 2 },
  { playerId: 'c', cycle: 0, round: 1, text: null, kind: 'missed' as const, at: 3 },
  { playerId: 'd', cycle: 0, round: 1, text: 'Coast', kind: 'typed' as const, at: 4 },
  { playerId: 'e', cycle: 0, round: 1, text: null, kind: 'spoken' as const, at: 5 },
];

const SCENES: Record<string, () => ReactNode> = {
  podium: () => (
    <Podium
      rows={players.map((p) => ({ player: p, score: p.score, delta: result.points[p.id], before: result.totalsBefore[p.id] }))}
      celebrate={false}
    />
  ),
  awards: () => <Awards view={{ players }} />,
  recap: () => <GameRecap result={result} players={players} />,
  'vote-tally': () => <VoteRevealShow record={record} startedAt={NOW - 5_000} players={players} ejectedRole="imposter" />,
  'vote-ejected': () => <VoteRevealShow record={record} startedAt={NOW - 30_000} players={players} ejectedRole="imposter" />,
  'card-back': () => (
    <RoleCard card={{ kind: 'word', word: 'Lighthouse', category: 'Places', hint: null, definition: LIGHTHOUSE, teammates: [] }} players={players} />
  ),
  'card-crew': () => (
    <RoleCard
      open
      card={{ kind: 'word', word: 'Lighthouse', category: 'Places', hint: null, definition: LIGHTHOUSE, teammates: [] }}
      players={players}
    />
  ),
  'card-imposter': () => (
    <RoleCard open card={{ kind: 'imposter', word: null, category: 'Places', hint: 'Fog', definition: null, teammates: ['b'] }} players={players} />
  ),
  clues: () => <ClueBoard clues={clues} players={players} spoken={false} />,
};

export function Preview({ scene }: { scene: string }) {
  const render = SCENES[scene];
  return (
    <FrozenNow.Provider value={NOW}>
      <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col items-center gap-4 p-4">
        {render ? render() : <p>Unknown scene. Try: {Object.keys(SCENES).join(', ')}</p>}
      </main>
    </FrozenNow.Provider>
  );
}

export const PREVIEW_SCENES = Object.keys(SCENES);
