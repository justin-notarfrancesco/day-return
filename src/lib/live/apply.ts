import { addDays, startOfDay } from '../dates.ts';
import { legOf, type Train, type TrainStop } from '../router.ts';
import { solveDay } from '../solve.ts';
import type { DayFile, Journey, Leg, Network, Problem, Railroad } from '../types.ts';
import type { StopUpdate, TrainUpdate } from './feed.ts';

/** With less time than this to change trains, assume you'd miss it. */
const TIGHT = 3;

const fromNetwork = (network: Network): Train[] => network.trains.map((t) => ({
  id: t.id, route: t.route, peak: t.peak,
  stops: t.stops.map(([stop, arrive, depart, flags]) => ({ stop, arrive, depart, board: !(flags & 1), alight: !(flags & 2), ...(flags & 4 ? { early: true } : {}) })),
}));

/** The day's trains with live times and cancellations applied. */
export function liveTrains(network: Network, updates: TrainUpdate[], date: string): Train[] {
  const start = startOfDay(date);
  const tomorrow = addDays(date, 1);
  const idOf = (u: TrainUpdate) => (u.date === date ? u.train : u.date === tomorrow ? `${u.train}+` : '');
  const byId = new Map(updates.filter(idOf).map((u) => [idOf(u), u]));
  const trains = fromNetwork(network).map((train) => {
    const update = byId.get(train.id);
    byId.delete(train.id);
    return update && sameRun(train, update, start) ? applyUpdate(train, update, start) : train;
  });
  for (const [id, update] of byId) {
    const extra = update.added && !update.canceled && addedTrain(id, update, start);
    if (extra) trains.push(extra);
  }
  return trains;
}

/** Numbers repeat every day, so times this far from the schedule belong to another day's train. */
const OTHER_DAY = 12 * 60;
function sameRun(train: Train, update: TrainUpdate, start: number): boolean {
  for (const u of update.stops) {
    const time = u.depart ?? u.arrive;
    const stop = train.stops.find((s) => s.stop === u.stop);
    if (time !== undefined && stop) return Math.abs((time - start) / 60 - stop.depart) < OTHER_DAY;
  }
  return true;
}

function applyUpdate(train: Train, update: TrainUpdate, start: number): Train {
  const updates = new Map(update.stops.map((s) => [s.stop, s]));
  let late = 0;
  let previous = -Infinity;
  const stops = train.stops.map((stop): TrainStop => {
    const u = updates.get(stop.stop);
    // A replacement that lists its stops skips any it leaves out.
    const gone = update.canceled || u?.canceled || (update.added && !u);
    const planned: [number, number] = [stop.arrive, stop.depart];
    if (gone) return { ...stop, planned, board: false, alight: false };
    const known = u && (u.arrive ?? u.depart) !== undefined;
    let arrive = known ? toArrive((u.arrive ?? u.depart)!, start) : stop.arrive + late;
    let depart = known ? toDepart((u.depart ?? u.arrive)!, start, stop.depart) : stop.depart + late;
    // With no prediction for this stop, carry the delay forward from the last one that had it.
    if (known) late = Math.max(0, depart - stop.depart);
    arrive = Math.max(arrive, previous);
    depart = Math.max(depart, arrive);
    previous = depart;
    return { ...stop, planned, arrive, depart, ...(u?.held && depart - planned[1] < 2 ? { held: true } : {}) };
  });
  return { ...train, stops };
}

/** Round so nobody is told a train arrives sooner, or leaves later, than it will. */
const toArrive = (seconds: number, start: number) => Math.ceil((seconds - start) / 60 - 0.25);
const toDepart = (seconds: number, start: number, scheduled: number) => {
  const live = Math.floor((seconds - start) / 60);
  // Trains wait for their time, so a prediction a minute early is noise. More than that is a retimed train.
  return live === scheduled - 1 ? scheduled : live;
};

function addedTrain(id: string, update: TrainUpdate, start: number): Train | undefined {
  const known = update.stops.filter((s) => !s.canceled && (s.arrive ?? s.depart) !== undefined);
  if (known.length < 2) return;
  const plan = (s: StopUpdate, at: number) => Math.round((at - (s.delay ?? 0) - start) / 60);
  const stops = known.map((s): TrainStop => {
    const planned: [number, number] = [plan(s, (s.arrive ?? s.depart)!), plan(s, (s.depart ?? s.arrive)!)];
    return { stop: s.stop, arrive: toArrive((s.arrive ?? s.depart)!, start), depart: toDepart((s.depart ?? s.arrive)!, start, planned[1]), board: true, alight: true, planned };
  });
  // Extra trains don't say whether they're peak. Use the MTA's rule for trains to and from the terminals.
  const terminals = ['1', '349', '237'];
  const [first, end] = [stops[0]!, stops.at(-1)!];
  const peak = (terminals.includes(end.stop) && end.planned![0] >= 360 && end.planned![0] < 600) || (terminals.includes(first.stop) && first.planned![1] >= 960 && first.planned![1] < 1200);
  return { id, route: update.route, peak, stops };
}

const sameTrains = (j: Journey) => `${j.terminal}:${j.legs.map((l) => l.train).join()}`;

/**
 * Today's trips worked out again with live times. Scheduled trips that no longer work stay in the
 * list with the reason, so someone who planned on one finds out.
 */
export function liveDay(railroad: Railroad, network: Network, updates: TrainUpdate[], date: string, suspended: Set<string>): DayFile {
  const trains = liveTrains(network, updates, date);
  const byId = new Map(trains.map((t) => [t.id, t]));
  const running = trains.filter((t) => !suspended.has(t.route));
  const solved = solveDay(railroad, running, new Set(network.timed), network.names);
  const merge = (fresh: Journey[], scheduled: Journey[]) => {
    const seen = new Set(fresh.map(sameTrains));
    return [...fresh, ...scheduled.filter((j) => !seen.has(sameTrains(j))).map((j) => checkJourney(j, byId, suspended))]
      .sort((a, b) => a.depart - b.depart || a.arrive - b.arrive);
  };
  return Object.fromEntries(Object.entries(network.day).map(([id, day]) => [id, {
    out: merge(solved[id]!.out, day.out), back: merge(solved[id]!.back, day.back),
  }]));
}

/** Puts live times on one scheduled trip and says what's wrong with it, if anything. */
function checkJourney(journey: Journey, trains: Map<string, Train>, suspended: Set<string>): Journey {
  let problem: Problem | undefined;
  const legs = journey.legs.map((leg, i): Leg => {
    const train = trains.get(leg.train);
    const from = train?.stops.find((s) => s.stop === leg.stops[0]);
    const to = train?.stops.find((s) => s.stop === leg.stops[1]);
    if (!train || !from || !to) return leg;
    if (suspended.has(train.route)) problem ??= { kind: 'suspended', leg: i };
    else if (!from.board || !to.alight) problem ??= { kind: 'canceled', leg: i, ...(from.board ? { partial: true } : {}) };
    return { ...legOf(train, from, to), to: leg.to };
  });
  for (let i = 1; i < legs.length && !problem; i++) {
    const wait = legs[i]!.depart - legs[i - 1]!.arrive;
    const planned = journey.legs[i]!.depart - journey.legs[i - 1]!.arrive;
    if (wait < TIGHT && wait < planned) problem = { kind: 'missed', leg: i };
  }
  return { ...journey, legs, depart: legs[0]!.depart, arrive: legs.at(-1)!.arrive, ...(problem ? { problem } : {}) };
}

