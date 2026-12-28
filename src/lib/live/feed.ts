import protobuf from 'protobufjs';
import { startOfDay } from '../dates.ts';
import { NJT_ROUTES } from '../railroads.ts';
import type { Alert, Railroad } from '../types.ts';

/** What the railroad says about one train right now. */
export interface TrainUpdate {
  train: string;
  route: string;
  /** Service date, like 2026-12-24. */
  date: string;
  canceled: boolean;
  added: boolean;
  stops: StopUpdate[];
}
export interface StopUpdate {
  stop: string;
  /** Seconds since 1970. Missing when the railroad has no prediction. */
  arrive?: number;
  depart?: number;
  /** Seconds behind schedule, when given. */
  delay?: number;
  canceled?: boolean;
  held?: boolean;
}
export interface LiveFeed {
  made: number;
  trains: TrainUpdate[];
}

// The parts of GTFS-realtime this site uses, plus the MTA railroads' own extension (field 1005).
const Feed = protobuf.parse(`
  syntax = "proto2";
  message Feed { optional Header header = 1; repeated Entity entity = 2; }
  message Header { optional uint64 timestamp = 3; }
  message Entity { optional string id = 1; optional Update update = 3; optional Notice alert = 5; }
  message Update { optional Trip trip = 1; repeated Stop stop = 2; }
  message Trip { optional string id = 1; optional string date = 3; optional int32 relation = 4; optional string route = 5; }
  message Stop { optional Event arrival = 2; optional Event departure = 3; optional string id = 4; optional int32 relation = 5; optional Railroad railroad = 1005; }
  message Event { optional int32 delay = 1; optional int64 time = 2; }
  message Railroad { optional string status = 2; }
  message Notice { repeated Period period = 1; repeated Where where = 5; optional Text title = 10; optional Text detail = 11; }
  message Period { optional uint64 start = 1; optional uint64 end = 2; }
  message Where { optional string route = 2; }
  message Text { repeated Translation translation = 1; }
  message Translation { optional string text = 1; optional string language = 2; }
`).root.lookupType('Feed');

interface Event { delay?: number; time?: number }
interface RawStop { arrival?: Event; departure?: Event; id?: string; relation?: number; railroad?: { status?: string } }
interface Raw {
  header?: { timestamp?: number };
  entity?: { id?: string; update?: { trip?: { id?: string; date?: string; relation?: number; route?: string }; stop?: RawStop[] } }[];
}
const TRIP_ADDED = 1;
const TRIP_CANCELED = 3;
const STOP_SKIPPED = 1;

export function readTrains(railroad: Railroad, bytes: Uint8Array): LiveFeed {
  const raw = Feed.toObject(Feed.decode(bytes), { longs: Number }) as Raw;
  const trains: TrainUpdate[] = [];
  for (const { id, update } of raw.entity ?? []) {
    const trip = update?.trip;
    // Metro-North and NJ Transit label each update with the train number.
    const train = railroad === 'lirr' ? lirrNumber(trip?.id) : id;
    if (railroad === 'njt' && !NJT_ROUTES.has(trip?.route ?? '')) continue;
    if (!trip || !train || !/^\d{8}$/.test(trip.date ?? '')) continue;
    trains.push({
      train, route: trip.route ?? '', date: trip.date!.replace(/(....)(..)(..)/, '$1-$2-$3'),
      canceled: trip.relation === TRIP_CANCELED, added: trip.relation === TRIP_ADDED,
      stops: (update!.stop ?? []).filter((s) => s.id).map((s) => ({
        stop: s.id!,
        ...(s.arrival?.time ? { arrive: s.arrival.time } : {}),
        ...(s.departure?.time ? { depart: s.departure.time } : {}),
        ...((s.departure ?? s.arrival)?.delay !== undefined ? { delay: (s.departure ?? s.arrival)!.delay } : {}),
        ...(s.relation === STOP_SKIPPED || /cancel/i.test(s.railroad?.status ?? '') ? { canceled: true } : {}),
        ...(/delayed/i.test(s.railroad?.status ?? '') ? { held: true } : {}),
      })),
    });
  }
  return { made: raw.header?.timestamp ?? 0, trains: joinReplacements(trains) };
}

/** LIRR trip ids look like GO203_26_809, or 450X_2026-12-24 for an added train. */
function lirrNumber(trip = ''): string | undefined {
  return /^GO\d+_\d+_([^_]+)/.exec(trip)?.[1] ?? /^([^_]+)_\d{4}-\d\d-\d\d/.exec(trip)?.[1];
}

