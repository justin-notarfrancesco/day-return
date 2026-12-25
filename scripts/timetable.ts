/**
 * Downloads the railroads' published schedules and works out the trips this site needs.
 *
 * public/timetable   what the browser reads: trips for each day
 * src/data/network   what the server reads: every train, so it can redo a day with live times
 *
 * The MTA and NJ Transit both ask apps to serve data from their own server, so the browser never contacts them.
 * With --keep, a railroad whose download fails keeps its last good schedules instead of stopping a build.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { unzipSync, strFromU8 } from 'fflate';
import type { Train } from '../src/lib/router.ts';
import { DAY, NIGHT, solveDay } from '../src/lib/solve.ts';
import { ALL_RAILROADS, hasLive } from '../src/lib/railroads.ts';
import type { Network, Railroad, TimetableIndex } from '../src/lib/types.ts';

const OUT = new URL('../public/timetable/', import.meta.url);
const NETWORK = new URL('../src/data/network/', import.meta.url);
const FEEDS: Record<Railroad, string> = {
  mnr: 'https://rrgtfsfeeds.s3.amazonaws.com/gtfsmnr.zip',
  lirr: 'https://rrgtfsfeeds.s3.amazonaws.com/gtfslirr.zip',
  njt: 'https://www.njtransit.com/rail_data.zip',
};
/** NJ Transit's file also has light rail and lines we don't use: keep the Northeast Corridor, Coast Line and Princeton shuttle. */
const NJT_ROUTES = new Set(['10', '11', '12', '15']);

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
interface Built {
  /** File name to contents, for the browser and the server. */
  files: Map<string, { day: string; network: string }>;
  days: Record<string, string>;
}

/** NJ Transit's server can take minutes or stall, so be patient and try twice. */
async function download(url: string, tries = 2): Promise<Uint8Array> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(150_000) });
    if (!response.ok) throw new Error(`${url} returned ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    if (tries > 1) return download(url, tries - 1);
    throw error;
  }
}

async function build(railroad: Railroad): Promise<Built> {
  const files: Built['files'] = new Map();
  const days: Built['days'] = {};
  const zip = unzipSync(await download(FEEDS[railroad]));
  const table = (name: string) => (zip[`${name}.txt`] || name !== 'transfers' ? parse(strFromU8(zip[`${name}.txt`]!)) : []);
  const names = Object.fromEntries(table('stops').map((s) => [s.stop_id!, railroad === 'njt' ? stationName(s.stop_name!.trim()) : s.stop_name!.trim()]));

  const services = new Map<string, Set<string>>();
  for (const r of table('calendar_dates')) {
    if (r.exception_type !== '1') continue;
    if (!services.has(r.date!)) services.set(r.date!, new Set());
    services.get(r.date!)!.add(r.service_id!);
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
  const solved = new Map<string, string>();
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
    let name = solved.get(key);
    if (!name) {
      const day = solveDay(railroad, trains, new Set(timed), names);
      name = `${railroad}-${key}`;
      const network: Network = { names, timed, trains: slim, day };
      files.set(name, { day: JSON.stringify(day), network: JSON.stringify(network) });
      solved.set(key, name);
    }
    days[iso(date)] = name;
  }
  return { files, days };
}

async function main() {
  const keep = process.argv.includes('--keep');
  const previous: TimetableIndex | undefined = await readFile(new URL('index.json', OUT), 'utf8').then(JSON.parse, () => undefined);
  // Every railroad is worked out before anything is written, so a failed download changes nothing.
  const run = (railroad: Railroad) => new Promise<Built>((resolve, reject) => {
    new Worker(new URL(import.meta.url), { workerData: railroad }).once('message', resolve).once('error', reject);
  });
  const results = await Promise.allSettled(ALL_RAILROADS.map(run));
  const files: Built['files'] = new Map();
  const index: TimetableIndex = { fetched: new Date().toISOString(), days: {} as TimetableIndex['days'] };
  results.forEach((result, i) => {
    const railroad = ALL_RAILROADS[i]!;
    const old = previous?.days[railroad];
    if (result.status === 'fulfilled' && Object.keys(result.value.days).length) {
      index.days[railroad] = result.value.days;
      for (const [name, file] of result.value.files) files.set(name, file);
    } else {
      const reason = result.status === 'rejected' ? result.reason : `No usable dates for ${railroad}`;
      if (!keep || !old) throw reason;
      console.warn(`Couldn't update ${railroad}, so its last good schedules stay. ${reason}`);
      index.days[railroad] = old;
      // The page warns when schedules are old, so go by the oldest.
      index.fetched = previous!.fetched;
    }
    const dates = Object.keys(index.days[railroad]);
    console.log(`${railroad}: ${dates.length} days, ${dates[0]} to ${dates.at(-1)}`);
  });

  const used = new Set(Object.values(index.days).flatMap((days) => Object.values(days)));
  for (const folder of [OUT, NETWORK]) {
    await mkdir(folder, { recursive: true });
    for (const file of await readdir(folder)) if (/^[a-z]+-[0-9a-f]{10}\.json$/.test(file) && !used.has(file.slice(0, -5))) await rm(new URL(file, folder));
  }
  for (const [name, { day, network }] of files) {
    await writeFile(new URL(`${name}.json`, OUT), day);
    // Only railroads with live times need every train on the server.
    if (hasLive(name.split('-')[0] as Railroad)) await writeFile(new URL(`${name}.json`, NETWORK), network);
  }
  await writeFile(new URL('index.json', OUT), JSON.stringify(index));
  await writeFile(new URL('index.json', NETWORK), JSON.stringify(index));
  console.log(`${files.size} files, ${Math.round([...files.values()].reduce((n, f) => n + f.day.length, 0) / 1024)} KB for browsers`);
}

if (!isMainThread) parentPort!.postMessage(await build(workerData as Railroad));
else await main();
