/** Turns a railroad's published schedule file into the trips this site needs. */
import { createHash } from 'node:crypto';
import { unzipSync, strFromU8 } from 'fflate';
import type { Train } from '../router.ts';
import { addDays, newYorkNow, weekday } from '../dates.ts';
import { DAY, NIGHT, solveDay } from '../solve.ts';
import { hasLive } from '../railroads.ts';
import type { DayFile, Network, Railroad } from '../types.ts';

/** NJ Transit's file also has light rail and lines we don't use: keep the Northeast Corridor, Coast Line and Princeton shuttle. */
const NJT_ROUTES = new Set(['10', '11', '12', '15']);

/**
 * NYC Ferry's file repeats the current timetable to the end of next year, but the boats change with the
 * seasons. Past this many days, treat its dates as unpublished, so the site calls them a sample.
 */
const FERRY_DAYS = 60;

/** NJ Transit shouts its station names. */
const stationName = (name: string) => (name === name.toUpperCase()
  ? name.toLowerCase().replace(/(^|[\s/-])[a-z]/g, (c) => c.toUpperCase()).replace(/ Jct\.?$/, ' Junction').replace(/^Secaucus .*/, 'Secaucus')
  : name);

function parse(text: string): Record<string, string>[] {
  const rows = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map((line) => {
    const cells: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i]!;
      if (c === '"') {
        if (quoted && line[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted;
      } else if (c === ',' && !quoted) { cells.push(cell); cell = ''; } else cell += c;
    }
    cells.push(cell);
    return cells;
  });
  const header = rows.shift()!;
  return rows.map((cells) => Object.fromEntries(header.map((name, i) => [name, cells[i] ?? ''])));
}

const minutes = (time: string) => { const [h, m] = time.split(':').map(Number); return h! * 60 + m!; };
const iso = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
const nextDay = (d: string) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6) + 1)).toISOString().slice(0, 10).replaceAll('-', '');
const hash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 10);

interface Trip extends Train {
  trip: string;
}
export interface Timetable {
  /** Travel date to a key in `services`. The same day of service recurs for months. */
  days: Record<string, string>;
  /** Trips for the browser, and every train on railroads with live times, so a day can be redone. */
  services: Record<string, { day: DayFile; network?: Network }>;
}

export function buildTimetable(railroad: Railroad, file: Uint8Array): Timetable {
  const result: Timetable = { days: {}, services: {} };
  const zip = unzipSync(file);
  const table = (name: string) => (zip[`${name}.txt`] || name !== 'transfers' ? parse(strFromU8(zip[`${name}.txt`]!)) : []);
  const names = Object.fromEntries(table('stops').map((s) => [s.stop_id!, railroad === 'njt' ? stationName(s.stop_name!.trim()) : s.stop_name!.trim()]));

  const services = new Map<string, Set<string>>();
  const servicesOn = (date: string) => { if (!services.has(date)) services.set(date, new Set()); return services.get(date)!; };
  // Railroads list every date a train runs. NYC Ferry has a weekly calendar, and lists only the exceptions.
  const calendar = railroad === 'ferry' ? table('calendar') : [];
  if (calendar.length) {
    const WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const yesterday = addDays(newYorkNow().date, -1);
    // One more than we keep, for the last day's late boats.
    for (let i = 0; i <= FERRY_DAYS + 1; i++) {
      const date = addDays(yesterday, i);
      const day = date.replaceAll('-', '');
      for (const c of calendar) if (c[WEEK[weekday(date)]!] === '1' && c.start_date! <= day && c.end_date! >= day) servicesOn(day).add(c.service_id!);
    }
  }
  for (const r of table('calendar_dates')) {
    if (calendar.length && !services.has(r.date!)) continue;
    if (r.exception_type === '1') servicesOn(r.date!).add(r.service_id!);
    else if (calendar.length) servicesOn(r.date!).delete(r.service_id!);
  }
  const stops = new Map<string, Record<string, string>[]>();
  for (const r of table('stop_times')) {
    if (!stops.has(r.trip_id!)) stops.set(r.trip_id!, []);
    stops.get(r.trip_id!)!.push(r);
  }
  const byService = new Map<string, Trip[]>();
  for (const t of table('trips')) {
    if (railroad === 'njt' && !NJT_ROUTES.has(t.route_id!)) continue;
    const rows = stops.get(t.trip_id!);
    if (!rows || rows.length < 2) continue;
    const trip: Trip = {
      id: (railroad === 'njt' ? t.block_id : t.trip_short_name)!, trip: t.trip_id!, route: t.route_id!, peak: t.peak_offpeak === '1',
      stops: rows.sort((a, b) => +a.stop_sequence! - +b.stop_sequence!).map((r) => ({
        stop: r.stop_id!, arrive: minutes(r.arrival_time!), depart: minutes(r.departure_time!),
        board: r.pickup_type !== '1', alight: r.drop_off_type !== '1', ...(r.note_id === 'H' ? { early: true } : {}),
      })),
    };
    if (!byService.has(t.service_id!)) byService.set(t.service_id!, []);
    byService.get(t.service_id!)!.push(trip);
  }
  const connections = new Map<string, string[]>();
  for (const t of table('transfers')) {
    if (!t.from_trip_id || !t.to_trip_id) continue;
    if (!connections.has(t.from_trip_id)) connections.set(t.from_trip_id, []);
    connections.get(t.from_trip_id)!.push(t.to_trip_id);
  }

  const tripsOn = (date: string) => [...(services.get(date) ?? [])].flatMap((s) => byService.get(s) ?? []);
  for (const date of [...services.keys()].sort()) {
    const today = tripsOn(date);
    // The last date in a feed has no "next morning", so its late trains home would be missing.
    const tomorrow = tripsOn(nextDay(date));
    if (!today.length || !tomorrow.length) continue;
    const trips: Trip[] = [
      ...today,
      ...tomorrow.filter((t) => t.stops[0]!.depart < NIGHT).map((t) => ({
        ...t, id: `${t.id}+`, stops: t.stops.map((s) => ({ ...s, arrive: s.arrive + DAY, depart: s.depart + DAY })),
      })),
    ].sort((a, b) => (a.id < b.id ? -1 : 1));
    if (new Set(trips.map((t) => t.id)).size !== trips.length) throw new Error(`${railroad} repeats a train number on ${date}, so live updates could hit the wrong train`);

    const numbers = new Map(trips.map((t) => [t.trip, t.id]));
    const timed = trips.flatMap((t) => (connections.get(t.trip) ?? []).flatMap((to) => (numbers.has(to) ? [`${t.id}|${numbers.get(to)}`] : []))).sort();
    const trains = trips.map(({ trip: _, ...train }) => train);
    const slim: Network['trains'] = trains.map((t) => ({
      id: t.id, route: t.route, peak: t.peak,
      stops: t.stops.map((s) => [s.stop, s.arrive, s.depart, (s.board ? 0 : 1) + (s.alight ? 0 : 2) + (s.early ? 4 : 0)]),
    }));
    // The same day of service recurs for months, so work each distinct one out once.
    const key = hash(JSON.stringify([slim, timed]));
    if (!result.services[key]) {
      const day = solveDay(railroad, trains, new Set(timed), names);
      result.services[key] = { day, ...(hasLive(railroad) ? { network: { names, timed, trains: slim, day } } : {}) };
    }
    result.days[iso(date)] = key;
  }
  if (!Object.keys(result.days).length) throw new Error(`No usable dates for ${railroad}`);
  return result;
}
