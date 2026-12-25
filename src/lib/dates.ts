import type { Season } from './places.ts';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const pad = (n: number) => String(n).padStart(2, '0');
export const toIso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const yearOf = (iso: string) => +iso.slice(0, 4);
export const monthOf = (iso: string) => +iso.slice(5, 7);
export const dayOf = (iso: string) => +iso.slice(8);
export const weekday = (iso: string) => utc(iso).getUTCDay();
export const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
export const isIso = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(+utc(s)) && utc(s).toISOString().startsWith(s);

export const seasonOf = (month: number): Season =>
  month === 12 || month <= 2 ? 'winter' : month <= 5 ? 'spring' : month <= 8 ? 'summer' : 'fall';

export const longDate = (iso: string) => `${WEEKDAYS[weekday(iso)]}, ${MONTHS[monthOf(iso) - 1]} ${dayOf(iso)}`;

/** Before this hour it still counts as the night before, so a late trip home isn't cut off at midnight. */
const NEW_DAY = 3;

/** The travel date and minutes after its midnight in New York, wherever the visitor is. */
export function newYorkNow(at = new Date()): { date: string; minutes: number } {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(at).map((p) => [p.type, p.value]));
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const minutes = +parts.hour! * 60 + +parts.minute!;
  return minutes < NEW_DAY * 60 ? { date: addDays(date, -1), minutes: minutes + 1440 } : { date, minutes };
}

export const addDays = (iso: string, days: number) => new Date(+utc(iso) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * When a timetable's day starts, in seconds. Timetables count from 12 hours before noon, which
 * keeps them right on the two days a year when the clocks change.
 */
export function startOfDay(iso: string): number {
  const noon = Date.parse(`${iso}T12:00:00Z`);
  const hour = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', hour: '2-digit' }).format(noon);
  return noon / 1000 + (12 - hour) * 3600 - 12 * 3600;
}

/** Twelve months, starting with this one. */
export function monthsFrom(today: string): { year: number; month: number }[] {
  return Array.from({ length: 12 }, (_, i) => {
    const n = monthOf(today) - 1 + i;
    return { year: yearOf(today) + Math.floor(n / 12), month: (n % 12) + 1 };
  });
}

/** The day to suggest: the first Saturday left in the month, then a Sunday, then the next free day. */
export function suggestDay(year: number, month: number, now: { date: string; minutes: number }): string {
  const days = Array.from({ length: daysIn(year, month) }, (_, i) => toIso(year, month, i + 1))
    .filter((d) => d > now.date || (d === now.date && now.minutes < 9 * 60));
  return days.find((d) => weekday(d) === 6) ?? days.find((d) => weekday(d) === 0) ?? days[0] ?? now.date;
}

const nth = (year: number, month: number, day: number, n: number) => {
  const first = weekday(toIso(year, month, 1));
  return toIso(year, month, 1 + ((day - first + 7) % 7) + (n - 1) * 7);
};

/** Days when Metro-North and the LIRR charge off-peak fares on every train, from the MTA's fare page. */
export function holiday(iso: string): string | undefined {
  const y = yearOf(iso);
  const lastMondayOfMay = nth(y, 5, 1, 5).slice(5, 7) === '05' && +nth(y, 5, 1, 5).slice(8) <= 31 ? nth(y, 5, 1, 5) : nth(y, 5, 1, 4);
  const thanksgiving = nth(y, 11, 4, 4);
  const days: Record<string, string> = {
    [toIso(y, 1, 1)]: "New Year's Day",
    [nth(y, 1, 1, 3)]: 'Martin Luther King Jr. Day',
    [nth(y, 2, 1, 3)]: 'Presidents Day',
    [lastMondayOfMay]: 'Memorial Day',
    [toIso(y, 7, 4)]: 'Independence Day',
    [nth(y, 9, 1, 1)]: 'Labor Day',
    [thanksgiving]: 'Thanksgiving Day',
    [toIso(y, 11, dayOf(thanksgiving) + 1)]: 'the day after Thanksgiving',
    [toIso(y, 12, 25)]: 'Christmas Day',
  };
  return days[iso];
}

/**
 * Railroads publish only a few months ahead. For later dates this finds the latest ordinary day
 * with the same weekday, to stand in as a sample.
 */
export function serviceDate(iso: string, available: string[]): { date: string; sample: boolean } | undefined {
  if (available.includes(iso)) return { date: iso, sample: false };
  const same = available.filter((d) => weekday(d) === weekday(iso) && !holiday(d)).sort();
  return same.length ? { date: same.at(-1)!, sample: true } : undefined;
}
