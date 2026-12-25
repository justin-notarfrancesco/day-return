import { WEEKDAYS, addDays, holiday, weekday } from './dates.ts';

/** Opening and closing time, in minutes after midnight. */
export type Hours = [open: number, close: number];

export interface Venue {
  name: string;
  /** Sunday first. Null is closed. */
  week: (Hours | null)[];
  /** Days that differ: "MM-DD" every year, a full date once, or around Thanksgiving. */
  except?: Record<string, { name: string; hours: Hours | null }>;
  /** Different hours for one weekday in some months. */
  seasonal?: { day: number; months: number[]; hours: Hours }[];
  /** True when the venue changes its hours in ways we couldn't confirm. */
  varies?: boolean;
  source: string;
  checked: string;
}

export type OpenDay = { state: 'open'; hours: Hours } | { state: 'closed'; when: string; usual: boolean } | { state: 'unknown'; when: string };

const EVES: Record<string, string> = { '12-24': 'Christmas Eve', '12-31': "New Year's Eve" };

export function openOn(venue: Venue, iso: string): OpenDay {
  const key = holiday(iso) === 'Thanksgiving Day' ? 'thanksgiving' : holiday(addDays(iso, 1)) === 'Thanksgiving Day' ? 'thanksgiving-eve' : iso.slice(5);
  const special = venue.except?.[iso] ?? venue.except?.[key];
  if (special) return special.hours ? { state: 'open', hours: special.hours } : { state: 'closed', when: special.name, usual: false };
  const when = holiday(iso) ?? EVES[iso.slice(5)];
  if (venue.varies && when) return { state: 'unknown', when };
  const day = weekday(iso);
  const hours = venue.seasonal?.find((s) => s.day === day && s.months.includes(+iso.slice(5, 7)))?.hours ?? venue.week[day];
  return hours ? { state: 'open', hours } : { state: 'closed', when: `${WEEKDAYS[day]}s`, usual: true };
}

/** Minutes between arriving and leaving when the venue is open. */
export const openMinutes = ([open, close]: Hours, arrive: number, leave: number) => Math.max(0, Math.min(close, leave) - Math.max(open, arrive));
