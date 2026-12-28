import type { LiveRailroad, Railroad } from './types.ts';

export const RAILROADS: Record<Railroad, { name: string; buy: { label: string; short: string; url: string }; app: string }> = {
  mnr: { name: 'Metro-North', app: 'TrainTime', buy: { label: 'Buy in the TrainTime app', short: 'Buy', url: 'https://www.mta.info/traintime' } },
  lirr: { name: 'the LIRR', app: 'TrainTime', buy: { label: 'Buy in the TrainTime app', short: 'Buy', url: 'https://www.mta.info/traintime' } },
  njt: { name: 'NJ Transit', app: "NJ Transit's app", buy: { label: 'Buy in the NJ Transit app', short: 'Buy', url: 'https://www.njtransit.com/tickets/app-and-mobile-tickets' } },
  subway: { name: 'the subway', app: 'the MTA app', buy: { label: 'How to tap and pay', short: 'How to tap', url: 'https://omny.info' } },
  ferry: { name: 'NYC Ferry', app: "NYC Ferry's app", buy: { label: 'How to buy NYC Ferry tickets', short: 'How to buy', url: 'https://www.ferry.nyc/ticketing-info/' } },
};
/** NJ Transit's data also has light rail and lines we don't use: keep the Northeast Corridor, Coast Line and Princeton shuttle. */
export const NJT_ROUTES = new Set(['10', '11', '12', '15']);
export const ALL_RAILROADS = Object.keys(RAILROADS) as Railroad[];
export const LIVE_RAILROADS: LiveRailroad[] = ['mnr', 'lirr', 'njt'];
export const hasLive = (railroad: Railroad): railroad is LiveRailroad => (LIVE_RAILROADS as Railroad[]).includes(railroad);
