import { useId } from 'react';
import { changes, clock, duration, everyMinutes, keyOf, ride } from '../lib/trips.ts';
import type { Journey } from '../lib/types.ts';

const STEP = 30;
const slotOf = (j: Journey) => Math.floor(j.depart / STEP) * STEP;

interface Props {
  name: string;
  /** Where these trains leave from. */
  from: string;
  line: string;
  journeys: Journey[];
  chosen: Journey;
  pick: (j: Journey) => void;
  /** Point out trains that get home after this. */
  late?: number;
}

/** For trains that come every few minutes: pick roughly when to go, not which train. */
export function TimePicker({ name, from, line, journeys, chosen, pick, late }: Props) {
  const id = useId();
  const all = journeys.some((j) => keyOf(j) === keyOf(chosen)) ? journeys : [chosen, ...journeys].sort((a, b) => a.depart - b.depart);
  const slots = new Map<number, Journey>();
  for (const j of all) if (!slots.has(slotOf(j))) slots.set(slotOf(j), j);
  const every = everyMinutes(all, chosen.depart);
  return (
    <div className="picker">
      <h3>{name}</h3>
      <label htmlFor={id}>Leave {from} around</label>
      <select id={id} value={slotOf(chosen)} onChange={(e) => pick(slots.get(+e.target.value)!)}>
        {[...slots.keys()].map((slot) => <option key={slot} value={slot}>{clock(slot)}</option>)}
      </select>
      <p>{line}{every && `, about every ${every} minutes`}. The {clock(chosen.depart)} arrives at {clock(chosen.arrive)}, a {duration(ride(chosen))} ride.</p>
      {chosen.legs.length > 1 && <p>{changes(chosen)}.</p>}
      {late !== undefined && chosen.arrive > late && <p>Gets you home after {clock(late)}.</p>}
    </div>
  );
}
