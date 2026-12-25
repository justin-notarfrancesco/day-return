import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PHOTOS, PHOTO_WIDTHS, photoUrl } from './photos.ts';
import { PLACES } from './places.ts';

it('has a credited photo in every size, and things to do, for every place', () => {
  expect(Object.keys(PHOTOS).sort()).toEqual(PLACES.map((p) => p.id).sort());
  for (const place of PLACES) {
    const photo = PHOTOS[place.id]!;
    expect(place.todo.length, place.id).toBeGreaterThan(1);
    expect(photo.by && photo.alt && photo.license, place.id).toBeTruthy();
    expect(photo.page).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    expect(photo.licenseUrl).toMatch(/^https:\/\/creativecommons\.org\//);
    for (const w of PHOTO_WIDTHS) expect(existsSync(`public${photoUrl(place.id, w)}`), `${place.id} ${w}`).toBe(true);
  }
});
