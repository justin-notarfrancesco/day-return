import { newYorkNow } from '../dates.ts';
import { readStored, writeStored } from '../schedule/store.ts';

/**
 * NJ Transit's live data needs a token, and an account can only make about 10 a day. So every copy of the
 * server shares one, kept in the private store, and a new one is made only when that one stops working.
 */
const API = 'https://raildata.njtransit.com/api/GTFSRT';
const FILE = 'live/njt-token.json';
/** Stop here, to leave a couple for working on the site. */
const DAILY_TOKENS = 8;
/** After failing to get a token, wait before asking again. */
const PAUSE = 5 * 60_000;

interface Shared {
  token?: string;
  /** The last day a token was asked for, and how many times. */
  day: string;
  asked: number;
}

let current: string | undefined;
let making: Promise<string> | undefined;
let pausedUntil = 0;

async function post(method: string, fields: Record<string, string>): Promise<Response> {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  return fetch(`${API}/${method}`, { method: 'POST', body, signal: AbortSignal.timeout(8000) });
}

/** The API answers problems in JSON, whatever the status. Live data is never JSON. */
async function read(response: Response): Promise<{ bytes: Uint8Array; problem?: string }> {
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (response.ok && !response.headers.get('content-type')?.includes('json')) return { bytes };
  let problem = `status ${response.status}`;
  try { problem = JSON.parse(new TextDecoder().decode(bytes)).errorMessage ?? problem; } catch { /* Keep the status. */ }
  return { bytes, problem };
}

async function shared(): Promise<Shared | undefined> {
  const file = await readStored(FILE);
  return file && JSON.parse(new TextDecoder().decode(file));
}

/** Another server's token if it has made a newer one, or else a new one. */
async function newToken(rejected?: string): Promise<string> {
  const saved = await shared();
  if (saved?.token && saved.token !== rejected) return saved.token;
  if (Date.now() < pausedUntil) throw new Error('Waiting before asking NJ Transit for another token');
  // On your own computer, the login is in .env.local.
  if (!process.env.VERCEL && !process.env.NJT_USERNAME) process.loadEnvFile('.env.local');
  const { NJT_USERNAME: username, NJT_PASSWORD: password } = process.env;
  if (!username || !password) throw new Error('NJT_USERNAME and NJT_PASSWORD are not set');
  const day = newYorkNow().date;
  const asked = saved?.day === day ? saved.asked : 0;
  if (asked >= DAILY_TOKENS) throw new Error(`Already asked NJ Transit for ${asked} tokens today`);
  pausedUntil = Date.now() + PAUSE;
  const save = (more: Partial<Shared>) => writeStored(FILE, Buffer.from(JSON.stringify({ day, asked: asked + 1, ...more })), 'application/json');
  // Count it first, so a crash can't use up the day's tokens.
  await save({});
  const answer = await (await post('getToken', { username, password })).json() as { UserToken?: string; errorMessage?: string };
  if (!answer.UserToken) throw new Error(`NJ Transit didn't give a token: ${answer.errorMessage ?? 'login refused'}`);
  await save({ token: answer.UserToken });
  pausedUntil = 0;
  return answer.UserToken;
}

/** Trains and alerts are asked for together, so they share one attempt at a token. */
function replaceToken(rejected?: string): Promise<string> {
  if (current && current !== rejected) return Promise.resolve(current);
  making ??= newToken(rejected).then((token) => (current = token)).finally(() => { making = undefined; });
  return making;
}

export async function askNjt(method: 'getTripUpdates' | 'getAlerts'): Promise<Uint8Array> {
  const token = await replaceToken();
  let answer = await read(await post(method, { token }));
  if (/token/i.test(answer.problem ?? '')) answer = await read(await post(method, { token: await replaceToken(token) }));
  if (answer.problem) throw new Error(`NJ Transit's ${method} failed: ${answer.problem}`);
  return answer.bytes;
}
