import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Railroad } from '../types.ts';
import type { Saved } from './store.ts';

const disk = new Map<Railroad, Saved>();
vi.mock('./store.ts', () => ({
  readSaved: async (r: Railroad) => disk.get(r),
  writeSaved: async (r: Railroad, saved: Saved) => { disk.set(r, saved); },
}));

// Grand Central is stop 1 and Tarrytown is looked up, with one train each way on two Saturdays.
const { PLACES } = await import('../places.ts');
const tarrytown = PLACES.find((p) => p.id === 'tarrytown')!.stopId;
const csv = (...rows: string[]) => strToU8(rows.join('\n'));
const feed = zipSync({
  'stops.txt': csv('stop_id,stop_name', '1,Grand Central', `${tarrytown},Tarrytown`),
  'calendar_dates.txt': csv('service_id,date,exception_type', 'S,20270109,1', 'S,20270110,1', 'S,20270111,1'),
  'trips.txt': csv('route_id,service_id,trip_id,trip_short_name,peak_offpeak', '1,S,a,701,0', '1,S,b,702,0'),
  'stop_times.txt': csv('trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type',
    'a,09:00:00,09:00:00,1,1,0,0', `a,09:50:00,09:50:00,${tarrytown},2,0,0`, `b,17:00:00,17:00:00,${tarrytown},1,0,0`, 'b,17:50:00,17:50:00,1,2,0,0'),
});
const ok = () => new Response(feed as Uint8Array<ArrayBuffer>, { headers: { etag: '"one"' } });
const railroad = vi.fn<typeof fetch>();
const fresh = async () => { vi.resetModules(); return { ...(await import('./refresh.ts')), ...(await import('./read.ts')) }; };

beforeEach(() => { disk.clear(); railroad.mockReset(); vi.stubGlobal('fetch', railroad); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('schedules', () => {
  it('works out trips from the published file, once for days with the same trains', async () => {
    railroad.mockResolvedValueOnce(ok());
    const { scheduleFor } = await fresh();
    const day = await scheduleFor('mnr', '2027-01-09');
    expect(day).toMatchObject({ date: '2027-01-09', sample: false });
    expect(day.trains.tarrytown!.out.map((j) => [j.depart, j.arrive])).toEqual([[540, 590]]);
    expect(day.trains.tarrytown!.back.map((j) => [j.depart, j.arrive])).toEqual([[1020, 1070]]);
    expect(Object.keys(disk.get('mnr')!.services)).toHaveLength(1);
    expect(await scheduleFor('mnr', '2027-05-15')).toMatchObject({ date: '2027-01-09', sample: true });
    expect(railroad).toHaveBeenCalledTimes(1);
  });
  it("doesn't download a file that hasn't changed", async () => {
    railroad.mockResolvedValueOnce(ok()).mockResolvedValueOnce(new Response(null, { status: 304 }));
    const { refresh } = await fresh();
    const first = await refresh('mnr');
    disk.set('mnr', { ...first, checked: 1 });
    const second = await refresh('mnr');
    expect(new Headers(railroad.mock.calls[1]![1]!.headers).get('if-none-match')).toBe('"one"');
    expect(second.days).toEqual(first.days);
    expect(second.checked).toBeGreaterThan(1);
  });
  it('keeps the last good copy when a download fails or is broken', async () => {
    railroad.mockResolvedValueOnce(ok()).mockResolvedValueOnce(new Response('no', { status: 503 })).mockResolvedValueOnce(new Response('not a zip'));
    const { refresh } = await fresh();
    const good = await refresh('mnr');
    await expect(refresh('mnr')).rejects.toThrow('503');
    await expect(refresh('mnr')).rejects.toThrow();
    expect(disk.get('mnr')).toBe(good);
  });
  it('serves a copy that has every place without waiting for a download', async () => {
    railroad.mockResolvedValueOnce(ok());
    const { refresh, scheduleFor } = await fresh();
    disk.set('mnr', { ...(await refresh('mnr')), version: 'older' });
    await scheduleFor('mnr', '2027-01-09');
    expect(railroad).toHaveBeenCalledTimes(1);
  });
  it('downloads again when a place is missing, and serves the old copy if that fails', async () => {
    railroad.mockResolvedValueOnce(ok()).mockRejectedValueOnce(new Error('offline'));
    const { refresh, scheduleFor } = await fresh();
    const copy = { ...structuredClone(await refresh('mnr')), version: 'older' };
    for (const { day } of Object.values(copy.services)) delete day['cold-spring'];
    disk.set('mnr', copy);
    expect((await scheduleFor('mnr', '2027-01-09')).trains.tarrytown!.out).toHaveLength(1);
    expect(new Headers(railroad.mock.calls[1]![1]!.headers).has('if-none-match')).toBe(false);
  });
});
