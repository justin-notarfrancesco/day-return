import type { APIRoute } from 'astro';
import { getLive } from '../../lib/live/fetch.ts';

export const prerender = false;

const json = (body: unknown, status: number, cache: string) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': cache } });

export const GET: APIRoute = async ({ url }) => {
  const railroad = url.searchParams.get('railroad');
  if (railroad !== 'mnr' && railroad !== 'lirr') return json({ error: 'Choose mnr or lirr' }, 400, 'no-store');
  try {
    return json(await getLive(railroad), 200, 'public, max-age=0, s-maxage=15');
  } catch (error) {
    console.error(error);
    return json({ error: "Live times aren't available" }, 503, 'no-store');
  }
};
