import { handleSchedule } from '@vercel/schedules';
import { ALL_RAILROADS } from '../src/lib/railroads.ts';
import { refresh } from '../src/lib/schedule/refresh.ts';

/** Runs four times a day (see vercel.json), because the subway's track work changes often. It has no public address: only Vercel's scheduler can start it. */
export const POST = handleSchedule(async () => {
  // Each railroad saves on its own, so one failing doesn't hold back the others.
  const results = await Promise.allSettled(ALL_RAILROADS.map((railroad) => refresh(railroad)));
  const failed = results.flatMap((result, i) => {
    if (result.status === 'fulfilled') {
      const dates = Object.keys(result.value.days).sort();
      console.log(`${ALL_RAILROADS[i]}: ${dates.length} days, ${dates[0]} to ${dates.at(-1)}`);
      return [];
    }
    console.error(`${ALL_RAILROADS[i]} keeps its last good schedules`, result.reason);
    return [ALL_RAILROADS[i]];
  });
  // Shows the run as failed in Vercel.
  if (failed.length) throw new Error(`Couldn't refresh ${failed.join(', ')}`);
});
