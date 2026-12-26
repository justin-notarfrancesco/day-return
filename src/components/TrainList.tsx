import { useLayoutEffect, useRef, useState } from 'react';
import { isPeak } from '../lib/fares.ts';
import { changes, clock, dueIn, dueOut, duration, keyOf, ride, statusOf, TERMINALS } from '../lib/trips.ts';
import type { Journey } from '../lib/types.ts';
import { groupOf, groupTrains, windowAround } from '../lib/window.ts';

const STEP = 3;

interface Props {
  name: string;
  /** What to call one of these: a train, a boat, or a trip with both. */
  what: string;
  journeys: Journey[];
  chosen: Journey;
  pick: (j: Journey) => void;
  date: string;
  /** Minutes after midnight, when the trip is today. */
  now?: number;
  /** Flag trains that get home after this. */
  late?: number;
}

/** A time, with the scheduled one crossed out beside it when they differ. */
function Time({ at, due, canceled }: { at: number; due: number; canceled?: boolean }) {
  if (canceled) return <s>{clock(due)}</s>;
  return Math.abs(at - due) < 2 ? <>{clock(at)}</> : <><s><span className="sr">was </span>{clock(due)}</s> {clock(at)}</>;
}

/** The chosen train and its neighbors, with more a click away. */
export function TrainList({ name, what, journeys, chosen, pick, date, now, late }: Props) {
  const list = useRef<HTMLFieldSetElement>(null);
  const picked = keyOf(chosen);
  const all = journeys.some((j) => keyOf(j) === picked) ? journeys : [chosen, ...journeys];
  const groups = groupTrains(all);

  // The list stays still while you pick within it, and moves only if the chosen train is outside it.
  const [view, setView] = useState({ anchor: picked, before: 1, after: 1 });
  const rangeOf = (v: typeof view) => windowAround(groups.length, groupOf(groups, v.anchor), v.before, v.after);
  const at = groupOf(groups, picked);
  const [a, b] = rangeOf(view);
  const lost = groupOf(groups, view.anchor) < 0 || at < a || at >= b;
  const current = lost ? { anchor: picked, before: 1, after: 1 } : view;
  if (lost) setView(current);
  const [from, to] = rangeOf(current);

  // A button that removes itself hands focus to the chosen train.
  const pressed = useRef(false);
  useLayoutEffect(() => {
    if (pressed.current && !list.current?.contains(document.activeElement)) list.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
    pressed.current = false;
  });
  const show = (next: Partial<typeof view>) => { pressed.current = true; setView({ ...current, ...next }); };
  const anchorAt = groupOf(groups, current.anchor);

  return (
    <fieldset className="options" ref={list}>
      <legend>{name}</legend>
      {from > 0 && <button type="button" className="link more" onClick={() => show({ before: anchorAt - from + STEP })}>Earlier {what}s</button>}
      {groups.slice(from, to).map((group) => (
        <div className="group" key={keyOf(group[0]!)}>
          {group.map((j) => {
            const status = now === undefined ? undefined : statusOf(j);
            const on = keyOf(j) === picked;
            return (
              <label key={keyOf(j)} className={j.problem ? 'off' : undefined}>
                <input type="radio" name={name} checked={on} disabled={!!j.problem && !on} onChange={() => pick(j)} />
                <span className="times"><Time at={j.depart} due={dueOut(j)} canceled={!!j.problem} /> <i>to</i> <Time at={j.arrive} due={dueIn(j)} canceled={!!j.problem} /></span>
                <span className="detail">
                  {now !== undefined && <strong className={status?.bad ? 'late' : undefined}>{j.depart < now && !j.problem ? 'Already left' : status?.text ?? 'Scheduled'}. </strong>}
                  {TERMINALS[j.terminal]}, {duration(ride(j))}
                  {j.legs.length > 1 && `. ${changes(j)}`}
                  {isPeak(j, date) && '. Peak fare'}
                  {j.bus && '. Includes a bus'}
                  {j.early && '. May leave 5 minutes early'}
                  {late !== undefined && j.arrive > late && `. Home after ${clock(late)}`}
                </span>
              </label>
            );
          })}
        </div>
      ))}
      <div className="more-row">
        {to < groups.length && <button type="button" className="link more" onClick={() => show({ after: to - 1 - anchorAt + STEP })}>Later {what}s</button>}
        {(from > 0 || to < groups.length) && <button type="button" className="link more" onClick={() => show({ before: groups.length, after: groups.length })}>Show all {all.length}<span className="sr"> {what}s</span></button>}
        {groups.length > 3 && from === 0 && to === groups.length && <button type="button" className="link more" onClick={() => show({ anchor: picked, before: 1, after: 1 })}>Show fewer</button>}
      </div>
    </fieldset>
  );
}
