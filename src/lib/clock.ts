import { createContext, useContext, useEffect, useState } from 'react';

/** Milliseconds to add to Date.now() to get the room server's clock. */
export const ClockOffset = createContext(0);

/** When set, time stands still (used by the visual-test preview page). */
export const FrozenNow = createContext<number | null>(null);

export function useServerNow(intervalMs = 250): number {
  const offset = useContext(ClockOffset);
  const frozen = useContext(FrozenNow);
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    if (frozen !== null) return;
    setNow(Date.now() + offset);
    const id = setInterval(() => setNow(Date.now() + offset), intervalMs);
    return () => clearInterval(id);
  }, [offset, intervalMs, frozen]);
  return frozen ?? now;
}

/** Whole seconds left until `endsAt` (never negative). */
export const secondsLeft = (endsAt: number | null | undefined, now: number) =>
  endsAt == null ? null : Math.max(0, Math.ceil((endsAt - now) / 1000));
