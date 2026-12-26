import { createHash } from 'node:crypto';
import { PLACES } from '../places.ts';
import { TERMINAL_STOPS } from '../solve.ts';
import type { Railroad } from '../types.ts';
import { buildTimetable } from './build.ts';
import { readSaved, writeSaved, type Saved } from './store.ts';

/** The MTA and NJ Transit both ask apps to serve data from their own server, so the browser never contacts them. */
const FEEDS: Record<Railroad, string> = {
  mnr: 'https://rrgtfsfeeds.s3.amazonaws.com/gtfsmnr.zip',
  lirr: 'https://rrgtfsfeeds.s3.amazonaws.com/gtfslirr.zip',
  njt: 'https://www.njtransit.com/rail_data.zip',
};
/** NJ Transit's server can take minutes. The function itself stops at 5. */
const PATIENCE = 240_000;

/** Raise this when the way trips are worked out changes. A new place changes the version by itself. */
const RULES = 1;
export const VERSION = createHash('sha256').update(JSON.stringify([RULES, TERMINAL_STOPS, PLACES.map((p) => [p.id, p.railroad, p.stopId])])).digest('hex').slice(0, 10);

/** Gets a railroad's latest schedules and saves them. If anything fails, the saved copy is left alone. */
export async function refresh(railroad: Railroad, old?: Saved): Promise<Saved> {
  old ??= await readSaved(railroad);
  const known = old?.version === VERSION ? old.etag : undefined;
  const response = await fetch(FEEDS[railroad], { headers: known ? { 'If-None-Match': known } : {}, signal: AbortSignal.timeout(PATIENCE) });
  let next: Saved;
  if (response.status === 304 && old) {
    next = { ...old, checked: Date.now() };
  } else {
    if (!response.ok) throw new Error(`${FEEDS[railroad]} returned ${response.status}`);
    const etag = response.headers.get('etag') ?? undefined;
    const timetable = buildTimetable(railroad, new Uint8Array(await response.arrayBuffer()));
    next = { ...timetable, version: VERSION, ...(etag ? { etag } : {}), checked: Date.now() };
  }
  await writeSaved(railroad, next);
  return next;
}
