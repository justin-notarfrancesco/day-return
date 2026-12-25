import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { explain, statusOf } from '../trips.ts';
import type { DayFile, Journey, Network, Railroad } from '../types.ts';
import { liveDay, liveTrains } from './apply.ts';
import { readAlerts, readTrains, suspendedRoutes, type TrainUpdate } from './feed.ts';

// The MTA's real feeds from 1:02 PM on December 24, 2026, a day of fallen trees and late trains.
const DATE = '2026-12-24';
const file = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
const network = (r: Railroad): Network => JSON.parse(file(`${r}-network.json`).toString());
const feed = (r: Railroad) => readTrains(r, file(`${r}.pb`));
const alerts = (r: Railroad) => readAlerts(JSON.parse(file(`${r}-alerts.json`).toString()), feed(r).made, feed(r).made + 43_200);
const day = (r: Railroad): DayFile => liveDay(r, network(r), feed(r).trains, DATE, suspendedRoutes(alerts(r)));
const using = (list: Journey[], ...trains: string[]) => list.find((j) => j.legs.map((l) => l.train).join() === trains.join());
const at = (h: number, m: number) => h * 60 + m;

describe('LIRR', () => {
  const lirr = day('lirr');
  it('treats 450X as the 450, not as a canceled train', () => {
    const update = feed('lirr').trains.filter((t) => t.train.startsWith('450'));
    expect(update).toHaveLength(1);
    expect(update[0]).toMatchObject({ train: '450', canceled: false });
  });
  it('believes a suspension over a train feed that says all is well', () => {
    expect([...suspendedRoutes(alerts('lirr'))]).toEqual(['13']);
    const all = [...lirr.greenport!.out, ...lirr.greenport!.back];
    expect(all.length).toBeGreaterThan(5);
    expect(all.every((j) => j.problem?.kind === 'suspended')).toBe(true);
  });
  it('notices a missed connection and offers the next one', () => {
    const missed = using(lirr.montauk!.back, '13', '1957')!;
    expect(missed.problem).toEqual({ kind: 'missed', leg: 1 });
    expect(explain(missed)).toBe("The 11:29 AM is running late, so you'd probably miss the 2:31 PM from Jamaica.");
    expect(using(lirr.montauk!.back, '13', '161')).toMatchObject({ arrive: at(15, 2) });
    expect(using(lirr.montauk!.back, '13', '161')!.problem).toBeUndefined();
  });
  it('leaves out alerts that are not disruptions', () => {
    expect(alerts('lirr').map((a) => a.type)).not.toContain('Extra Service');
  });
});

describe('Metro-North', () => {
  const mnr = day('mnr');
  it('knows a train cut short at Tarrytown still serves the stops before it', () => {
    const train = liveTrains(network('mnr'), feed('mnr').trains, DATE).find((t) => t.id === '854')!;
    expect(train.stops.find((s) => s.stop === '27')).toMatchObject({ alight: true, arrive: at(12, 8), planned: [at(11, 57), at(11, 57)] });
    expect(train.stops.at(-1)).toMatchObject({ alight: false });
    const cut = using(mnr.beacon!.back, '854')!;
    expect(cut.problem).toEqual({ kind: 'canceled', leg: 0, partial: true });
    expect(explain(cut)).toBe("The 11:05 AM isn't running all the way to Grand Central.");
  });
  it('finds the way around it', () => {
    expect(using(mnr.beacon!.back, '854', '754')).toMatchObject({ depart: at(11, 16), arrive: at(13, 25) });
  });
  it('matches almost every live train to the schedule', () => {
    const ids = new Set(network('mnr').trains.map((t) => t.id));
    const live = feed('mnr').trains.filter((t) => t.date === DATE);
    expect(live.filter((t) => ids.has(t.train)).length / live.length).toBeGreaterThan(0.98);
  });
});

describe('edge cases', () => {
  const small: Network = {
    names: { '1': 'Grand Central', '46': 'Beacon', X: 'X' }, timed: [], day: { beacon: { out: [], back: [] } },
    trains: [{ id: '801', route: '1', peak: false, stops: [['1', 600, 600, 0], ['X', 640, 641, 0], ['46', 700, 700, 0]] }, { id: '899+', route: '1', peak: false, stops: [['46', 1450, 1450, 0], ['1', 1540, 1540, 0]] }],
  };
  const start = Date.parse('2026-12-24T05:00:00Z') / 1000;
  const update = (more: Partial<TrainUpdate>): TrainUpdate => ({ train: '801', route: '1', date: DATE, canceled: false, added: false, stops: [], ...more });
  const run = (...updates: TrainUpdate[]) => liveTrains(small, updates, DATE);

  it('carries a delay on to stops with no prediction', () => {
    const [train] = run(update({ stops: [{ stop: '1', depart: start + 620 * 60 }] }));
    expect(train!.stops.map((s) => s.depart)).toEqual([620, 661, 720]);
  });
  it('ignores yesterday, and gives trains after midnight their own date', () => {
    expect(run(update({ date: '2026-12-23', canceled: true }))[0]!.stops[0]!.board).toBe(true);
    const late = run(update({ train: '899', date: '2026-12-25', canceled: true }));
    expect(late[1]!.stops[0]!.board).toBe(false);
    expect(run(update({ train: '899', canceled: true }))[1]!.stops[0]!.board).toBe(true);
  });
  it('never shows a train leaving a minute early, but does show a retimed one', () => {
    expect(run(update({ stops: [{ stop: '1', depart: start + 600 * 60 - 20 }] }))[0]!.stops[0]!.depart).toBe(600);
    expect(run(update({ stops: [{ stop: '1', depart: start + 594 * 60 }] }))[0]!.stops[0]!.depart).toBe(594);
  });
  it('includes extra trains', () => {
    const extra = run(update({ train: '9801', added: true, stops: [{ stop: '1', depart: start + 990 * 60 }, { stop: '46', arrive: start + 1080 * 60 }] })).at(-1)!;
    expect(extra).toMatchObject({ id: '9801', peak: true });
    const found = liveDay('mnr', small, [update({ train: '9801', added: true, stops: [{ stop: '1', depart: start + 990 * 60 }, { stop: '46', arrive: start + 1080 * 60 }] })], DATE, new Set());
    expect(using(found.beacon!.out, '9801')).toMatchObject({ depart: 990, arrive: 1080 });
  });
  it('says so when a train is delayed with no new time', () => {
    const held = liveDay('mnr', small, [update({ stops: [{ stop: '1', depart: start + 600 * 60, held: true }] })], DATE, new Set());
    expect(statusOf(using(held.beacon!.out, '801')!)).toEqual({ text: 'Delayed, no new time yet', bad: true });
  });
  it('rejects data that is not a feed', () => {
    expect(() => readTrains('mnr', new TextEncoder().encode('<html>Service unavailable</html>'))).toThrow();
  });
});
