import { describe, expect, it } from 'vitest';
import { openOn } from './hours.ts';
import { PLACES } from './places.ts';
import { ALL_RAILROADS, hasLive } from './railroads.ts';
import index from '../../public/timetable/index.json';

const place = (id: string) => PLACES.find((p) => p.id === id)!;

describe('NJ Transit', () => {
  it('has schedules but no live times yet', () => {
    expect(Object.keys(index.days).sort()).toEqual([...ALL_RAILROADS].sort());
    expect(hasLive('njt')).toBe(false);
  });
  it("uses the Princeton museum's own hours", () => {
    const venue = place('princeton').venue!;
    expect(openOn(venue, '2026-12-27')).toMatchObject({ hours: [720, 1020] }); // Sunday
    expect(openOn(venue, '2027-01-07')).toMatchObject({ hours: [600, 1200] }); // Thursday
    expect(openOn(venue, '2026-12-24')).toMatchObject({ hours: [600, 960] });
    expect(openOn(venue, '2026-12-25')).toMatchObject({ state: 'closed' });
  });
});
