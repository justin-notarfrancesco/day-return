import type { APIRoute } from 'astro';
import { json } from '../../lib/json.ts';
import { getLive } from '../../lib/live/fetch.ts';
import { hasLive, LIVE_RAILROADS } from '../../lib/railroads.ts';
import type { Railroad } from '../../lib/types.ts';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const railroad = url.searchParams.get('railroad') as Railroad;
  if (!hasLive(railroad)) return json({ error: `Choose ${LIVE_RAILROADS.join(', ')}` }, 400, 'no-store');
  try {
    return json(await getLive(railroad), 200, 'public, max-age=0, s-maxage=15');
  } catch (error) {
    console.error(error);
    return json({ error: "Live times aren't available" }, 503, 'no-store');
  }
};
