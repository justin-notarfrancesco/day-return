import { createHash } from 'node:crypto';
import { PLACES } from '../places.ts';
import { TERMINAL_STOPS } from '../solve.ts';
import type { Railroad } from '../types.ts';
import { buildTimetable } from './build.ts';
import { buildSubway } from './subway.ts';
import { readSaved, writeSaved, type Saved } from './store.ts';

/** The MTA and NJ Transit ask apps to serve data from their own server, so the browser never contacts them. */
const FEEDS: Record<Railroad, string> = {
  mnr: 'https://rrgtfsfeeds.s3.amazonaws.com/gtfsmnr.zip',
  lirr: 'https://rrgtfsfeeds.s3.amazonaws.com/gtfslirr.zip',
  njt: 'https://www.njtransit.com/rail_data.zip',
  // The version with planned track work, which the MTA updates every hour.
  subway: 'https://rrgtfsfeeds.s3.amazonaws.com/gtfs_supplemented.zip',
  ferry: 'https://nycferry.connexionz.net/rtt/public/resource/gtfs.zip',
};
/** NJ Transit's server can take minutes. The function itself stops at 5. */
const PATIENCE = 240_000;

/** Raise this when the way trips are worked out changes. A new place changes its railroad's version by itself. */
const RULES = 1;
const versionOf = (railroad: Railroad) => createHash('sha256').update(JSON.stringify([
  RULES, TERMINAL_STOPS[railroad], PLACES.filter((p) => p.railroad === railroad).map((p) => [p.id, p.stopId, p.subway]),
])).digest('hex').slice(0, 10);

/** Gets a railroad's latest schedules and saves them. If anything fails, the saved copy is left alone. */
export async function refresh(railroad: Railroad, old?: Saved): Promise<Saved> {
  old ??= await readSaved(railroad);
  const version = versionOf(railroad);
  // The ferry's dates move forward each day even when its file doesn't change, and it's tiny.
  const known = old?.version === version && railroad !== 'ferry' ? old.etag : undefined;
  const response = await fetch(FEEDS[railroad], { headers: known ? { 'If-None-Match': known } : {}, signal: AbortSignal.timeout(PATIENCE) });
  let next: Saved;
  if (response.status === 304 && old) {
    next = { ...old, checked: Date.now() };
  } else {
    if (!response.ok) throw new Error(`${FEEDS[railroad]} returned ${response.status}`);
    const etag = response.headers.get('etag') ?? undefined;
    const file = new Uint8Array(await response.arrayBuffer());
    const timetable = railroad === 'subway' ? buildSubway(file) : buildTimetable(railroad, file);
    next = { ...timetable, version, ...(etag ? { etag } : {}), checked: Date.now() };
  }
  await writeSaved(railroad, next);
  return next;
}
