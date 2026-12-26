import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fareFor } from '../fares.ts';
import { PLACES } from '../places.ts';
import { bestTrip, everyMinutes } from '../trips.ts';
import { cells, readLines } from './lines.ts';
import { buildSubway } from './subway.ts';

const place = (id: string) => PLACES.find((p) => p.id === id)!;
const time = (m: number, s = 0) => [Math.floor(m / 60), m % 60, s].map((n) => String(n).padStart(2, '0')).join(':');

/** A small subway: a train each way for every place, every 10 minutes, on weekends only. */
function feed({ closed = '' } = {}) {
  const used = new Map(PLACES.flatMap((p) => (p.subway ? [...p.subway.from, p.subway.to, ...(p.subway.change ? [p.subway.change] : [])] : [])).map((s) => [s, `Station ${s}`]));
  const trips: string[] = [];
  const times: string[] = [];
  const run = (id: string, route: string, service: string, stops: [string, number, number?][]) => {
    trips.push(`${route},${id},${service}`);
    stops.forEach(([stop, at, seconds], i) => times.push(`${id},${stop}N,${time(at, seconds)},${time(at, seconds)},${i + 1}`));
  };
  for (let m = 480; m < 1320; m += 10) {
    run(`a${m}`, 'A', 'WK', [['A28', m], ['H04', m + 50, 30]]);
    run(`h${m}`, 'H', 'WK', [['H04', m + 54], ['H13', m + 60]]);
    run(`hb${m}`, 'H', 'WK', [['H13', m], ['H04', m + 6]]);
    run(`ab${m}`, 'A', 'WK', [['H04', m + 9], ['A28', m + 60]]);
    run(`f${m}`, '7X', 'WK', [['723', m], ['701', m + 30]]);
    run(`fb${m}`, '7', 'WK', [['701', m], ['723', m + 30]]);
    run(`c${m}`, 'Q', 'WK', [['R17', m], ['D43', m + 50]]);
    run(`d${m}`, 'D', 'WK', [['D17', m + 5], ['D43', m + 50]]);
    run(`cb${m}`, 'Q', 'WK', [['D43', m], ['R17', m + 50]]);
    for (const [p, a, b] of [['m', '128', '238'], ['x', 'A28', 'A05']] as const) { run(`${p}${m}`, '2', 'WK', [[a, m], [b, m + 25]]); run(`${p}b${m}`, '2', 'WK', [[b, m], [a, m + 25]]); }
  }
  run('night', '7', 'WK', [['701', 30], ['723', 60]]);
  return zipSync({
    'stops.txt': strToU8(['stop_id,stop_name', ...[...used].map(([id, name]) => `${id},"${name}"`)].join('\r\n')),
    'trips.txt': strToU8(['route_id,trip_id,service_id', ...trips].join('\n')),
    'stop_times.txt': strToU8(['trip_id,stop_id,arrival_time,departure_time,stop_sequence', ...times].join('\n')),
    'calendar.txt': strToU8('service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\nWK,0,0,0,0,0,1,1,20261101,20270131\n'),
    'calendar_dates.txt': strToU8(`service_id,date,exception_type\n${closed && `WK,${closed},2\n`}`),
  });
}

beforeEach(() => { vi.useFakeTimers({ now: new Date('2027-01-08T15:00:00Z') }); });
afterEach(() => { vi.useRealTimers(); });

describe('the subway', () => {
  const on = (date: string, options?: Parameters<typeof feed>[0]) => { const t = buildSubway(feed(options)); return t.services[t.days[date]!]!.day; };
  it('joins the two halves of Herald Square and drops the slower train', () => {
    const out = on('2027-01-09')['coney-island']!.out;
    expect(out[0]).toMatchObject({ depart: 485, arrive: 530, terminal: 'herald' });
    expect(out.every((j) => j.legs[0]!.route === 'D')).toBe(true);
  });
  it('makes the shuttle change to Rockaway, and rounds arrivals up', () => {
    const [first] = on('2027-01-09')['rockaway-beach']!.out;
    expect(first!.legs.map((l) => [l.route, l.depart, l.arrive])).toEqual([['A', 480, 531], ['H', 534, 540]]);
  });
  it('calls an express by its line, and includes trains home after midnight', () => {
    const day = on('2027-01-09').flushing!;
    expect(day.out[0]!.legs[0]).toMatchObject({ route: '7', to: 'Station 701' });
    expect(day.back.at(-1)).toMatchObject({ depart: 1470, arrive: 1500 });
    expect(on('2027-01-10').flushing!.back.at(-1)!.depart).toBeLessThan(1440); // Monday has no trains here
  });
  it('follows the calendar, including days with changed service', () => {
    expect(on('2027-01-11').flushing!.out).toEqual([]);
    expect(on('2027-01-16', { closed: '20270116' }).flushing!.out).toEqual([]);
    expect(on('2027-01-16').flushing!.out.length).toBeGreaterThan(50);
  });
  it('costs $6 there and back, and says how often trains come', () => {
    const day = on('2027-01-09').flushing!;
    const trip = bestTrip(place('flushing'), day, 480, 1260)!;
    expect(fareFor(place('flushing'), '2027-01-09', trip.out, trip.back)).toMatchObject({ total: 6, dayPass: false });
    expect(everyMinutes(day.out, 600)).toBe(10);
    expect(everyMinutes(day.out.slice(0, 2), 480)).toBeUndefined();
  });
  it('refuses a file with a missing table or station', () => {
    expect(() => buildSubway(zipSync({ 'stops.txt': strToU8('stop_id,stop_name\n') }))).toThrow('missing');
  });
});

it('reads lines across chunks, with quotes, blank ends and Windows line endings', () => {
  const rows = Array.from({ length: 40_000 }, (_, i) => `${i},"Name, ${i}",é`);
  const seen: string[][] = [];
  readLines(zipSync({ 'a.txt': strToU8(`\uFEFFid,name,x\r\n${rows.join('\r\n')}`) }), { 'a.txt': (header) => { expect(header).toEqual(['id', 'name', 'x']); return (l) => seen.push(cells(l)); } });
  expect(seen).toHaveLength(40_000);
  expect(seen[31_234]).toEqual(['31234', 'Name, 31234', 'é']);
});
