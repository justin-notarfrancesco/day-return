import type { Place } from './places.ts';
import type { Journey, Railroad } from './types.ts';
import { holiday, weekday } from './dates.ts';

/** Adult fares to and from Manhattan: one-way peak, one-way off-peak, weekday Day Pass. */
export const FARES: Record<Railroad, Record<number, [number, number, number]>> = {
  // Metro-North, Hudson and Harlem lines (2 to 10), effective January 4, 2026.
  // New Haven Line (11 and up): Connecticut zones as listed July 1, 2026.
  mnr: {
    2: [7.25, 5.25, 14.5], 5: [16, 11.75, 28.75], 7: [21.75, 16, 39.25], 8: [25, 18.5, 45], 9: [28.25, 21, 50.75],
    15: [16, 11.75, 28.75], 17: [19, 14, 34.25], 21: [27.25, 20.25, 49],
  },
  // Long Island Rail Road, effective January 4, 2026.
  lirr: { 7: [15.25, 11.25, 27.5], 10: [21.5, 16, 38.75], 14: [33, 24.5, 59.5] },
  // NJ Transit, effective July 1, 2026. One price all day, and a round trip is two one-ways.
  // Zones are from its New York Penn Station fare chart, which lists Princeton apart from them (0 here).
  njt: { 0: [21.6, 21.6, 43.2], 18: [19.5, 19.5, 39], 21: [19.75, 19.75, 39.5], 23: [20.35, 20.35, 40.7] },
  // Subway, effective January 4, 2026. One price everywhere, all day.
  subway: { 0: [3, 3, 6] },
  // NYC Ferry, from its ticket page on December 26, 2026. One price everywhere, all day.
  ferry: { 0: [5, 5, 10] },
};

export interface Fare {
  out: number;
  back: number;
  total: number;
  dayPass: boolean;
  /** A round trip on the boat, when the train doesn't go all the way. Part of the total. */
  boat?: number;
}

export function isPeak(journey: Journey, date: string): boolean {
  const day = weekday(date);
  return journey.peak && day !== 0 && day !== 6 && !holiday(date);
}

/** The cheapest adult round trip: two one-way tickets, or a Day Pass when that costs less. */
export function fareFor(place: Place, date: string, out: Journey, back: Journey): Fare {
  const [peak, offPeak, dayPass] = FARES[place.railroad][place.zone]!;
  const fare = { out: isPeak(out, date) ? peak : offPeak, back: isPeak(back, date) ? peak : offPeak };
  const tickets = fare.out + fare.back;
  const boat = place.boat?.roundTrip;
  return { ...fare, total: Math.min(dayPass, tickets) + (boat ?? 0), dayPass: dayPass < tickets, ...(boat ? { boat } : {}) };
}
