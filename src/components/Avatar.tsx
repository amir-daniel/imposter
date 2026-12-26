import type { PublicPlayer } from '@shared/engine/view';
import { motion } from 'motion/react';
import { Emoji } from './Emoji';

const BACKS = ['bg-mustard-soft', 'bg-teal-soft', 'bg-blush', 'bg-sky-soft', 'bg-leaf-soft', 'bg-sand'];

/** Stable pastel per player so people are recognisable at a glance. */
export function playerTint(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return BACKS[h % BACKS.length] as string;
}

interface AvatarProps {
  player: Pick<PublicPlayer, 'id' | 'emoji' | 'name' | 'connected'>;
  size?: number;
  active?: boolean;
  ghost?: boolean;
  dimmed?: boolean;
  crown?: boolean;
  animated?: boolean;
  badge?: React.ReactNode;
  showName?: boolean;
  className?: string;
}

export function Avatar({ player, size = 56, active, ghost, dimmed, crown, animated, badge, showName, className = '' }: AvatarProps) {
  return (
    <div className={`relative flex flex-col items-center ${className}`} style={{ width: showName ? Math.max(size, 64) : size }}>
      <motion.div
        layout
        animate={active ? { scale: [1, 1.08, 1] } : { scale: 1 }}
        transition={active ? { repeat: Number.POSITIVE_INFINITY, duration: 1.4 } : { duration: 0.2 }}
        className={`relative flex items-center justify-center rounded-full border-[3px] border-ink ${playerTint(player.id)} ${
          active ? 'shadow-chunky animate-pulse-ring' : 'shadow-chunky-sm'
        } ${ghost ? 'grayscale opacity-60' : ''} ${dimmed || !player.connected ? 'opacity-50' : ''}`}
        style={{ width: size, height: size }}
      >
        <Emoji char={player.emoji} size={size * 0.68} animated={animated} label={player.name} />
        {crown && (
          <span className="absolute left-1/2 -translate-x-1/2 rotate-[-8deg]" style={{ top: -Math.max(14, size * 0.3) }} role="img" aria-label="Host">
            <Emoji char="👑" size={Math.max(16, size * 0.36)} />
          </span>
        )}
        {ghost && (
          <span className="absolute -bottom-1 -right-1">
            <Emoji char="👻" size={Math.max(16, size * 0.34)} />
          </span>
        )}
        {badge && <span className="absolute -right-2 -top-2">{badge}</span>}
      </motion.div>
      {showName && (
        <span className="mt-1.5 w-full truncate text-center text-sm font-semibold leading-tight" title={player.name}>
          {player.name}
        </span>
      )}
    </div>
  );
}
