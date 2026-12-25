import { describe, expect, it } from 'vitest';
import { changes } from './trips.ts';
import type { Journey, Leg } from './types.ts';
import { groupOf, groupTrains, windowAround } from './window.ts';

const leg = (train: string, depart: number, arrive: number, to = 'X'): Leg => ({ train, route: 'r', stops: ['A', 'B'], to, depart, arrive });
const j = (train: string, depart: number, terminal: Journey['terminal'] = 'penn'): Journey => ({ depart, arrive: depart + 60, terminal, peak: false, legs: [leg(train, depart, depart + 60)] });

describe('train lists', () => {
  it('keeps trains that leave together in one group', () => {
    const groups = groupTrains([j('1', 100), j('2', 160), j('3', 160, 'gct'), j('4', 200)]);
    expect(groups.map((g) => g.length)).toEqual([1, 2, 1]);
    expect(groupOf(groups, 'gct.3')).toBe(1);
    expect(groupOf(groups, 'gct.9')).toBe(-1);
  });
  it('shows a neighbor either side, and three at the ends', () => {
    expect(windowAround(16, 5, 1, 1)).toEqual([4, 7]);
    expect(windowAround(16, 0, 1, 1)).toEqual([0, 3]);
    expect(windowAround(16, 15, 1, 1)).toEqual([13, 16]);
    expect(windowAround(2, 1, 1, 1)).toEqual([0, 2]);
    expect(windowAround(16, 5, 16, 16)).toEqual([0, 16]);
  });
  it('says how long each change is', () => {
    const trip: Journey = { ...j('1', 100), legs: [leg('1', 100, 120, 'Jamaica'), leg('2', 129, 200, 'Babylon'), leg('3', 205, 260)] };
    expect(changes(trip)).toBe('Change at Jamaica, 9 min, then Babylon, 5 min');
    expect(changes({ ...trip, problem: { kind: 'missed', leg: 1 } })).toBe('Change at Jamaica, then Babylon');
  });
});
