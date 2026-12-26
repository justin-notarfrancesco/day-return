import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIRE_ISLAND, boatsOn, withBoat } from './boats.ts';
import { fareFor } from './fares.ts';
import { PLACES } from './places.ts';
import { buildTimetable } from './schedule/build.ts';
import { bestTrip, explain } from './trips.ts';
import type { Journey } from './types.ts';

const place = (id: string) => PLACES.find((p) => p.id === id)!;
const at = (time: string) => { const [h, m] = time.split(':').map(Number); return h! * 60 + m!; };

describe('NYC Ferry', () => {
  beforeEach(() => { vi.useFakeTimers({ now: new Date('2027-01-08T15:00:00Z') }); });
  afterEach(() => { vi.useRealTimers(); });
  const csv = (...rows: string[]) => strToU8(rows.join('\r\n'));
  const file = zipSync({
    'stops.txt': csv('stop_id,stop_code,stop_name', '87,"1","Wall St/Pier 11"', '88,"2","Rockaway"'),
    'calendar.txt': csv('service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date', 'WD,1,1,1,1,1,0,0,20270102,20271231', 'WE,0,0,0,0,0,1,1,20270102,20271231'),
    'calendar_dates.txt': csv('service_id,date,exception_type', 'WE,20270118,1', 'WD,20270118,2', 'WE,20270705,1'),
    'trips.txt': csv('route_id,service_id,trip_id,trip_short_name', 'RS,WD,1,2101', 'RS,WD,2,2102', 'RS,WE,3,2101', 'RS,WE,4,2102'),
    'stop_times.txt': csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type',
      '1,08:00:00,08:00:00,87,1,0,0', '1,08:57:00,08:57:00,88,2,0,0', '2,17:00:00,17:00:00,88,1,0,0', '2,18:03:00,18:03:00,87,2,0,0',
      '3,10:02:00,10:02:00,87,1,0,0', '3,10:59:00,10:59:00,88,2,0,0', '4,16:40:00,16:40:00,88,1,0,0', '4,17:43:00,17:43:00,87,2,0,0'),
  });
  it('follows the weekly calendar and its holiday changes', () => {
    const { days, services } = buildTimetable('ferry', file);
    const out = (date: string) => services[days[date]!]!.day['rockaway-ferry']!.out.map((j) => [j.terminal, j.depart, j.arrive]);
    expect(out('2027-01-11')).toEqual([['pier11', at('8:00'), at('8:57')]]);
    expect(out('2027-01-16')).toEqual([['pier11', at('10:02'), at('10:59')]]);
    expect(out('2027-01-18')).toEqual(out('2027-01-16')); // Martin Luther King Jr. Day
  });
  it("doesn't pass off this season's times as next summer's", () => {
    const dates = Object.keys(buildTimetable('ferry', file).days).sort();
    expect(dates[0]).toBe('2027-01-07');
    expect(dates.at(-1)).toBe('2027-03-08');
  });
  it('costs $10 there and back', () => {
    const { days, services } = buildTimetable('ferry', file);
    const trip = bestTrip(place('rockaway-ferry'), services[days['2027-01-16']!]!.day['rockaway-ferry']!, 480, 1260)!;
    expect(fareFor(trip.place, '2027-01-16', trip.out, trip.back).total).toBe(10);
  });
});

