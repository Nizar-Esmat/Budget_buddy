import { useCallback, useEffect, useState } from 'react';
import { getActiveLockoutUntilMs } from '@/services/appLock';

/**
 * Tracks active PIN attempt cooldown countdowns persisted in SecureStore.
 */
export function usePinCooldown(active: boolean) {
  const [lockedUntilMs, setLockedUntilMs] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  const syncLockout = useCallback(async () => {
    const until = await getActiveLockoutUntilMs();
    setLockedUntilMs(until);
    if (until && until > Date.now()) {
      setRemainingSeconds(Math.ceil((until - Date.now()) / 1000));
    } else {
      setRemainingSeconds(0);
    }
    return until;
  }, []);

  useEffect(() => {
    if (!active) return;
    syncLockout().catch(() => {});
  }, [active, syncLockout]);

  useEffect(() => {
    if (!lockedUntilMs) {
      setRemainingSeconds(0);
      return;
    }

    const update = () => {
      const diff = lockedUntilMs - Date.now();
      if (diff <= 0) {
        setLockedUntilMs(null);
        setRemainingSeconds(0);
        return false;
      }
      setRemainingSeconds(Math.ceil(diff / 1000));
      return true;
    };

    if (!update()) return;
    const timer = setInterval(() => {
      if (!update()) {
        clearInterval(timer);
      }
    }, 500);

    return () => clearInterval(timer);
  }, [lockedUntilMs]);

  const applyLockout = useCallback((untilMs: number | undefined) => {
    if (untilMs && untilMs > Date.now()) {
      setLockedUntilMs(untilMs);
      setRemainingSeconds(Math.ceil((untilMs - Date.now()) / 1000));
    }
  }, []);

  return {
    isCoolingDown: remainingSeconds > 0,
    remainingSeconds,
    syncLockout,
    applyLockout,
  };
}
