import { PLACES } from './places.ts';
import { findRoutes, type Train } from './router.ts';
import type { DayFile, Journey, Railroad, Terminal } from './types.ts';

export const DAY = 1440;
/** When one night ends and the next day's trains begin. Tickets last until 4 AM. */
export const NIGHT = 180;

export const TERMINAL_STOPS: Record<Railroad, Partial<Record<Terminal, string>>> = {
  mnr: { gct: '1' },
  lirr: { gct: '349', penn: '237' },
  njt: { penn: '105' },
  // Each subway place has its own starting station: see `subway` in places.ts.
  subway: {},
  ferry: { pier11: '87' },
};

/** Every trip to and from each of a railroad's places on one day. */
export function solveDay(railroad: Railroad, trains: Train[], timed: Set<string>, names: Record<string, string>): DayFile {
  const day: DayFile = {};
  // Changing in Manhattan means doubling back.
  const avoid = Object.values(TERMINAL_STOPS[railroad]);
  for (const place of PLACES.filter((p) => p.railroad === railroad)) {
    const both = (outbound: boolean) => (Object.entries(TERMINAL_STOPS[railroad]) as [Terminal, string][]).flatMap(([terminal, stop]) => {
      const routes = outbound
        ? findRoutes(trains, stop, place.stopId, timed, [NIGHT, 20 * 60], avoid)
        : findRoutes(trains, place.stopId, stop, timed, [6 * 60, DAY + NIGHT], avoid);
      return routes.map((r): Journey => ({
        depart: r.depart, arrive: r.arrive, terminal, peak: r.peak,
        legs: r.legs.map((l) => ({ ...l, to: names[l.stops[1]] ?? l.stops[1] })),
        ...(r.bus ? { bus: true } : {}),
        ...(r.early ? { early: true } : {}),
      }));
    }).sort((a, b) => a.depart - b.depart || a.arrive - b.arrive);
    day[place.id] = { out: both(true), back: both(false) };
  }
  return day;
}
