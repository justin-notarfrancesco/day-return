import { daysIn, isIso, monthOf, monthsFrom, newYorkNow, suggestDay, toIso, yearOf } from '../lib/dates.ts';
import { ALL_RAILROADS } from '../lib/railroads.ts';
import type { Railroad, ScheduleDay } from '../lib/types.ts';

// index.astro loads this file directly, so it runs before the planner's own code has downloaded.
// Keep it small: no React and no places.

export const opened = newYorkNow();
export const months = monthsFrom(opened.date);
export const firstDate = suggestDay(yearOf(opened.date), monthOf(opened.date), opened);

/** The date in the page's address, or the suggested one if it's missing or out of range. */
export function dateFrom(q: URLSearchParams): string {
  const date = q.get('date') ?? '';
  const end = months.at(-1)!;
  return isIso(date) && date >= opened.date && date <= toIso(end.year, end.month, daysIn(end.year, end.month)) ? date : firstDate;
}

/** Longest to wait for one railroad before showing the others without it. */
const SLOW = 15_000;
const cache = new Map<string, Promise<ScheduleDay>>();
export function load(railroad: Railroad, date: string): Promise<ScheduleDay> {
  const url = `/data/schedule?${new URLSearchParams({ railroad, date })}`;
  if (!cache.has(url)) {
    const request = fetch(url, { signal: AbortSignal.timeout(SLOW) }).then((r) => {
      if (!r.ok) throw new Error(`${url} returned ${r.status}`);
      return r.json() as Promise<ScheduleDay>;
    });
    request.catch(() => cache.delete(url));
    cache.set(url, request);
  }
  return cache.get(url)!;
}

/** Gets a day ready before it's asked for. A failure is forgotten, so picking the day tries again. */
export const loadEarly = (date: string) => { for (const railroad of ALL_RAILROADS) void load(railroad, date); };

loadEarly(dateFrom(new URLSearchParams(location.search)));
