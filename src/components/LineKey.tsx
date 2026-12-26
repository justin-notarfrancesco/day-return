import { PLACES } from '../lib/places.ts';
import { ALL_RAILROADS, RAILROADS } from '../lib/railroads.ts';
import type { Trip } from '../lib/trips.ts';

/** Which train line each bar color stands for, by railroad. Lists only the lines these trips use. */
export function LineKey({ trips }: { trips: Trip[] }) {
  const shown = new Set(trips.map((t) => t.place.line));
  const groups = ALL_RAILROADS.map((railroad) => ({
    railroad,
    lines: [...new Map(PLACES.filter((p) => p.railroad === railroad && shown.has(p.line)).map((p) => [p.line, p.color]))],
  })).filter((g) => g.lines.length > 0);
  return (
    <dl className="line-key" aria-label="Bar colors by train line">
      {groups.map(({ railroad, lines }) => (
        <div key={railroad}>
          <dt>{RAILROADS[railroad].name.replace(/^the /, '').replace(/^s/, 'S')}</dt>
          {lines.map(([line, color]) => <dd key={line}><i style={{ background: color }} aria-hidden="true" />{line}</dd>)}
        </div>
      ))}
    </dl>
  );
}
