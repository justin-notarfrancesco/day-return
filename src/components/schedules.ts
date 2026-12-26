import { ALL_RAILROADS } from '../lib/railroads.ts';
import type { Railroad, ScheduleDay } from '../lib/types.ts';
import type {} from './early.ts';
import { dateFrom, request, scheduleUrl } from './request.ts';

/** Starts with the requests the page made before this code arrived. */
const cache = new Map<string, Promise<ScheduleDay>>();
for (const [url, asked] of globalThis.earlySchedules ?? []) keep(url, asked);

function keep(url: string, asked: Promise<ScheduleDay>) {
  cache.set(url, asked);
  asked.catch(() => cache.delete(url));
}

export function load(railroad: Railroad, date: string): Promise<ScheduleDay> {
  const url = scheduleUrl(railroad, date);
  if (!cache.has(url)) keep(url, request(url));
  return cache.get(url)!;
}

/** Gets a day ready before it's asked for. A failure is forgotten, so picking the day tries again. */
export const loadEarly = (date: string) => { for (const railroad of ALL_RAILROADS) void load(railroad, date); };

loadEarly(dateFrom(new URLSearchParams(location.search)));
