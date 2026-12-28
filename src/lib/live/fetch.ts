import { DAY } from '../solve.ts';
import { newYorkNow, startOfDay } from '../dates.ts';
import type { Alert, LiveDay, LiveRailroad } from '../types.ts';
import { networkFor } from '../schedule/read.ts';
import { liveDay } from './apply.ts';
import { readAlerts, readNjtAlerts, readTrains, suspendedRoutes } from './feed.ts';
import { askNjt } from './njt.ts';

const MTA = 'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds';
interface Source {
  trains: () => Promise<Uint8Array>;
  /** Alerts for a date, between two times in seconds. */
  alerts: (date: string, now: number, until: number) => Promise<Alert[]>;
  /** How long one answer is shared between visitors. */
  reuse: number;
}
const mta = (railroad: 'mnr' | 'lirr'): Source => ({
  trains: async () => new Uint8Array(await (await get(`${MTA}/${railroad}%2Fgtfs-${railroad}`)).arrayBuffer()),
  alerts: async (_, now, until) => readAlerts(await (await get(`${MTA}/camsys%2F${railroad}-alerts.json`)).json(), now, until),
  reuse: 15_000,
});
const SOURCES: Record<LiveRailroad, Source> = {
  mnr: mta('mnr'),
  lirr: mta('lirr'),
  // NJ Transit allows about 40,000 requests a day, across every copy of the server.
  njt: { trains: () => askNjt('getTripUpdates'), alerts: async (date, now) => readNjtAlerts(await askNjt('getAlerts'), date, now), reuse: 30_000 },
};
/** Data older than this isn't live, whatever the feed says. */
const TOO_OLD = 180;

const recent = new Map<LiveRailroad, { at: number; day: Promise<LiveDay> }>();

export function getLive(railroad: LiveRailroad): Promise<LiveDay> {
  const last = recent.get(railroad);
  if (last && Date.now() - last.at < SOURCES[railroad].reuse) return last.day;
  const day = load(railroad);
  recent.set(railroad, { at: Date.now(), day });
  // Don't hold on to a failure. The next visitor should get a fresh try.
  day.catch(() => { if (recent.get(railroad)?.day === day) recent.delete(railroad); });
  return day;
}

async function get(url: string): Promise<Response> {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response;
}

async function load(railroad: LiveRailroad): Promise<LiveDay> {
  const { date } = newYorkNow();
  const now = Date.now() / 1000;
  const endOfDay = startOfDay(date) + (DAY + 180) * 60;
  const [trains, alerts, saved] = await Promise.all([
    SOURCES[railroad].trains().then((bytes) => readTrains(railroad, bytes)),
    // Trains are still worth having without alerts. The page says when they're missing.
    SOURCES[railroad].alerts(date, now, endOfDay).catch((error) => {
      console.error(`Couldn't read ${railroad} alerts`, error);
      return undefined;
    }),
    networkFor(railroad, date),
  ]);
  if (now - trains.made > TOO_OLD) throw new Error(`The ${railroad} feed stopped updating at ${new Date(trains.made * 1000).toISOString()}`);
  // An alert that starts later today shouldn't take trains off the board yet.
  const suspended = suspendedRoutes((alerts ?? []).filter((a) => !a.later));
  return { date, checked: trains.made * 1000, places: liveDay(railroad, saved, trains.trains, date, suspended), ...(alerts ? { alerts } : {}) };
}
