import { describe, expect, it } from 'vitest';
import { openMinutes, openOn } from './hours.ts';
import { PLACES } from './places.ts';
import { bestThisMonth, hoursNote, usable, type Trip } from './trips.ts';
import type { Journey } from './types.ts';

const place = (id: string) => PLACES.find((p) => p.id === id)!;
const on = (id: string, date: string) => openOn(place(id).venue!, date);
const j = (depart: number, arrive: number): Journey => ({ depart, arrive, terminal: 'gct', peak: false, legs: [] });
const trip = (id: string, arrive: number, leave: number): Trip => ({ place: place(id), out: j(arrive - 30, arrive), back: j(leave, leave + 30), stay: leave - arrive });

describe('opening hours', () => {
  it('knows ordinary days and closing days', () => {
    expect(on('beacon', '2026-12-26')).toEqual({ state: 'open', hours: [600, 1020] });
    expect(on('beacon', '2026-12-29')).toEqual({ state: 'closed', when: 'Tuesdays', usual: true });
  });
  it('follows the gallery through late Thursdays, summer and its early closings', () => {
    expect(on('new-haven', '2027-02-04')).toMatchObject({ hours: [600, 1200] });
    expect(on('new-haven', '2027-07-08')).toMatchObject({ hours: [600, 1020] });
    expect(on('new-haven', '2027-01-07')).toMatchObject({ hours: [600, 1020] });
    expect(on('new-haven', '2027-07-04')).toMatchObject({ state: 'closed', when: 'Independence Day' });
  });
  it('finds Thanksgiving and the day before it', () => {
    expect(on('south-norwalk', '2027-11-25')).toMatchObject({ state: 'closed' });
    expect(on('south-norwalk', '2027-11-24')).toMatchObject({ hours: [600, 900] });
    expect(on('south-norwalk', '2027-11-26')).toMatchObject({ hours: [600, 1020] });
  });
  it("doesn't guess on holidays it couldn't confirm", () => {
    expect(on('botanical-garden', '2026-12-25')).toEqual({ state: 'unknown', when: 'Christmas Day' });
    expect(on('botanical-garden', '2027-01-18').state).toBe('unknown');
  });
  it('counts only the time it is open', () => {
    expect(openMinutes([600, 1020], 540, 1200)).toBe(420);
    expect(openMinutes([600, 1020], 1080, 1200)).toBe(0);
    expect(usable(trip('botanical-garden', 520, 1212), '2026-12-26')).toBe(480);
    expect(usable(trip('cold-spring', 520, 1212), '2026-12-26')).toBe(692);
  });
  it('explains it in a sentence', () => {
    expect(hoursNote(trip('beacon', 628, 1153), '2026-12-26')).toEqual({ text: 'Dia Beacon is usually open 10:00 AM to 5:00 PM, so for 6 hr 32 min of your time there.', warn: false });
    expect(hoursNote(trip('beacon', 1080, 1200), '2026-12-26')?.text).toBe('Dia Beacon is usually open 10:00 AM to 5:00 PM, which misses this trip.');
    expect(hoursNote(trip('new-haven', 600, 900), '2026-12-25')?.text).toBe('The gallery is closed on Christmas Day.');
  });
});

describe('best this month', () => {
  const order = (date: string, ...trips: Trip[]) => trips.sort(bestThisMonth(date)).map((t) => t.place.id);
  it('puts the shortest season first, then the most usable time', () => {
    expect(order('2027-07-17', trip('flushing', 520, 1230), trip('greenwich', 540, 1200), trip('tarrytown', 540, 1200), trip('long-beach', 540, 1200)))
      .toEqual(['long-beach', 'tarrytown', 'flushing', 'greenwich']);
  });
  it('puts places that are closed or mostly travel lower', () => {
    const montauk: Trip = { place: place('montauk'), out: j(490, 686), back: j(911, 1107), stay: 225 };
    expect(order('2027-10-16', montauk, trip('flushing', 520, 1230))).toEqual(['flushing', 'montauk']);
    expect(order('2026-12-29', trip('beacon', 600, 1150), trip('greenwich', 540, 800))).toEqual(['greenwich', 'beacon']);
  });
  it('puts places out of season last', () => {
    expect(order('2026-12-26', trip('long-beach', 540, 1200), trip('beacon', 600, 1150))).toEqual(['beacon', 'long-beach']);
  });
});
