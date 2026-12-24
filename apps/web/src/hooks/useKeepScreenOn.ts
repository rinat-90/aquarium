import { useEffect } from 'react';

/**
 * Keeps the screen from dimming or locking while the page is in front.
 * Browsers without this, or low on battery, simply behave as before.
 */
export function useKeepScreenOn(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let ended = false;
    let lock: WakeLockSentinel | null = null;

    const request = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (ended) void next.release();
        else lock = next;
      } catch {
        // Refused, for example to save battery. The aquarium works without it.
      }
    };

    // The browser lets go whenever the page is hidden.
    const onVisibility = () => void request();
    document.addEventListener('visibilitychange', onVisibility);
    void request();

    return () => {
      ended = true;
      document.removeEventListener('visibilitychange', onVisibility);
      void lock?.release();
    };
  }, [on]);
}
