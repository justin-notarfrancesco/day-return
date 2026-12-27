import { daysIn, isIso, monthOf, monthsFrom, newYorkNow, suggestDay, toIso, yearOf } from '../lib/dates.ts';
import type { Railroad, ScheduleDay } from '../lib/types.ts';

// Part of the script inside the page's HTML (see early.ts), so keep it small: no React and no places.

export const opened = newYorkNow();
export const months = monthsFrom(opened.date);
export const firstDate = suggestDay(yearOf(opened.date), monthOf(opened.date), opened);

const end = months.at(-1)!;
export const lastDate = toIso(end.year, end.month, daysIn(end.year, end.month));

/** The date in the page's address, or the suggested one if it's missing or out of range. */
export function dateFrom(q: URLSearchParams): string {
  const date = q.get('date') ?? '';
  return isIso(date) && date >= opened.date && date <= lastDate ? date : firstDate;
}

export const scheduleUrl = (railroad: Railroad, date: string) => `/data/schedule?${new URLSearchParams({ railroad, date })}`;

/** Longest to wait for one railroad before showing the others without it. */
const SLOW = 15_000;
export async function request(url: string): Promise<ScheduleDay> {
  const r = await fetch(url, { signal: AbortSignal.timeout(SLOW) });
  if (!r.ok) throw new Error(`${url} returned ${r.status}`);
  return r.json();
}
