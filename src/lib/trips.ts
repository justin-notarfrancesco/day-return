import { monthOf } from './dates.ts';
import { openMinutes, openOn } from './hours.ts';
import type { Place } from './places.ts';
import type { Alert, Journey, Leg, Trains } from './types.ts';

/** Less time than this and it isn't a day trip. */
export const MIN_STAY = 120;

/** Names a trip by its trains, so a link still works after the times change. */
export const keyOf = (j: Journey) => `${j.terminal}.${j.legs.map((l) => l.train).join('.')}`;
export const ride = (j: Journey) => j.arrive - j.depart;

export interface Trip {
  place: Place;
  out: Journey;
  back: Journey;
  stay: number;
}

/** The latest train that still gets home in time. Of trains leaving together, the quicker one. */
export function lastBack(back: Journey[], after: number, homeBy: number): Journey | undefined {
  return back.filter((j) => !j.problem && j.depart >= after && j.arrive <= homeBy)
    .sort((a, b) => b.depart - a.depart || a.arrive - b.arrive)[0];
}

/** The round trip with the most time there. */
export function bestTrip(place: Place, trains: Trains, leaveAfter: number, homeBy: number): Trip | undefined {
  const out = trains.out.filter((j) => !j.problem && j.depart >= leaveAfter).sort((a, b) => a.arrive - b.arrive || b.depart - a.depart)[0];
  if (!out) return;
  const back = lastBack(trains.back, out.arrive + MIN_STAY, homeBy);
  return back && { place, out, back, stay: back.depart - out.arrive };
}

export function clock(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h} hr`, m && `${m} min`].filter(Boolean).join(' ') || '0 min';
}

/** The time you can use: while the main attraction is open, or all of it for a town or a beach. */
export function usable({ place, out, back, stay }: Trip, date: string): number {
  if (!place.venue) return stay;
  const day = openOn(place.venue, date);
  return day.state === 'open' ? openMinutes(day.hours, out.arrive, back.depart) : 0;
}

/** Less usable time than this and a trip goes below the others in "Best this month". */
const GOOD_STAY = 180;

/** Whether there's enough to do there, and more of it than time on trains. */
const worthwhile = (trip: Trip, date: string) => usable(trip, date) >= Math.max(GOOD_STAY, ride(trip.out) + ride(trip.back));

const inSeason = ({ place }: Trip, date: string) => place.months.includes(monthOf(date));

/** Places in season first, then worthwhile trips, then the shortest season, then the most usable time. */
export const bestThisMonth = (date: string) => (a: Trip, b: Trip): number =>
  +inSeason(b, date) - +inSeason(a, date) || +worthwhile(b, date) - +worthwhile(a, date) || a.place.months.length - b.place.months.length || usable(b, date) - usable(a, date);

/** What the attraction's hours mean for this trip, in a sentence. */
export function hoursNote({ place, out, back }: Pick<Trip, 'place' | 'out' | 'back'>, date: string): { text: string; warn: boolean } | undefined {
  if (!place.venue) return;
  const { name, varies } = place.venue;
  const day = openOn(place.venue, date);
  if (day.state === 'unknown') return { text: `${name} may be closed or have different hours on ${day.when}. Check before you go.`, warn: true };
  if (day.state === 'closed') return { text: `${name} is ${day.usual ? 'usually ' : ''}closed on ${day.when}.`, warn: true };
  const [open, close] = day.hours;
  const minutes = openMinutes(day.hours, out.arrive, back.depart);
  const hours = `${name} is ${varies ? 'usually ' : ''}open ${clock(open)} to ${clock(close)}`;
  return minutes ? { text: `${hours}, so for ${duration(minutes)} of your time there.`, warn: false } : { text: `${hours}, which misses this trip.`, warn: true };
}

/** How often trains leave around a time, or nothing when there are too few to say. */
export function everyMinutes(journeys: Journey[], around: number): number | undefined {
  const near = journeys.map((j) => j.depart).filter((d) => Math.abs(d - around) <= 45);
  if (near.length < 3) return undefined;
  const gap = (near.at(-1)! - near[0]!) / (near.length - 1);
  return gap > 12 ? Math.round(gap / 5) * 5 : Math.max(2, Math.round(gap));
}

export const money = (n: number) => `$${n.toFixed(2)}`;
export const TERMINALS = { gct: 'Grand Central', penn: 'Penn Station', herald: 'Herald Square', pier11: 'Wall St/Pier 11' } as const;

/** When the first train was due to leave, whether or not it's on time. */
export const dueOut = (j: Journey) => j.legs[0]!.planned?.[0] ?? j.depart;
export const dueIn = (j: Journey) => j.legs.at(-1)!.planned?.[1] ?? j.arrive;
export const isLive = (j: Journey) => j.legs.some((l) => l.planned);
const lateBy = (leg: Leg) => (leg.planned ? leg.depart - leg.planned[0] : 0);

/** A few words on how a trip is running, or nothing for a scheduled trip. */
export function statusOf(j: Journey): { text: string; bad: boolean } | undefined {
  if (j.problem) {
    const text = { canceled: 'Canceled', suspended: 'Service suspended', missed: `Likely missed change at ${j.legs[j.problem.leg - 1]?.to}` }[j.problem.kind];
    return { text, bad: true };
  }
  const first = j.legs[0]!;
  if (first.held) return { text: 'Delayed, no new time yet', bad: true };
  if (lateBy(first) >= 2) return { text: `${lateBy(first)} min late`, bad: true };
  if (lateBy(first) <= -2) return { text: `Leaves ${-lateBy(first)} min early`, bad: true };
  if (j.arrive - dueIn(j) >= 5) return { text: `Arrives ${j.arrive - dueIn(j)} min late`, bad: true };
  return first.planned ? { text: 'On time', bad: false } : undefined;
}

/** Where you change trains, and how long you have. The time is left out when the change won't work. */
export function changes(j: Journey): string {
  const at = j.legs.slice(0, -1).map((l, i) => (j.problem ? l.to : `${l.to}, ${duration(j.legs[i + 1]!.depart - l.arrive)}`));
  return `Change at ${at.join(', then ')}`;
}

/** What went wrong with a trip someone chose, in a sentence. */
export function explain(j: Journey): string {
  const { kind, leg, partial } = j.problem!;
  const train = j.legs[leg]!;
  const time = clock(train.planned?.[0] ?? train.depart);
  if (kind === 'missed') return `The ${clock(dueOut(j))} is running late, so you'd probably miss the ${time} from ${j.legs[leg - 1]!.to}.`;
  const name = `The ${time}${leg ? ` from ${j.legs[leg - 1]!.to}` : ''}`;
  if (kind === 'suspended') return 'Service is suspended on a line this trip uses.';
  return partial ? `${name} isn't running all the way to ${train.to}.` : `${name} is canceled.`;
}

/** Alerts for a place: the ones about its line, unless they're only about stations or trains you don't use. */
export function alertsFor(alerts: Alert[] | undefined, routes: string[], legs: Leg[]): Alert[] {
  const stops = legs.flatMap((l) => l.stops);
  return (alerts ?? []).filter((a) => (!a.train || legs.some((l) => l.train === a.train)) && a.where.some((w) => routes.includes(w.route) && (!w.stop || stops.includes(w.stop))));
}