/**
 * When the LIRR changes a train's stops it cancels 450 and adds 450X in its place. To a rider
 * that's still the 450, so give the replacement's times to the original.
 */
function joinReplacements(trains: TrainUpdate[]): TrainUpdate[] {
  const find = (u: TrainUpdate, train: string) => trains.find((t) => t.train === train && t.date === u.date);
  return trains.flatMap((u) => {
    if (u.canceled) {
      const replacement = find(u, `${u.train}X`);
      if (replacement?.added) return [{ ...replacement, train: u.train }];
    }
    if (u.added && u.train.endsWith('X') && find(u, u.train.slice(0, -1))?.canceled) return [];
    return [u];
  });
}

interface RawAlerts {
  entity?: {
    alert?: {
      active_period?: { start?: number; end?: number }[];
      informed_entity?: { route_id?: string; stop_id?: string }[];
      header_text?: Text;
      description_text?: Text;
      'transit_realtime.mercury_alert'?: { alert_type?: string };
    };
  }[];
}
interface Text { translation?: { text?: string; language?: string }[] }

const textOf = (t?: Text) => (t?.translation?.find((x) => x.language === 'en') ?? t?.translation?.[0])?.text?.trim();
/** Alerts about disruption. Leaves out things like extra trains and holiday schedules, which the timetable already has. */
const DISRUPTION = /delay|cancel|suspend|bus|skip|reduced|reroute|detour|boarding/i;

/** Alerts that apply at some point between two times, in seconds. */
export function readAlerts(json: unknown, from: number, until: number): Alert[] {
  return ((json as RawAlerts).entity ?? []).flatMap(({ alert }) => {
    const type = alert?.['transit_realtime.mercury_alert']?.alert_type ?? '';
    const title = textOf(alert?.header_text);
    const periods = alert?.active_period ?? [];
    const active = !periods.length || periods.some((p) => (p.start ?? 0) < until && (p.end || Infinity) > from);
    if (!alert || !title || !active || !DISRUPTION.test(type)) return [];
    const detail = textOf(alert.description_text);
    return [{
      type, title, ...(detail ? { detail } : {}),
      ...(periods.length && periods.every((p) => (p.start ?? 0) > from || (p.end || Infinity) <= from) ? { later: true } : {}),
      where: (alert.informed_entity ?? []).flatMap((e) => (e.route_id ? [{ route: e.route_id, ...(e.stop_id ? { stop: e.stop_id } : {}) }] : [])),
    }];
  });
}

interface RawNotices {
  entity?: { alert?: { period?: { start?: number; end?: number }[]; where?: { route?: string }[]; title?: Text; detail?: Text } }[];
}

/**
 * NJ Transit's alerts. They stay active for 24 hours whatever they're about, so one about a single
 * train only counts on the day it was sent: tomorrow's train has the same number. Alerts sent to a list
 * of stations are left out, because they repeat the ones sent to a line.
 */
export function readNjtAlerts(bytes: Uint8Array, date: string, now: number): Alert[] {
  const raw = Feed.toObject(Feed.decode(bytes), { longs: Number }) as RawNotices;
  return (raw.entity ?? []).flatMap(({ alert }) => {
    const title = textOf(alert?.title);
    const routes = [...new Set((alert?.where ?? []).flatMap((w) => (w.route && NJT_ROUTES.has(w.route) ? [w.route] : [])))];
    const period = alert?.period?.find((p) => (p.start ?? 0) <= now && (p.end || Infinity) > now);
    if (!title || !routes.length || (alert?.period?.length && !period)) return [];
    const train = /\btrain\s*#\s*(\d+)/i.exec(title)?.[1];
    if (train && (period?.start ?? 0) < startOfDay(date)) return [];
    const detail = textOf(alert?.detail);
    return [{ type: '', title, ...(detail && detail !== title ? { detail } : {}), ...(train ? { train } : {}), where: routes.map((route) => ({ route })) }];
  });
}

/** Lines with no service at all. The train feed can still list these trains as normal. */
export const suspendedRoutes = (alerts: Alert[]) =>
  new Set(alerts.filter((a) => /^suspended/i.test(a.type)).flatMap((a) => a.where.filter((w) => !w.stop).map((w) => w.route)));