describe('Fire Island boats', () => {
  it('has boats for every day of the week, in order', () => {
    for (const p of FIRE_ISLAND.periods) {
      expect(p.from < p.to).toBe(true);
      expect(p.runs.flatMap((r) => r.days).sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
      for (const r of p.runs) for (const list of [r.out, r.back]) {
        const times = list.split(' ').map(at);
        expect(times, list).toEqual([...new Set(times)].sort((a, b) => a - b));
        expect(times.every((t) => t >= 360 && t < 1440)).toBe(true);
      }
    }
  });
  it('uses the current timetable, or marks the last one a sample', () => {
    expect(boatsOn(FIRE_ISLAND, '2026-12-27')).toEqual({ out: [at('9:30'), at('14:50')], back: [at('12:00'), at('15:35')], sample: false });
    expect(boatsOn(FIRE_ISLAND, '2027-07-17')).toMatchObject({ sample: true });
    expect(boatsOn(FIRE_ISLAND, '2027-09-06')).toEqual(boatsOn(FIRE_ISLAND, '2027-08-29')); // Labor Day runs as a Sunday
    expect(boatsOn(FIRE_ISLAND, '2027-10-02')).toBeUndefined();
    expect(boatsOn(FIRE_ISLAND, '2026-12-25')!.out).toEqual([]);
  });

  const SATURDAY = '2027-07-17';
  const j = (depart: string, arrive: string, extra: Partial<Journey> = {}, planned?: [number, number]): Journey => ({
    depart: at(depart), arrive: at(arrive), terminal: 'penn', peak: false,
    legs: [{ train: depart, route: '5', stops: ['237', '26'], to: 'Bay Shore', depart: at(depart), arrive: at(arrive), ...(planned ? { planned } : {}) }], ...extra,
  });
  const join = (out: Journey[], back: Journey[] = []) => withBoat({ out, back }, FIRE_ISLAND, 'Ocean Beach', SATURDAY);

  it('takes the latest train that makes each boat, with time to walk', () => {
    const { out } = join([j('7:00', '8:10'), j('7:40', '8:55'), j('8:20', '9:36')]);
    // 8:55 leaves exactly 25 minutes for the 9:20. The 8:10 only makes that one too, so it drops out.
    expect(out.map((o) => [o.depart, o.legs.at(-1)!.depart, o.arrive])).toEqual([[at('7:40'), at('9:20'), at('9:50')], [at('8:20'), at('10:50'), at('11:20')]]);
    expect(out[0]!.legs.map((l) => l.to)).toEqual(['Bay Shore', 'Ocean Beach']);
  });
  it('takes the latest boat that makes each train home', () => {
    const { back } = join([], [j('17:45', '19:00'), j('19:20', '20:35')]);
    // Boats at 4:45 and 6:00 are ready for trains at 5:40 and 6:55.
    expect(back.map((b) => [b.depart, b.legs[0]!.to, b.arrive])).toEqual([[at('16:45'), 'Bay Shore', at('19:00')], [at('18:00'), 'Bay Shore', at('20:35')]]);
  });
  it('says when a late train misses the boat, and offers the next one', () => {
    const { out } = join([j('7:40', '9:30', {}, [at('7:40'), at('8:55')])]);
    const missed = out.find((o) => o.problem)!;
    expect(missed.problem).toEqual({ kind: 'missed', leg: 1 });
    expect(explain(missed)).toBe("The 7:40 AM is running late, so you'd probably miss the 9:20 AM from Bay Shore.");
    expect(out.find((o) => !o.problem)!.legs.at(-1)!.depart).toBe(at('10:00'));
  });
  it('keeps a canceled train home in the list, on the right leg', () => {
    const { back } = join([], [j('17:45', '19:00', { problem: { kind: 'canceled', leg: 0 } }), j('18:15', '19:30')]);
    expect(back.find((b) => b.problem)!.problem).toEqual({ kind: 'canceled', leg: 1 });
    expect(back.find((b) => !b.problem)!.arrive).toBe(at('19:30'));
  });
  it('adds the boat to the train fare, or to a Day Pass', () => {
    const beach = place('ocean-beach');
    expect(fareFor(beach, SATURDAY, j('8:00', '9:00'), j('17:00', '18:00'))).toMatchObject({ total: 57, boat: 25, dayPass: false });
    expect(fareFor(beach, '2027-07-14', j('8:00', '9:00', { peak: true }), j('17:00', '18:00', { peak: true }))).toMatchObject({ total: 63.75, dayPass: true });
  });
});
