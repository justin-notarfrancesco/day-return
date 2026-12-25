import { describe, expect, it } from 'vitest';
import { holiday, monthsFrom, newYorkNow, seasonOf, serviceDate, startOfDay, suggestDay } from './dates.ts';
import { FARES, fareFor, isPeak } from './fares.ts';
import { PLACES } from './places.ts';
import { findRoutes, type Train } from './router.ts';
import { bestTrip, clock, duration, lastBack } from './trips.ts';
import type { Journey } from './types.ts';

const train = (id: string, ...stops: [string, number][]): Train => ({
  id, route: 'r', peak: false,
  stops: stops.map(([stop, at]) => ({ stop, arrive: at, depart: at, board: true, alight: true })),
});
const j = (depart: number, arrive: number, peak = false): Journey => ({ depart, arrive, terminal: 'gct', peak, legs: [{ train: `${depart}`, route: 'r', stops: ['A', 'B'], to: 'B', depart, arrive }] });
const place = (id: string) => PLACES.find((p) => p.id === id)!;
const DAY: [number, number] = [0, 2000];

describe('finding trains', () => {
  it('finds direct trains and drops slower ones', () => {
    const routes = findRoutes([train('slow', ['A', 100], ['B', 200]), train('fast', ['A', 110], ['B', 160])], 'A', 'B', new Set(), DAY);
    expect(routes.map((r) => r.depart)).toEqual([110]);
  });
  it('connects trains, allowing enough time to change', () => {
    const first = train('1', ['A', 100], ['X', 130]);
    expect(findRoutes([first, train('2', ['X', 135], ['B', 160])], 'A', 'B', new Set(), DAY)[0]?.legs.map((l) => [l.stops[1], l.depart, l.arrive])).toEqual([['X', 100, 130], ['B', 135, 160]]);
    expect(findRoutes([first, train('2', ['X', 134], ['B', 160])], 'A', 'B', new Set(), DAY)).toEqual([]);
  });
  it('allows tighter changes the railroad has timed, and no very long ones', () => {
    const first = train('1', ['A', 100], ['X', 130]);
    expect(findRoutes([first, train('2', ['X', 132], ['B', 160])], 'A', 'B', new Set(['1|2']), DAY)).toHaveLength(1);
    expect(findRoutes([first, train('2', ['X', 176], ['B', 200])], 'A', 'B', new Set(), DAY)).toEqual([]);
  });
  it('does not double back through Manhattan', () => {
    const trains = [train('1', ['A', 100], ['X', 130]), train('2', ['X', 140], ['Penn', 160]), train('3', ['Penn', 170], ['B', 260])];
    expect(findRoutes(trains, 'A', 'B', new Set(), DAY)).toHaveLength(1);
    expect(findRoutes(trains, 'A', 'B', new Set(), DAY, ['A', 'Penn'])).toEqual([]);
  });
  it('never boards where boarding is not allowed', () => {
    const t = train('1', ['A', 100], ['B', 160]);
    t.stops[0]!.board = false;
    expect(findRoutes([t], 'A', 'B', new Set(), DAY)).toEqual([]);
  });
});

describe('choosing a round trip', () => {
  it('gives the most time there and gets home in time', () => {
    const trip = bestTrip(place('beacon'), { out: [j(400, 480), j(500, 590), j(560, 650)], back: [j(900, 990), j(1100, 1190), j(1200, 1290)] }, 480, 1200)!;
    expect([trip.out.depart, trip.back.depart, trip.stay]).toEqual([500, 1100, 510]);
  });
  it('returns nothing when there is under two hours there', () => {
    expect(bestTrip(place('beacon'), { out: [j(500, 600)], back: [j(700, 800)] }, 480, 1200)).toBeUndefined();
    expect(lastBack([j(700, 800)], 0, 799)).toBeUndefined();
  });
});

