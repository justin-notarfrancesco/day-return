import { holiday, weekday } from './dates.ts';
import { dueIn, dueOut } from './trips.ts';
import type { Journey, Terminal, Trains } from './types.ts';

type Run = { days: number[]; out: string; back: string };
interface Period { from: string; to: string; runs: Run[] }

/** A ferry that meets a train. Its operator has no schedule file, so the times are copied by hand. */
export interface Boat {
  operator: string;
  /** Where the boat leaves from, as the train's station is called. */
  station: string;
  /** Minutes to allow between the station and the dock, on foot. */
  walk: number;
  /** Minutes on the water. */
  ride: number;
  /** An adult round trip. */
  roundTrip: number;
  periods: Period[];
  source: string;
  checked: string;
}

const MON_THU = [1, 2, 3, 4];
const WEEKDAYS = [1, 2, 3, 4, 5];
const [SUN, FRI, SAT] = [0, 5, 6];

/**
 * Ocean Beach, copied from the operator's site and, for past seasons, the Internet Archive's copies of it.
 * Boats that ran on only some dates in a period are left out. No timetable was found for April 10 to
 * May 14 or September 9 to November 8.
 */
const OCEAN_BEACH: Period[] = [
  { from: '2026-01-02', to: '2026-03-08', runs: [
    { days: WEEKDAYS, out: '7:00 10:10 12:30 15:30', back: '7:40 10:50 13:20 16:10' },
    { days: [SAT], out: '10:10 15:30', back: '12:00 16:15' },
    { days: [SUN], out: '10:10 12:30 15:30', back: '10:50 13:20 16:20' },
  ] },
  { from: '2026-03-09', to: '2026-04-09', runs: [
    { days: WEEKDAYS, out: '7:00 10:10 13:00 16:05', back: '7:40 10:50 13:45 16:40' },
    { days: [SAT], out: '7:00 9:10 11:00 13:00 16:00', back: '7:40 9:50 11:30 13:40 16:50' },
    { days: [SUN], out: '9:10 11:00 13:00 16:00', back: '9:50 11:30 13:40 16:50' },
  ] },
  ...[
    { from: '2026-05-15', to: '2026-06-07', out: '7:00 9:10 10:50 13:25 16:10 18:00 20:00', back: '7:40 9:50 11:20 14:00 16:50 18:40 20:50' },
    { from: '2026-06-08', to: '2026-06-18', out: '7:00 9:10 10:50 12:10 13:25 14:50 16:10 18:00 20:00', back: '7:40 9:50 11:20 12:45 14:00 15:30 16:50 18:40 20:50' },
  ].map(({ from, to, out, back }): Period => ({ from, to, runs: [
    { days: MON_THU, out, back },
    { days: [FRI], out: '7:00 9:20 10:50 12:10 13:50 14:45 16:10 17:00 18:10 19:20 20:50 22:30', back: '7:40 10:00 11:30 12:50 14:30 15:30 16:50 17:40 18:50 20:00 21:30 23:30' },
    { days: [SAT], out: '7:00 8:20 9:20 10:00 10:50 11:25 12:10 13:00 13:50 14:45 16:10 17:00 18:10 19:20 20:50 22:30', back: '7:40 8:50 10:00 10:35 11:30 12:00 12:50 13:40 14:30 15:30 16:50 17:40 18:50 20:00 21:30 23:30' },
    { days: [SUN], out: '7:00 8:20 9:20 10:00 10:50 11:25 12:10 13:00 13:50 14:45 16:10 17:00 18:10 19:20 20:50', back: '7:40 8:50 10:00 10:35 11:30 12:00 12:50 13:40 14:30 15:30 16:50 17:40 18:50 20:00 21:30' },
  ] })),
  { from: '2026-06-19', to: '2026-09-08', runs: [
    { days: MON_THU, out: '7:00 8:20 9:20 10:10 10:50 11:30 12:10 13:30 14:50 16:10 17:30 18:50 20:10 21:20 22:45', back: '6:00 7:40 8:50 10:00 10:50 11:30 12:10 12:45 14:10 15:30 16:50 18:10 19:30 20:45 22:00 23:30' },
    ...[{ days: [FRI], first: '6:00 ', last: ' 23:50' }, { days: [SAT], first: '', last: ' 23:50' }, { days: [SUN], first: '', last: '' }].map(({ days, first, last }): Run => ({
      days, out: '7:00 8:20 9:20 10:00 10:50 11:30 12:10 13:00 14:10 15:00 16:10 17:20 18:35 19:50 21:10 22:20',
      back: `${first}7:40 8:50 10:00 10:40 11:30 12:10 12:50 13:40 14:50 15:35 16:45 18:00 19:10 20:30 21:45 22:50${last}`,
    })),
  ] },
  // The Thanksgiving week exceptions have passed, so this is how it runs from December 5.
  { from: '2026-11-09', to: '2026-12-31', runs: [
    { days: [1, FRI], out: '7:00 10:00 12:30 15:30', back: '7:40 10:40 13:10 16:15' },
    { days: [2, 3, 4], out: '7:00 10:00 15:30', back: '7:40 13:10 16:15' },
    { days: [SAT, SUN], out: '9:30 14:50', back: '12:00 15:35' },
  ] },
];

