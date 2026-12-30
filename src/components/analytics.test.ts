import { beforeEach, expect, test, vi } from 'vitest';

type Sent = [string, any];
let stored: Record<string, string>;

/** Loads the page at an address, and returns what the analytics script would receive. */
async function open(search: string) {
  vi.resetModules();
  const sent: Sent[] = [];
  const window = { va: (...call: Sent) => { sent.push(call); } };
  vi.stubGlobal('window', window);
  vi.stubGlobal('location', { search });
  vi.stubGlobal('document', { head: { querySelector: () => null, appendChild: () => {} }, createElement: () => ({ dataset: {} }) });
  const analytics = await import('./analytics.ts');
  analytics.startAnalytics();
  return { ...analytics, sent, paths: () => sent.filter(([type]) => type === 'pageview').map(([, data]) => data.path) };
}

beforeEach(() => {
  stored = {};
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored[k] ?? null, setItem: (k: string, v: string) => { stored[k] = v; } });
});

test('a visitor is new all day, then returning', async () => {
  expect((await open('')).paths()).toEqual(['/']);
  expect((await open('')).paths()).toEqual(['/']);
  stored['first-visit'] = '2026-01-01';
  expect((await open('')).paths()).toEqual(['/returning']);
});

test('each step counts once', async () => {
  const page = await open('?to=beacon&shared=1');
  page.viewed('/trip/beacon');
  page.viewed('/trip/beacon');
  expect(page.paths()).toEqual(['/', '/from-share', '/trip/beacon']);
});

test("the visitor's day and trains aren't sent", async () => {
  const { sent } = await open('');
  const strip = sent.find(([type]) => type === 'beforeSend')![1];
  expect(strip({ type: 'pageview', url: 'https://example.com/?date=2027-01-02&out=x' }).url).toBe('https://example.com/');
});

test('blocked storage still counts', async () => {
  const fail = () => { throw new Error('blocked'); };
  vi.stubGlobal('localStorage', { getItem: fail, setItem: fail });
  expect((await open('')).paths()).toEqual(['/']);
});

test('count=off lasts until count=on', async () => {
  expect((await open('?count=off')).sent).toEqual([]);
  expect((await open('')).sent).toEqual([]);
  expect((await open('?count=on')).paths()).toEqual(['/']);
});
