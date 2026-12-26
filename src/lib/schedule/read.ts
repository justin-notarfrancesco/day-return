import { serviceDate } from '../dates.ts';
import { PLACES } from '../places.ts';
import type { Network, Railroad, ScheduleDay } from '../types.ts';
import { refresh } from './refresh.ts';
import { readSaved, type Saved } from './store.ts';

/** How long a running server keeps a copy before looking for a newer one. */
const REUSE = 10 * 60_000;
const recent = new Map<Railroad, { at: number; saved: Promise<Saved> }>();

function saved(railroad: Railroad): Promise<Saved> {
  const last = recent.get(railroad);
  if (last && Date.now() - last.at < REUSE) return last.saved;
  const next = load(railroad);
  recent.set(railroad, { at: Date.now(), saved: next });
  // Don't hold on to a failure. The next visitor should get a fresh try.
  next.catch(() => { if (recent.get(railroad)?.saved === next) recent.delete(railroad); });
  return next;
}

/**
 * The scheduled refresh does the work. This only does it when there's no copy yet, or a new place needs one,
 * because a railroad's server can take minutes. Anything else that changed waits for the next refresh.
 */
async function load(railroad: Railroad): Promise<Saved> {
  const copy = await readSaved(railroad);
  const ids = PLACES.filter((p) => p.railroad === railroad).map((p) => p.id);
  if (copy && Object.values(copy.services).every(({ day }) => ids.every((id) => day[id]))) return copy;
  try {
    return await refresh(railroad, copy);
  } catch (error) {
    if (!copy) throw error;
    console.error(`Couldn't update ${railroad}, so its last good schedules stay`, error);
    return copy;
  }
}

export async function scheduleFor(railroad: Railroad, date: string): Promise<ScheduleDay> {
  const { days, services, checked } = await saved(railroad);
  const day = serviceDate(date, Object.keys(days));
  if (!day) throw new Error(`No ${railroad} schedules for ${date}`);
  return { ...day, checked, trains: services[days[day.date]!]!.day };
}

export async function networkFor(railroad: Railroad, date: string): Promise<Network> {
  const { days, services } = await saved(railroad);
  const network = services[days[date] ?? '']?.network;
  if (!network) throw new Error(`No ${railroad} timetable for ${date}`);
  return network;
}
