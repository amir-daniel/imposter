import type { RoomView } from '@shared/engine/view';
import { useEffect, useRef } from 'react';
import { haptic } from './device';
import { play } from './sound';

/** Plays sounds and haptics by diffing consecutive room views. */
export function useGameSounds(view: RoomView | null, opts: { tv?: boolean } = {}) {
  const prev = useRef<RoomView | null>(null);
  useEffect(() => {
    const before = prev.current;
    prev.current = view;
    if (!view || !before || before.code !== view.code) return;
    const me = view.me.id;

    const activeBefore = before.players.filter((p) => !p.departed).length;
    const activeNow = view.players.filter((p) => !p.departed).length;
    if (view.phase === 'lobby' && activeNow > activeBefore) play('pop');
    if (view.phase === 'lobby' && activeNow < activeBefore) play('leave');

    if (before.phase !== view.phase) {
      if (view.phase === 'game') play('reveal');
      if (view.phase === 'results' && view.result) {
        play(view.result.winner === 'imposters' ? 'imposter-win' : 'crew-win');
        haptic('success');
      }
      if (view.phase === 'final') play('podium');
      return;
    }

    const g = view.game;
    const pg = before.game;
    if (!g || !pg) return;

    if (pg.phase !== g.phase) {
      if (g.phase === 'turns' && pg.phase === 'reveal') play('whoosh');
      if (g.phase === 'discussion') play('whoosh');
      if (g.phase === 'voting') play('countdown');
      if (g.phase === 'voteReveal') play('drumroll');
      if (g.phase === 'lastChance') play('sting');
    }
    if (g.clues.length > pg.clues.length) play('clue');
    if (g.turn && g.turn.playerId !== pg.turn?.playerId && g.turn.playerId === me && !opts.tv) {
      play('turn');
      haptic('select');
    }
    if (g.turn?.submitted && !pg.turn?.submitted && g.turn.playerId === pg.turn?.playerId) play('submit');
    if (g.earlyVote.petition && !pg.earlyVote.petition) {
      play('siren');
      haptic('buzz');
    }
    if (g.earlyVote.want.length > pg.earlyVote.want.length) play('vote');
    if (g.vote && pg.vote && g.vote.locked.length > pg.vote.locked.length) play('vote');
  }, [view, opts.tv]);
}
