import type { Journey } from './types.ts';
import { dueOut, keyOf } from './trips.ts';

/** Keeps trains due out at the same time together, such as one to each Manhattan terminal. */
export function groupTrains(journeys: Journey[]): Journey[][] {
  const groups: Journey[][] = [];
  for (const j of journeys) {
    const last = groups.at(-1);
    if (last && dueOut(last[0]!) === dueOut(j)) last.push(j);
    else groups.push([j]);
  }
  return groups;
}

export const groupOf = (groups: Journey[][], key: string) => groups.findIndex((g) => g.some((j) => keyOf(j) === key));

/** The part of the list to show: some groups either side of one, and always at least three if there are three. */
export function windowAround(count: number, at: number, before: number, after: number): [from: number, to: number] {
  let from = Math.max(0, at - before);
  let to = Math.min(count, at + after + 1);
  if (to - from < 3) { to = Math.min(count, from + 3); from = Math.max(0, to - 3); }
  return [from, to];
}
