import { useEffect, useState } from 'react';
import { newYorkNow } from '../lib/dates.ts';
import { LIVE_RAILROADS } from '../lib/railroads.ts';
import type { LiveDay, Railroad } from '../lib/types.ts';

const EVERY = 30_000;
/** After this long without an update, go back to scheduled times. */
const GIVE_UP = 3 * 60_000;

export type LiveState = Partial<Record<Railroad, { day?: LiveDay; failed: boolean }>>;

/** The time in New York, kept current while the page is open. */
export function useNow() {
  const [now, setNow] = useState(() => newYorkNow());
  useEffect(() => {
    const tick = () => setNow((old) => {
      const next = newYorkNow();
      return next.date === old.date && next.minutes === old.minutes ? old : next;
    });
    const timer = setInterval(tick, 5000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return now;
}

/** Live trains for both railroads, checked every 30 seconds while the page is on screen. */
export function useLive(date: string, today: string): LiveState {
  const [state, setState] = useState<LiveState>({});
  const on = date === today;
  useEffect(() => {
    if (!on) return;
    let stopped = false;
    let last = 0;
    const check = async (railroad: Railroad) => {
      let day: LiveDay | undefined;
      try {
        const response = await fetch(`/data/live?railroad=${railroad}`, { signal: AbortSignal.timeout(15_000) });
        if (response.ok) day = await response.json();
        if (day?.date !== today) day = undefined;
      } catch { /* Shown below as failed. */ }
      if (stopped) return;
      setState((old) => {
        const kept = day ?? old[railroad]?.day;
        const usable = kept && kept.date === today && Date.now() - kept.checked < GIVE_UP + EVERY;
        return { ...old, [railroad]: { day: usable ? kept : undefined, failed: !day } };
      });
    };
    const poll = () => {
      if (document.hidden) return;
      last = Date.now();
      LIVE_RAILROADS.forEach(check);
    };
    const wake = () => { if (!document.hidden && Date.now() - last > EVERY / 2) poll(); };
    poll();
    const timer = setInterval(poll, EVERY);
    document.addEventListener('visibilitychange', wake);
    addEventListener('online', wake);
    return () => { stopped = true; clearInterval(timer); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); };
  }, [on, today]);
  return on ? state : {};
}
