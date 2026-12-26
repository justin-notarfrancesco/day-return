import { ALL_RAILROADS } from '../lib/railroads.ts';
import type { ScheduleDay } from '../lib/types.ts';
import { dateFrom, request, scheduleUrl } from './request.ts';

// The build puts this inside the page's HTML (see astro.config.mjs), so trains are on their way before any
// script file has downloaded. The dev server skips it, and the planner asks for the trains itself.

declare global {
  /** Requests already under way, by address. schedules.ts takes them from here. */
  var earlySchedules: Map<string, Promise<ScheduleDay>> | undefined;
}

const date = dateFrom(new URLSearchParams(location.search));
globalThis.earlySchedules = new Map(ALL_RAILROADS.map((railroad) => {
  const url = scheduleUrl(railroad, date);
  const asked = request(url);
  // The planner reports failures. This stops the browser from logging one that happens before it's ready.
  asked.catch(() => {});
  return [url, asked];
}));