describe('fares', () => {
  it('has a fare for every place', () => {
    for (const p of PLACES) expect(FARES[p.railroad][p.zone], p.id).toBeDefined();
  });
  it('charges peak only on ordinary weekdays', () => {
    expect(isPeak(j(0, 1, true), '2026-12-30')).toBe(true);
    expect(isPeak(j(0, 1, true), '2026-12-26')).toBe(false);
    expect(isPeak(j(0, 1, true), '2027-01-18')).toBe(false);
  });
  it('uses a Day Pass only when it is cheaper', () => {
    expect(fareFor(place('beacon'), '2026-12-30', j(0, 1, true), j(2, 3, true))).toMatchObject({ total: 45, dayPass: true });
    expect(fareFor(place('beacon'), '2026-12-30', j(0, 1), j(2, 3, true))).toMatchObject({ total: 43.5, dayPass: false });
    expect(fareFor(place('beacon'), '2026-12-26', j(0, 1), j(2, 3))).toMatchObject({ total: 37, dayPass: false });
  });
});

describe('dates', () => {
  it('uses New York time', () => {
    expect(newYorkNow(new Date('2027-01-01T04:30:00Z'))).toEqual({ date: '2026-12-31', minutes: 1410 });
  });
  it('counts the hours after midnight as the same night out', () => {
    expect(newYorkNow(new Date('2027-01-01T06:10:00Z'))).toEqual({ date: '2026-12-31', minutes: 1510 });
    expect(newYorkNow(new Date('2027-01-01T08:00:00Z'))).toEqual({ date: '2027-01-01', minutes: 180 });
  });
  it('finds the start of the timetable day, including when clocks change', () => {
    const at = (iso: string, minutes: number) => new Date((startOfDay(iso) + minutes * 60) * 1000).toISOString();
    expect(at('2026-12-24', 960)).toBe('2026-12-24T21:00:00.000Z');
    expect(at('2027-07-10', 960)).toBe('2027-07-10T20:00:00.000Z');
    expect(at('2027-03-14', 960)).toBe('2027-03-14T20:00:00.000Z');
    expect(at('2027-11-07', 960)).toBe('2027-11-07T21:00:00.000Z');
  });
  it('starts with the current month and covers a year', () => {
    const months = monthsFrom('2026-12-24');
    expect(months[0]).toEqual({ year: 2026, month: 12 });
    expect(months.at(-1)).toEqual({ year: 2027, month: 11 });
  });
  it('suggests a day in the chosen month that has not passed', () => {
    expect(suggestDay(2026, 12, { date: '2026-12-24', minutes: 780 })).toBe('2026-12-26');
    expect(suggestDay(2026, 12, { date: '2026-12-28', minutes: 780 })).toBe('2026-12-29');
    expect(suggestDay(2026, 12, { date: '2026-12-31', minutes: 1000 })).toBe('2026-12-31');
    expect(suggestDay(2027, 7, { date: '2026-12-24', minutes: 0 })).toBe('2027-07-03');
  });
  it('knows the holidays', () => {
    expect(['2027-01-18', '2027-02-15', '2027-05-31', '2027-09-06', '2027-11-25', '2027-11-26', '2028-05-29'].map((d) => !!holiday(d))).toEqual(Array(7).fill(true));
    expect(holiday('2027-05-24')).toBeUndefined();
  });
  it('labels a stand-in day as a sample and avoids holidays', () => {
    const days = ['2027-02-08', '2027-02-13', '2027-02-15', '2027-02-20'];
    expect(serviceDate('2027-02-20', days)).toEqual({ date: '2027-02-20', sample: false });
    expect(serviceDate('2027-07-03', days)).toEqual({ date: '2027-02-20', sample: true });
    expect(serviceDate('2027-07-05', days)).toEqual({ date: '2027-02-08', sample: true });
    expect(serviceDate('2027-07-06', days)).toBeUndefined();
  });
  it('keeps beaches out of December', () => {
    expect(seasonOf(12)).toBe('winter');
    expect(place('long-beach').months).not.toContain(12);
    for (let m = 1; m <= 12; m++) expect(PLACES.filter((p) => p.months.includes(m)).length, `month ${m}`).toBeGreaterThanOrEqual(5);
  });
});

it('formats times', () => {
  expect([clock(0), clock(725), clock(1510), duration(60), duration(95)]).toEqual(['12:00 AM', '12:05 PM', '1:10 AM', '1 hr', '1 hr 35 min']);
});
