import { createHash } from 'node:crypto';
import { addDays, weekday } from '../dates.ts';
import { PLACES } from '../places.ts';
import { findRoutes, type Train, type TrainStop } from '../router.ts';
import { DAY, NIGHT } from '../solve.ts';
import type { DayFile, Journey } from '../types.ts';
import type { Timetable } from './build.ts';
import { cells, readLines } from './lines.ts';

const compact = (iso: string) => iso.replaceAll('-', '');
const iso = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
/** Platforms are the station's id plus N or S. */
const station = (platform: string) => platform.slice(0, 3);
/** Round so nobody is told a train arrives sooner, or leaves later, than it will. */
const early = (time: string) => { const [h, m] = time.split(':'); return +h! * 60 + +m!; };
const late = (time: string) => early(time) + (time.endsWith(':00') ? 0 : 1);
/** The express versions of the 6, 7 and F. */
const line = (route: string) => route.replace(/^([67F])X$/, '$1');

/** Minutes the MTA allows for a change where our trips make one. The shuttle waits for the A train. */
const CHANGE = 3;

interface Trip extends Train { service: string }

/**
 * The subway's version of buildTimetable. Its file is far bigger, so this keeps only the stations our
 * places use. It includes planned track work for about the next week, and the regular timetable after that.
 */
export function buildSubway(file: Uint8Array): Timetable {
  const places = PLACES.flatMap((p) => (p.subway ? [{ id: p.id, ...p.subway }] : []));
  const used = new Set(places.flatMap((p) => [...p.from, p.to, ...(p.change ? [p.change] : [])]));

  const names = new Map<string, string>();
  const routes = new Map<string, { route: string; service: string }>();
  const stops = new Map<string, (TrainStop & { order: number })[]>();
  const calendar: Record<string, string>[] = [];
  const exceptions: Record<string, string>[] = [];
  const table = (into: Record<string, string>[]) => (header: string[]) => (text: string) => {
    const row = cells(text);
    into.push(Object.fromEntries(header.map((name, i) => [name, row[i] ?? ''])));
  };
  /** Where each column is, so millions of rows can be read without making an object for each. */
  const columns = (header: string[], ...wanted: string[]) => wanted.map((name) => {
    const at = header.indexOf(name);
    if (at < 0) throw new Error(`The subway file has no ${name}`);
    return at;
  });
  readLines(file, {
    'calendar.txt': table(calendar),
    'calendar_dates.txt': table(exceptions),
    'stops.txt': (header) => {
      const [id, name] = columns(header, 'stop_id', 'stop_name');
      return (text) => { const row = cells(text); if (used.has(row[id!]!)) names.set(row[id!]!, row[name!]!); };
    },
    'trips.txt': (header) => {
      const [id, route, service] = columns(header, 'trip_id', 'route_id', 'service_id');
      return (text) => { const row = cells(text); routes.set(row[id!]!, { route: line(row[route!]!), service: row[service!]! }); };
    },
    'stop_times.txt': (header) => {
      const [id, stop, arrive, depart, order] = columns(header, 'trip_id', 'stop_id', 'arrival_time', 'departure_time', 'stop_sequence');
      return (text) => {
        const row = text.split(',');
        const at = station(row[stop!]!);
        if (!used.has(at)) return;
        const entry = { stop: at, arrive: late(row[arrive!]!), depart: early(row[depart!]!), board: true, alight: true, order: +row[order!]! };
        const list = stops.get(row[id!]!);
        if (list) list.push(entry);
        else stops.set(row[id!]!, [entry]);
      };
    },
  });
  for (const stop of used) if (!names.has(stop)) throw new Error(`The subway file has no station ${stop}`);

  const byService = new Map<string, Trip[]>();
  for (const [id, list] of stops) {
    const trip = routes.get(id);
    if (!trip || list.length < 2) continue;
    list.sort((a, b) => a.order - b.order);
    // Subway trains have no numbers riders know, so name them by when and what they are.
    const train: Trip = { id: `${list[0]!.depart}${trip.route}`, route: trip.route, peak: false, service: trip.service, stops: list.map(({ order: _, ...s }) => s) };
    if (!byService.has(trip.service)) byService.set(trip.service, []);
    byService.get(trip.service)!.push(train);
  }

  const changed = new Map<string, Record<string, string>[]>();
  for (const e of exceptions) changed.set(e.date!, [...(changed.get(e.date!) ?? []), e]);
  const WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const servicesOn = (date: string) => {
    const day = compact(date);
    const on = new Set(calendar.filter((c) => c[WEEK[weekday(date)]!] === '1' && c.start_date! <= day && c.end_date! >= day).map((c) => c.service_id!));
    for (const e of changed.get(day) ?? []) if (e.exception_type === '1') on.add(e.service_id!); else on.delete(e.service_id!);
    return [...on].sort();
  };

  const result: Timetable = { days: {}, services: {} };
  const first = iso(calendar.map((c) => c.start_date!).sort()[0]!);
  const end = iso(calendar.map((c) => c.end_date!).sort().at(-1)!);
  // The file goes back months. Yesterday is enough, for trips that run past midnight.
  const yesterday = addDays(new Date().toISOString().slice(0, 10), -1);
  for (let date = first > yesterday ? first : yesterday; date < end; date = addDays(date, 1)) {
    const [today, tomorrow] = [servicesOn(date), servicesOn(addDays(date, 1))];
    const key = createHash('sha256').update(JSON.stringify([today, tomorrow])).digest('hex').slice(0, 10);
    if (!result.services[key]) {
      const trains = today.flatMap((s) => byService.get(s) ?? []);
      const overnight = tomorrow.flatMap((s) => byService.get(s) ?? []).filter((t) => t.stops[0]!.depart < NIGHT)
        .map((t) => ({ ...t, id: `${t.id}+`, stops: t.stops.map((s) => ({ ...s, arrive: s.arrive + DAY, depart: s.depart + DAY })) }));
      result.services[key] = { day: solve(places, [...trains, ...overnight], names) };
    }
    result.days[date] = key;
  }
  if (!Object.values(result.services).some((s) => Object.values(s.day).every((d) => d.out.length && d.back.length))) throw new Error('No usable dates for the subway');
  return result;
}

function solve(places: ({ id: string } & NonNullable<(typeof PLACES)[number]['subway']>)[], trains: Train[], names: Map<string, string>): DayFile {
  return Object.fromEntries(places.map((place) => {
    const start = place.from[0]!;
    const wanted = new Set([start, place.to, ...(place.change ? [place.change] : [])]);
    // Some stations are two in the data, one for each set of platforms.
    const local = trains.map((t) => ({ ...t, stops: t.stops.map((s) => (place.from.includes(s.stop) ? { ...s, stop: start } : s)).filter((s) => wanted.has(s.stop)) }))
      .filter((t) => t.stops.length > 1);
    const journeys = (from: string, to: string, window: [number, number]) => findRoutes(local, from, to, new Set(), window, [], CHANGE).map((r): Journey => ({
      depart: r.depart, arrive: r.arrive, terminal: place.terminal, peak: false,
      legs: r.legs.map((l) => ({ ...l, to: names.get(l.stops[1])! })),
    }));
    return [place.id, { out: journeys(start, place.to, [NIGHT, 20 * 60]), back: journeys(place.to, start, [6 * 60, DAY + NIGHT]) }];
  }));
}
