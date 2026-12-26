import type { APIRoute } from 'astro';
import { addDays, isIso, newYorkNow } from '../../lib/dates.ts';
import { json } from '../../lib/json.ts';
import { ALL_RAILROADS } from '../../lib/railroads.ts';
import { scheduleFor } from '../../lib/schedule/read.ts';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const railroad = ALL_RAILROADS.find((r) => r === url.searchParams.get('railroad'));
  const date = url.searchParams.get('date') ?? '';
  const today = newYorkNow().date;
  if (!railroad) return json({ error: `Choose ${ALL_RAILROADS.join(', ')}` }, 400, 'no-store');
  if (!isIso(date) || date < addDays(today, -1) || date > addDays(today, 366)) return json({ error: 'Choose a date in the next year' }, 400, 'no-store');
  try {
    // Vercel shares one answer between visitors for an hour, then updates it behind the scenes.
    return json(await scheduleFor(railroad, date), 200, 'public, max-age=300, s-maxage=3600, stale-while-revalidate=43200');
  } catch (error) {
    console.error(error);
    return json({ error: "Schedules aren't available" }, 503, 'no-store');
  }
};
