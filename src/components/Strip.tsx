import { openOn } from '../lib/hours.ts';
import { clock, duration, type Trip } from '../lib/trips.ts';

/** One day drawn to scale: the train out, the time there (shaded while the attraction is shut), the train home. */
export function Strip({ trip, date, from, to }: { trip: Trip; date: string; from: number; to: number }) {
  const { out, back, stay, place } = trip;
  const at = (minutes: number) => `${((minutes - from) / (to - from)) * 100}%`;
  const width = (minutes: number) => `${(minutes / (to - from)) * 100}%`;
  const day = place.venue && openOn(place.venue, date);
  const [open, close] = !day || day.state === 'unknown' ? [out.arrive, back.depart] : day.state === 'open' ? day.hours : [back.depart, back.depart];
  const shut = [[out.arrive, Math.min(open, back.depart)], [Math.max(close, out.arrive), back.depart]].filter(([a, b]) => b! > a!);
  return (
    <span className="strip" style={{ '--line': place.color, '--hour': width(60) } as React.CSSProperties}>
      <span className="sr">Leave {clock(out.depart)}, arrive {clock(out.arrive)}. {duration(stay)} there. Leave {clock(back.depart)}, home {clock(back.arrive)}.</span>
      <span className="track" aria-hidden="true">
        <span className="train" style={{ left: at(out.depart), width: width(out.arrive - out.depart) }} />
        <span className="stay" style={{ left: at(out.arrive), width: width(stay) }}>
          {shut.map(([a, b]) => <span key={a} className="shut" style={{ left: `${((a! - out.arrive) / stay) * 100}%`, width: `${((b! - a!) / stay) * 100}%` }} />)}
          <b>{duration(stay)}<i> there</i></b>
        </span>
        <span className="train" style={{ left: at(back.depart), width: width(back.arrive - back.depart) }} />
      </span>
      <span className="ends" aria-hidden="true"><span style={{ marginLeft: at(out.depart) }}>{clock(out.depart)}</span><span style={{ marginRight: width(to - back.arrive) }}>{clock(back.arrive)}</span></span>
    </span>
  );
}
