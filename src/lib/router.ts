import type { Leg } from './types.ts';

export interface TrainStop {
  stop: string;
  arrive: number;
  depart: number;
  board: boolean;
  alight: boolean;
  early?: boolean;
  /** Scheduled times, when the main ones are live. */
  planned?: [number, number];
  held?: boolean;
}

/** One train on one day, with times in minutes after midnight. */
export interface Train {
  id: string;
  route: string;
  peak: boolean;
  stops: TrainStop[];
}

export interface Route {
  depart: number;
  arrive: number;
  peak: boolean;
  bus: boolean;
  early: boolean;
  legs: Omit<Leg, 'to'>[];
}

/** Minutes allowed for a change the railroad hasn't timed itself. */
export const MIN_CHANGE = 5;
/** Nobody wants a longer wait than this in the middle of a trip. */
export const MAX_CHANGE = 45;
const MAX_TRAINS = 3;
/** An extra change has to save at least this many minutes to be worth showing. */
const CHANGE_PENALTY = 10;

/** Metro-North gives replacement buses numbers like B1538 and EB1922. */
export const isBus = (train: string) => /^[A-Z]*B\d/.test(train);

interface Label {
  arrive: number;
  train: Train;
  from: TrainStop;
  to: TrainStop;
  previous?: Label;
}

const last = <T>(items: T[]) => items[items.length - 1]!;

/** Every sensible way from one station to another, without changing at any of the stations in `avoid`. */
export function findRoutes(trains: Train[], from: string, to: string, timed: Set<string>, window: [number, number], avoid: string[] = [], minChange = MIN_CHANGE): Route[] {
  const found: Route[] = [];
  const ordered = trains.filter((t) => t.stops.length > 1).sort((a, b) => a.stops[0]!.depart - b.stops[0]!.depart);
  const reachesEnd = new Set(ordered.filter((t) => t.stops.some((s) => s.stop === to)));
  for (const first of ordered) {
    const start = first.stops.findIndex((s) => s.stop === from && s.board);
    if (start < 0) continue;
    const depart = first.stops[start]!.depart;
    if (depart < window[0] || depart >= window[1]) continue;
    const nearby = ordered.filter((t) => last(t.stops).arrive > depart && t.stops[0]!.depart < depart + 300);
    let soonest = Infinity;

    let reached = new Map<string, Label[]>();
    const ride = (train: Train, index: number, into: Map<string, Label[]>, previous?: Label) => {
      for (const stop of train.stops.slice(index + 1)) {
        if (!stop.alight || stop.stop === from || (stop.stop !== to && avoid.includes(stop.stop))) continue;
        const label = { arrive: stop.arrive, train, from: train.stops[index]!, to: stop, previous };
        const labels = into.get(stop.stop);
        if (labels) labels.push(label);
        else into.set(stop.stop, [label]);
      }
    };
    ride(first, start, reached);
    for (let count = 1; count <= MAX_TRAINS; count++) {
      const best = reached.get(to)?.reduce((a, b) => (b.arrive < a.arrive ? b : a));
      if (best && best.arrive < soonest) {
        soonest = best.arrive;
        found.push(describe(best));
      }
      if (count === MAX_TRAINS) break;
      const next = new Map<string, Label[]>();
      for (const train of nearby) {
        // The last train allowed has to be one that goes to the destination.
        if (count === MAX_TRAINS - 1 && !reachesEnd.has(train)) continue;
        if (train.stops[0]!.depart >= soonest) break;
        for (let i = 0; i < train.stops.length - 1; i++) {
          const stop = train.stops[i]!;
          // Another change can't help once this train is later than an arrival already found.
          if (stop.depart >= soonest) break;
          if (!stop.board) continue;
          const label = reached.get(stop.stop)?.find((l) => {
            const wait = stop.depart - l.arrive;
            if (l.train === train || wait < 0 || wait > MAX_CHANGE) return false;
            return wait >= minChange || timed.has(`${l.train.id}|${train.id}`);
          });
          if (label) {
            ride(train, i, next, label);
            break;
          }
        }
      }
      reached = next;
    }
  }
  return prune(found);
}

function describe(label: Label): Route {
  const legs: Route['legs'] = [];
  let peak = false;
  let early = false;
  for (let l: Label | undefined = label; l; l = l.previous) {
    peak ||= l.train.peak;
    early = !!l.from.early;
    legs.unshift(legOf(l.train, l.from, l.to));
  }
  return { depart: legs[0]!.depart, arrive: label.arrive, peak, bus: legs.some((l) => isBus(l.train)), early, legs };
}

export function legOf(train: Train, from: TrainStop, to: TrainStop): Omit<Leg, 'to'> {
  const live = from.planned || to.planned;
  return {
    train: train.id, route: train.route, stops: [from.stop, to.stop], depart: from.depart, arrive: to.arrive,
    ...(live ? { planned: [from.planned?.[1] ?? from.depart, to.planned?.[0] ?? to.arrive] as [number, number] } : {}),
    ...(from.held ? { held: true } : {}),
  };
}

/** Drops any route that another one beats: leaves no earlier, arrives no later, no more changes. */
export function prune(routes: Route[]): Route[] {
  const cost = (r: Route) => r.arrive + (r.legs.length - 1) * CHANGE_PENALTY;
  const kept: Route[] = [];
  const ordered = [...routes].sort((a, b) => b.depart - a.depart || cost(a) - cost(b));
  for (const route of ordered) {
    if (!kept.some((k) => cost(k) <= cost(route))) kept.push(route);
  }
  return kept.reverse();
}
