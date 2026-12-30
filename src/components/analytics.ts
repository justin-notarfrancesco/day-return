import { inject, pageview } from '@vercel/analytics';
import { newYorkNow } from '../lib/dates.ts';

/**
 * What's worth counting. Vercel's free plan has no custom events, so each is reported as a view of its own page.
 * The README says what each one means.
 */
export type Step = '/planned' | `/trip/${string}` | '/times' | `/tickets/${string}` | '/share' | '/from-share';

/** Marks a link made with the Share button. */
export const SHARED = 'shared';

const seen = new Set<Step>();

// Some browsers block storage. Those visits still count, but always as new.
function read(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function save(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* See above. */ }
}

/** Opening the site with ?count=off stops counting this browser, and ?count=on starts again. */
function counted(q: URLSearchParams) {
  const choice = q.get('count');
  if (choice === 'off' || choice === 'on') save('count', choice);
  return (choice ?? read('count')) !== 'off';
}

export function startAnalytics() {
  const q = new URLSearchParams(location.search);
  if (!counted(q)) return;
  inject({
    // Trips and filters share one address, so views are sent by hand.
    disableAutoTrack: true,
    // The rest of the address holds the visitor's day and trains, which aren't sent.
    beforeSend: (event) => {
      const { origin, pathname } = new URL(event.url);
      return { ...event, url: origin + pathname };
    },
  });
  const today = newYorkNow().date;
  const first = read('first-visit');
  if (!first) save('first-visit', today);
  pageview({ path: first && first !== today ? '/returning' : '/' });
  if (q.has(SHARED)) viewed('/from-share');
}

/** Counts a step the first time it happens after the page loads. Does nothing if this browser isn't counted. */
export function viewed(step: Step) {
  if (seen.has(step)) return;
  seen.add(step);
  pageview({ path: step });
}
