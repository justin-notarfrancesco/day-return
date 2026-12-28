import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { alertsFor, explain } from '../trips.ts';
import type { Journey, Network } from '../types.ts';
import { liveDay, liveTrains } from './apply.ts';
import { readNjtAlerts, readTrains } from './feed.ts';

// NJ Transit's real feeds from 5:43 PM on December 28, 2026, an evening of crew shortages and late trains.
const DATE = '2026-12-28';
const file = (name: string) => new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const network: Network = JSON.parse(new TextDecoder().decode(file('njt-network.json')));
const feed = readTrains('njt', file('njt.pb'));
const alerts = (date = DATE, now = feed.made) => readNjtAlerts(file('njt-alerts.pb'), date, now);
const using = (list: Journey[], ...trains: string[]) => list.find((j) => j.legs.map((l) => l.train).join() === trains.join())!;

describe('NJ Transit live times', () => {
  const day = liveDay('njt', network, feed.trains, DATE, new Set());
  it('matches every live train on our lines to the schedule', () => {
    const ids = new Set(network.trains.map((t) => t.id));
    expect(feed.trains.length).toBeGreaterThan(35);
    expect(feed.trains.filter((t) => !ids.has(t.train))).toEqual([]);
  });
  it('shows a canceled train, and why', () => {
    const canceled = using(day['red-bank']!.out, '3271');
    expect(canceled.problem).toEqual({ kind: 'canceled', leg: 0 });
    expect(explain(canceled)).toBe('The 6:01 PM is canceled.');
    const news = alertsFor(alerts(), ['11', '12'], canceled.legs);
    expect(news.map((a) => a.title)).toEqual([expect.stringContaining('#3271')]);
  });
  it('shows a late train', () => {
    const [leg] = using(day['red-bank']!.out, '3513', '3267').legs;
    expect(leg!.depart - leg!.planned![0]).toBe(15);
  });
  it("keeps other trains' alerts off a trip", () => {
    expect(alertsFor(alerts(), ['11', '12'], using(day['red-bank']!.out, '3275').legs)).toEqual([]);
  });
  it("doesn't blame tomorrow's train for today's alert, though it's still active", () => {
    const tenHoursLater = feed.made + 10 * 3600;
    expect(alerts(DATE, tenHoursLater).some((a) => a.train === '3271')).toBe(true);
    expect(alerts('2026-12-29', tenHoursLater).some((a) => a.train)).toBe(false);
  });
  it("ignores times from another day's train with the same number", () => {
    const wrong = feed.trains.filter((t) => t.train === '3271').map((t) => ({ ...t, stops: t.stops.map((s) => ({ ...s, arrive: s.arrive! + 86_400, depart: s.depart! + 86_400 })) }));
    expect(liveTrains(network, wrong, DATE).find((t) => t.id === '3271')!.stops[0]).toMatchObject({ board: true });
  });
});

describe('the shared token', () => {
  const store = new Map<string, string>();
  const asked: string[] = [];
  /** Tokens the pretend API accepts. */
  let good: string[];
  let login: () => Response;
  const saved = () => JSON.parse(store.get('live/njt-token.json')!);
  const load = async () => { vi.resetModules(); return (await import('./njt.ts')).askNjt; };

  beforeEach(() => {
    store.clear(); asked.length = 0; good = ['new'];
    login = () => Response.json({ Authenticated: 'True', UserToken: 'new' });
    vi.stubEnv('NJT_USERNAME', 'someone'); vi.stubEnv('NJT_PASSWORD', 'secret');
    vi.useFakeTimers({ now: Date.parse('2026-12-28T17:00:00Z'), toFake: ['Date'] });
    vi.doMock('../schedule/store.ts', () => ({
      readStored: async (name: string) => (store.has(name) ? new TextEncoder().encode(store.get(name)) : undefined),
      writeStored: async (name: string, bytes: Buffer) => { store.set(name, bytes.toString()); },
    }));
    vi.stubGlobal('fetch', async (url: string, { body }: { body: FormData }) => {
      const method = url.split('/').at(-1)!;
      asked.push(method);
      if (method === 'getToken') return login();
      return good.includes(body.get('token') as string)
        ? new Response(new Uint8Array([1, 2]), { headers: { 'content-type': 'application/octet-stream' } })
        : Response.json({ errorMessage: 'Invalid token.' }, { status: 500 });
    });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.doUnmock('../schedule/store.ts'); });

  it('makes one token for trains and alerts, and saves it for the other servers', async () => {
    const ask = await load();
    await Promise.all([ask('getTripUpdates'), ask('getAlerts')]);
    expect(asked.filter((m) => m === 'getToken')).toHaveLength(1);
    expect(saved()).toEqual({ day: DATE, asked: 1, token: 'new' });
    await (await load())('getAlerts');
    expect(asked.filter((m) => m === 'getToken')).toHaveLength(1);
  });
  it('replaces a token that stopped working', async () => {
    store.set('live/njt-token.json', JSON.stringify({ day: '2026-12-27', asked: 5, token: 'old' }));
    expect(await (await load())('getTripUpdates')).toEqual(new Uint8Array([1, 2]));
    expect(saved()).toEqual({ day: DATE, asked: 1, token: 'new' });
  });
  it("uses another server's newer token instead of making one", async () => {
    good = ['old'];
    store.set('live/njt-token.json', JSON.stringify({ day: DATE, asked: 1, token: 'old' }));
    const ask = await load();
    await ask('getAlerts');
    good = ['other'];
    store.set('live/njt-token.json', JSON.stringify({ day: DATE, asked: 2, token: 'other' }));
    await ask('getAlerts');
    expect(asked).not.toContain('getToken');
  });
  it('stops before using up the daily limit', async () => {
    store.set('live/njt-token.json', JSON.stringify({ day: DATE, asked: 8, token: 'old' }));
    await expect((await load())('getTripUpdates')).rejects.toThrow('8 tokens today');
    expect(asked).not.toContain('getToken');
  });
  it("doesn't keep asking after a refused login", async () => {
    login = () => Response.json({ Authenticated: 'False', UserToken: '' });
    const ask = await load();
    await expect(ask('getAlerts')).rejects.toThrow('login refused');
    await expect(ask('getAlerts')).rejects.toThrow('Waiting');
    expect(asked.filter((m) => m === 'getToken')).toHaveLength(1);
  });
});
