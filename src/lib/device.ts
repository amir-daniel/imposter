import { useEffect } from 'react';
import { usePrefs } from './prefs';

const PATTERNS: Record<string, number | number[]> = {
  tap: 12,
  select: [10, 30, 10],
  success: [20, 60, 40],
  warn: [60, 40, 60],
  buzz: [120, 60, 120, 60, 200],
};
export type Haptic = 'tap' | 'select' | 'success' | 'warn' | 'buzz';

let iosSwitch: HTMLLabelElement | null = null;

/**
 * iOS Safari has no Vibration API, but toggling a native `<input switch>` produces a haptic tick
 * (iOS 18+). It only works inside a user gesture, so it's used for taps only.
 */
function iosTick() {
  if (!iosSwitch) {
    const label = document.createElement('label');
    label.ariaHidden = 'true';
    label.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    label.appendChild(input);
    document.body.appendChild(label);
    iosSwitch = label;
  }
  iosSwitch.click();
}

export function haptic(kind: Haptic = 'tap', fromGesture = false): void {
  if (!usePrefs.getState().haptics) return;
  if (typeof navigator.vibrate === 'function') navigator.vibrate(PATTERNS[kind] ?? 12);
  else if (fromGesture) iosTick();
}

/** Keeps the screen awake while `active` (players shouldn't have their phone lock mid-game). */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
        if (cancelled) await lock.release();
      } catch {
        // Battery saver or an unsupported browser — not critical.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    void acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => {});
    };
  }, [active]);
}
