import { secondsLeft, useServerNow } from '@/lib/clock';

interface TimerRingProps {
  endsAt: number | null;
  startedAt: number;
  size?: number;
  /** Freeze the display (e.g. while a vote call pauses the turn). */
  pausedAt?: number | null;
  label?: string;
  tone?: 'tomato' | 'teal' | 'mustard' | 'ink';
}

const STROKES = { tomato: 'var(--color-tomato)', teal: 'var(--color-teal)', mustard: 'var(--color-mustard)', ink: 'var(--color-ink)' };

export function TimerRing({ endsAt, startedAt, size = 64, pausedAt, label, tone = 'teal' }: TimerRingProps) {
  const live = useServerNow(200);
  const now = pausedAt ?? live;
  if (endsAt == null) return null;
  const total = Math.max(1, endsAt - startedAt);
  const left = Math.max(0, endsAt - now);
  const frac = left / total;
  const secs = secondsLeft(endsAt, now) ?? 0;
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const urgent = secs <= 5;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="timer" aria-label={label ?? `${secs} seconds left`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth={3} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r - 1}
          fill="none"
          stroke={urgent ? STROKES.tomato : STROKES[tone]}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: 'stroke-dashoffset 0.2s linear' }}
        />
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center font-display font-bold tabular-nums ${urgent ? 'text-tomato' : ''}`}
        style={{ fontSize: size * 0.36 }}
      >
        {pausedAt ? '⏸' : secs}
      </span>
    </div>
  );
}

export function Countdown({ endsAt, className = '' }: { endsAt: number | null; className?: string }) {
  const now = useServerNow(250);
  const secs = secondsLeft(endsAt, now);
  if (secs == null) return null;
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return (
    <span className={`font-display font-bold tabular-nums ${secs <= 10 ? 'text-tomato' : ''} ${className}`}>
      {m}:{String(s).padStart(2, '0')}
    </span>
  );
}
