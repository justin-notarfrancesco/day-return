export type Railroad = 'mnr' | 'lirr' | 'njt' | 'subway' | 'ferry';
/** Railroads whose live times we can read. */
export type LiveRailroad = Exclude<Railroad, 'subway' | 'ferry'>;
/** Where trips start. Herald Square is a block from Penn Station. */
export type Terminal = 'gct' | 'penn' | 'herald' | 'pier11';

/** One train within a trip. Times are minutes after midnight on the travel date, so 1:10 AM the next morning is 1510. */
export interface Leg {
  /** The number riders see, unique for the day. Trains after midnight end in "+". */
  train: string;
  route: string;
  /** The railroad's stop ids where you get on and off. */
  stops: [string, string];
  /** Name of the station where you get off. */
  to: string;
  depart: number;
  arrive: number;
  /** Scheduled departure and arrival. Only on legs with live times. */
  planned?: [number, number];
  /** The railroad says it's delayed but hasn't given a new time. */
  held?: boolean;
}

export interface Problem {
  kind: 'canceled' | 'missed' | 'suspended';
  /** Which leg it affects. For a missed change, the train you'd miss. */
  leg: number;
  /** The train runs, but not as far as you need. */
  partial?: boolean;
}

export interface Journey {
  depart: number;
  arrive: number;
  terminal: Terminal;
  peak: boolean;
  legs: Leg[];
  bus?: boolean;
  /** May leave up to five minutes before the listed time. */
  early?: boolean;
  problem?: Problem;
}

export interface Trains {
  out: Journey[];
  back: Journey[];
}

/** Destination id to trains, for one day of service. */
export type DayFile = Record<string, Trains>;

/** One railroad's trips for a date, from its published schedules. */
export interface ScheduleDay {
  /** The day these trains are from. A sample stands in for a date that isn't published yet. */
  date: string;
  sample: boolean;
  /** When the railroad last confirmed its schedules, in milliseconds. */
  checked: number;
  trains: DayFile;
}

/** Everything the server needs to work out a day again with live times. */
export interface Network {
  names: Record<string, string>;
  /** "from|to" train pairs the railroad connects with less than the usual time to change. */
  timed: string[];
  trains: NetworkTrain[];
  day: DayFile;
}
export interface NetworkTrain {
  id: string;
  route: string;
  peak: boolean;
  /** Stop id, arrive, depart, and flags: 1 no boarding, 2 no getting off, 4 may leave early. */
  stops: [string, number, number, number][];
}

export interface Alert {
  type: string;
  title: string;
  detail?: string;
  /** It hasn't started yet, but will today. */
  later?: boolean;
  /** The one train it's about, when the railroad says. */
  train?: string;
  /** Lines it applies to. With a stop, it only matters at that stop. */
  where: { route: string; stop?: string }[];
}

export interface LiveDay {
  date: string;
  /** When the railroad's data was made, in milliseconds. */
  checked: number;
  places: DayFile;
  /** Missing when the alerts couldn't be read. */
  alerts?: Alert[];
}
