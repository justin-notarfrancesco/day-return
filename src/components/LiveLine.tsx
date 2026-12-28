import { newYorkNow } from '../lib/dates.ts';
import { RAILROADS } from '../lib/railroads.ts';
import { clock } from '../lib/trips.ts';
import type { Railroad } from '../lib/types.ts';
import type { LiveState } from './useLive.ts';

const timeOf = (ms: number) => clock(newYorkNow(new Date(ms)).minutes);

/** Says how current the times are, and says so plainly when they aren't live. */
export function LiveLine({ live, railroads }: { live: LiveState; railroads: Railroad[] }) {
  const states = railroads.flatMap((r) => (live[r] ? [{ name: RAILROADS[r].name, app: RAILROADS[r].app, ...live[r] }] : []));
  if (states.length < railroads.length) return <p className="live">Getting live times</p>;
  const none = states.filter((s) => !s.day);
  const old = states.filter((s) => s.day && s.failed);
  const good = states.filter((s) => s.day);
  const noAlerts = good.filter((s) => !s.day!.alerts);
  return (
    <>
      {good.length > 0 && <p className="live"><i aria-hidden="true" />Live times{none.length > 0 && ` for ${good.map((s) => s.name).join(' and ')}`}, updated {timeOf(Math.min(...good.map((s) => s.day!.checked)))}{old.length > 0 && '. Having trouble getting newer ones'}</p>}
      {none.length > 0 && <p className="notice" role="status"><strong>No live times for {none.map((s) => s.name).join(' or ')} right now.</strong> These are scheduled times and won't show delays or cancellations. Check {[...new Set(none.map((s) => s.app))].join(' and ')} before you leave.</p>}
      {noAlerts.length > 0 && <p className="notice" role="status">Service alerts for {noAlerts.map((s) => s.name).join(' and ')} aren't loading, so a suspended line might not show here.</p>}
    </>
  );
}
