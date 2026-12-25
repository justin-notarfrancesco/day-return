import index from '../../data/network/index.json';
import { DAY } from '../solve.ts';
import { newYorkNow, startOfDay } from '../dates.ts';
import type { LiveDay, LiveRailroad, Network, TimetableIndex } from '../types.ts';
import { liveDay } from './apply.ts';
import { readAlerts, readTrains, suspendedRoutes } from './feed.ts';

const MTA = 'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds';
const FEEDS: Record<LiveRailroad, { trains: string; alerts: string }> = {
  mnr: { trains: `${MTA}/mnr%2Fgtfs-mnr`, alerts: `${MTA}/camsys%2Fmnr-alerts.json` },
  lirr: { trains: `${MTA}/lirr%2Fgtfs-lirr`, alerts: `${MTA}/camsys%2Flirr-alerts.json` },
};
/** How long one answer is shared between visitors. */
const REUSE = 15_000;
/** Data older than this isn't live, whatever the feed says. */
const TOO_OLD = 180;

const networks = import.meta.glob<Network>('../../data/network/*-*.json', { import: 'default' });
const recent = new Map<LiveRailroad, { at: number; day: Promise<LiveDay> }>();

export function getLive(railroad: LiveRailroad): Promise<LiveDay> {
  const last = recent.get(railroad);
  if (last && Date.now() - last.at < REUSE) return last.day;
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
  const name = (index as TimetableIndex).days[railroad][date];
  const network = name && networks[`../../data/network/${name}.json`];
  if (!network) throw new Error(`No ${railroad} timetable for ${date}`);
  const now = Date.now() / 1000;
  const endOfDay = startOfDay(date) + (DAY + 180) * 60;
  const [trains, alerts, saved] = await Promise.all([
    get(FEEDS[railroad].trains).then(async (r) => readTrains(railroad, new Uint8Array(await r.arrayBuffer()))),
    // Trains are still worth having without alerts. The page says when they're missing.
    get(FEEDS[railroad].alerts).then(async (r) => readAlerts(await r.json(), now, endOfDay)).catch((error) => {
      console.error(`Couldn't read ${railroad} alerts`, error);
      return undefined;
    }),
    network(),
  ]);
  if (now - trains.made > TOO_OLD) throw new Error(`The ${railroad} feed stopped updating at ${new Date(trains.made * 1000).toISOString()}`);
  // An alert that starts later today shouldn't take trains off the board yet.
  const suspended = suspendedRoutes((alerts ?? []).filter((a) => !a.later));
  return { date, checked: trains.made * 1000, places: liveDay(railroad, saved, trains.trains, date, suspended), ...(alerts ? { alerts } : {}) };
}