export const FIRE_ISLAND: Boat = {
  operator: 'Fire Island Ferries', station: 'Bay Shore', walk: 25, ride: 30, roundTrip: 25, periods: OCEAN_BEACH,
  source: 'https://fireislandferries.com/schedules/ocean-beach/', checked: '2026-12-26',
};

const minutes = (list: string) => list.split(' ').map((t) => { const [h, m] = t.split(':').map(Number); return h! * 60 + m!; });

export interface BoatDay { out: number[]; back: number[]; /** From the same time of an earlier year. */ sample: boolean }

/** A date's boats, or the same time of year from the last timetable when its own isn't out. Nothing when there's neither. */
export function boatsOn(boat: Boat, date: string): BoatDay | undefined {
  if (['12-25', '01-01'].includes(date.slice(5))) return { out: [], back: [], sample: false };
  const exact = boat.periods.find((p) => p.from <= date && date <= p.to);
  const period = exact ?? boat.periods.find((p) => p.from.slice(5) <= date.slice(5) && date.slice(5) <= p.to.slice(5));
  if (!period) return;
  // Summer's Monday holidays use the Sunday timetable.
  const day = ['Memorial Day', 'Labor Day'].includes(holiday(date) ?? '') ? SUN : weekday(date);
  const run = period.runs.find((r) => r.days.includes(day))!;
  return { out: minutes(run.out), back: minutes(run.back), sample: !exact };
}

/** Longest to wait at the dock or the station, on top of the walk. */
const MAX_WAIT = 90;
/** The walk can be hurried, or a taxi taken, by this much before a late train means a missed boat. */
const HURRY = 10;

const trainsOf = (j: Journey) => `${j.terminal}.${j.legs.map((l) => l.train).join('.')}`;

/** Adds the boat to trains that only go as far as its station. Works on live trains too. */
export function withBoat(trains: Trains, boat: Boat, to: string, date: string): Trains {
  const day = boatsOn(boat, date);
  if (!day) return { out: [], back: [] };
  const terminals = (list: Journey[]) => [...new Set(list.map((j) => j.terminal))] as Terminal[];
  const works = (j: Journey) => !j.problem;
  const leg = (depart: number, arriveAt: string) => ({ train: `boat${depart}`, route: 'boat', stops: ['', ''] as [string, string], to: arriveAt, depart, arrive: depart + boat.ride });

  const out: Journey[] = [];
  const used = new Set<string>();
  for (const sail of day.out) {
    const join = (j: Journey): Journey => ({ ...j, arrive: sail + boat.ride, legs: [...j.legs, leg(sail, to)] });
    for (const terminal of terminals(trains.out)) {
      const near = (arrive: number) => arrive <= sail - boat.walk && arrive >= sail - boat.walk - MAX_WAIT;
      const list = trains.out.filter((j) => j.terminal === terminal);
      // The train to plan on, even if today it's canceled or running late, so the page can say so.
      const planned = list.filter((j) => near(dueIn(j))).sort((a, b) => dueOut(b) - dueOut(a) || dueIn(a) - dueIn(b))[0];
      if (planned?.problem) out.push(join(planned));
      else if (planned && planned.arrive > sail - boat.walk + HURRY) out.push({ ...join(planned), problem: { kind: 'missed', leg: planned.legs.length } });
      const best = planned && works(planned) && planned.arrive <= sail - boat.walk + HURRY ? planned
        : list.filter((j) => works(j) && near(j.arrive)).sort((a, b) => b.depart - a.depart || a.arrive - b.arrive)[0];
      // One train can make two boats. Take the first.
      if (!best || used.has(trainsOf(best))) continue;
      used.add(trainsOf(best));
      out.push(join(best));
    }
  }

  const back: Journey[] = [];
  const last = new Map<string, Journey>();
  for (const sail of day.back) {
    const ready = sail + boat.ride + boat.walk;
    const join = (j: Journey): Journey => ({
      ...j, depart: sail, legs: [leg(sail, boat.station), ...j.legs], ...(j.problem ? { problem: { ...j.problem, leg: j.problem.leg + 1 } } : {}),
    });
    for (const terminal of terminals(trains.back)) {
      const near = (depart: number) => depart >= ready && depart <= ready + MAX_WAIT;
      const list = trains.back.filter((j) => j.terminal === terminal);
      const planned = list.filter((j) => near(dueOut(j))).sort((a, b) => dueIn(a) - dueIn(b) || dueOut(b) - dueOut(a))[0];
      if (planned?.problem) back.push(join(planned));
      const best = planned && works(planned) ? planned : list.filter((j) => works(j) && near(j.depart)).sort((a, b) => a.arrive - b.arrive || b.depart - a.depart)[0];
      // Two boats can meet the same train. Keep the later one, for more time there.
      if (best) last.set(trainsOf(best), join(best));
    }
  }
  back.push(...last.values());

  const order = (a: Journey, b: Journey) => a.depart - b.depart || a.arrive - b.arrive;
  return { out: out.sort(order), back: back.sort(order) };
}
