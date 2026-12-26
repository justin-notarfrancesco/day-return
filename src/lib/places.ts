import { FIRE_ISLAND, type Boat } from './boats.ts';
import type { Hours, Venue } from './hours.ts';
import type { Railroad, Terminal } from './types.ts';

export type Kind = 'water' | 'outdoors' | 'town' | 'museum';
export type Season = 'winter' | 'spring' | 'summer' | 'fall';

export interface Place {
  id: string;
  name: string;
  railroad: Railroad;
  stopId: string;
  zone: number;
  line: string;
  /** Route ids whose service alerts matter for this place. */
  routes: string[];
  color: string;
  kinds: Kind[];
  /** Months (1 to 12) when it's worth the trip. */
  months: number[];
  monthsLabel: string;
  pitch: string;
  /** A few specific things to do, best first. */
  todo: string[];
  notes: Partial<Record<Season, string>>;
  walk: string;
  /** The main attraction, when the trip depends on it being open. */
  venue?: Venue;
  /** For places reached by subway. Every trip starts at one station, so they're easy to compare. */
  subway?: {
    terminal: Terminal;
    /** Station ids. More than one when the MTA's data splits a station in two. */
    from: string[];
    to: string;
    /** Where to change trains, when there's no direct one. */
    change?: string;
  };
  /** For places past the end of the line, where the train meets a ferry. */
  boat?: Boat;
  link: { label: string; url: string };
}

/** "Beacon by train", for page titles and shared links. */
export const titleOf = (p: Place) => (p.name.includes('by ferry') ? p.name : `${p.name} by ${p.boat ? 'train and ferry' : p.railroad === 'ferry' ? 'ferry' : 'train'}`);

const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const h = (open: number, close: number): Hours => [open * 60, close * 60];

const HUDSON = { railroad: 'mnr', line: 'Hudson Line', routes: ['1'] as string[], color: '#00843D' } as const;
const NEW_HAVEN = { railroad: 'mnr', line: 'New Haven Line', routes: ['3'] as string[], color: '#D6002F' } as const;
const SUBWAY = { railroad: 'subway', zone: 0, routes: [] as string[] } as const;
const FERRY = { railroad: 'ferry', zone: 0, routes: [] as string[] } as const;
const COAST = { railroad: 'njt', line: 'North Jersey Coast Line', routes: ['11', '12'] as string[], color: '#0077A8' } as const;

export const PLACES: Place[] = [
  {
    id: 'cold-spring', name: 'Cold Spring', stopId: '43', zone: 7, ...HUDSON,
    kinds: ['town', 'outdoors', 'water'],
    months: [4, 5, 6, 7, 8, 9, 10, 11, 12], monthsLabel: 'April to December',
    pitch: "A one-street river village with antiques shops, old brick storefronts and a mountain at the end of the block.",
    todo: [
      "Look for old finds at the Cold Spring Antiques Center on Main Street.",
      "Walk the wooded ruins at West Point Foundry Preserve.",
      "Follow Main Street down to the Hudson for the river view.",
    ],
    notes: {
      winter: 'Good for the shops and the river. Trails can be icy.',
      spring: 'Trails get muddy, so bring real shoes.',
      summer: 'Start the hike early. The climbs are steep and hot.',
      fall: 'Peak leaves bring peak crowds. Go early or on a weekday.',
    },
    walk: 'Main Street starts at the station. The Breakneck Ridge trail is closed for construction, so check the park site before a hike.',
    link: { label: 'Hudson Highlands trails', url: 'https://parks.ny.gov/visit/state-parks/hudson-highlands-state-park-preserve' },
  },
  {
    id: 'beacon', name: 'Beacon', stopId: '46', zone: 8, ...HUDSON,
    kinds: ['museum', 'town'], months: ALL, monthsLabel: 'All year',
    pitch: "Giant modern art in an old Nabisco box factory, then a long Main Street of shops and places to eat.",
    todo: [
      "See the huge installations at Dia Beacon.",
      "Browse and eat your way along Main Street.",
      "Sit by the river at Long Dock Park, next to the station.",
    ],
    notes: {
      winter: 'Mostly indoors, so it suits a cold day. Dia may close earlier in winter.',
      summer: 'Dia is lit by daylight, so long days suit it.',
    },
    walk: 'About 10 minutes to Dia Beacon.',
    // Dia's site says hours change by season. Listings disagree about winter, so that isn't confirmed.
    venue: {
      name: 'Dia Beacon', week: [h(10, 17), h(10, 17), null, null, null, h(10, 17), h(10, 17)], varies: true,
      source: 'https://welcome.diaart.org/', checked: '2026-12-24',
    },
    link: { label: 'Dia Beacon', url: 'https://www.diaart.org/visit/visit-our-locations-sites/dia-beacon-beacon-united-states' },
  },
  {
    id: 'poughkeepsie', name: 'Poughkeepsie', stopId: '51', zone: 9, ...HUDSON,
    kinds: ['outdoors', 'water'],
    months: [4, 5, 6, 7, 8, 9, 10, 11], monthsLabel: 'April to November',
    pitch: "Walk across the Hudson on an old railroad bridge, 212 feet above the water. It's free.",
    todo: [
      "Cross the Walkway Over the Hudson, about 1.3 miles each way.",
      "See the bridge from below at Waryas Park, on the river.",
    ],
    notes: {
      winter: 'The waterfront elevator is closed for the season, so you take the stairs on Washington Street.',
      summer: 'There is no shade on the bridge. Bring water.',
      fall: 'Long views of the leaves in both directions.',
    },
    walk: 'About 5 minutes to the waterfront elevator, or 15 to the stairs.',
    link: { label: 'Walkway Over the Hudson', url: 'https://walkway.org/visit/' },
  },
  {
    id: 'tarrytown', name: 'Tarrytown', stopId: '27', zone: 5, ...HUDSON,
    kinds: ['town', 'water'],
    months: [4, 5, 6, 7, 8, 9, 10, 11, 12], monthsLabel: 'April to December',
    pitch: "A hilly river town next door to Sleepy Hollow, with a lighthouse on the Hudson and an old music hall.",
    todo: [
      "Walk along the river at sunset.",
      "Find Washington Irving's grave at Sleepy Hollow Cemetery, one village north.",
      "See a show at the Tarrytown Music Hall.",
    ],
    notes: {
      fall: 'October is Sleepy Hollow season, so expect crowds and book anything ticketed early.',
      winter: 'An easy one for a cold day. The ride is short.',
    },
    walk: 'Main Street is close, but uphill.',
    link: { label: 'Visit Tarrytown', url: 'https://www.tarrytownny.gov/about-tarrytown/pages/visit-tarrytown' },
  },
  {
    id: 'botanical-garden', name: 'Botanical Garden', railroad: 'mnr', stopId: '57', zone: 2, line: 'Harlem Line', routes: ['2'], color: '#0039A6',
    kinds: ['outdoors', 'museum'], months: ALL, monthsLabel: 'All year',
    pitch: "Palms and desert plants under a huge glass dome, with gardens and woods all around it.",
    todo: [
      "Step inside the glass conservatory, which is warm all winter.",
      "See the waterfalls in the rock garden when it's in season.",
      "Walk through the forest.",
    ],
    notes: {
      winter: 'The Holiday Train Show runs through January 10, 2027. The conservatory is warm all winter.',
      spring: 'The best season for flowers.',
    },
    walk: 'The Mosholu entrance is by the station.',
    // The garden opens on some Monday holidays, and doesn't say which on its home page.
    venue: {
      name: 'The garden', week: [h(10, 18), null, h(10, 18), h(10, 18), h(10, 18), h(10, 18), h(10, 18)], varies: true,
      source: 'https://www.nybg.org', checked: '2026-12-24',
    },
    link: { label: 'New York Botanical Garden', url: 'https://www.nybg.org' },
  },
  {
    id: 'greenwich', name: 'Greenwich', stopId: '116', zone: 15, ...NEW_HAVEN,
    kinds: ['town', 'museum'], months: ALL, monthsLabel: 'All year',
    pitch: "A museum of art and natural science, then a walkable avenue of shops and cafes.",
    todo: [
      "See art and natural science under one roof at the Bruce Museum.",
      "Shop and have lunch on Greenwich Avenue.",
    ],
    notes: { winter: 'Everything here is indoors and close together.' },
    walk: 'About 10 minutes to the Bruce Museum.',
    // Tuesday to Thursday comes from a museum directory. The museum's own page confirms Friday to Sunday.
    venue: {
      name: 'The Bruce Museum', week: [h(10, 17), null, h(10, 17), h(10, 17), h(10, 17), h(10, 17), h(10, 17)], varies: true,
      source: 'https://brucemuseum.org/plan-your-visit/cafe', checked: '2026-12-24',
    },
    link: { label: 'Bruce Museum', url: 'https://brucemuseum.org' },
  },
  {
    id: 'south-norwalk', name: 'South Norwalk', stopId: '131', zone: 17, ...NEW_HAVEN,
    kinds: ['museum', 'water', 'town'], months: ALL, monthsLabel: 'All year',
    pitch: "Seals and sharks at the Maritime Aquarium, then dinner on a street of old brick buildings.",
    todo: [
      "Watch the seals swim at the aquarium.",
      "Eat on Washington Street.",
      "From May to September, take the boat to Sheffield Island and its lighthouse.",
    ],
    notes: { winter: 'The aquarium works in any weather.' },
    walk: 'About 10 minutes to the aquarium.',
    venue: {
      name: 'The aquarium', week: Array.from({ length: 7 }, () => h(10, 17)),
      except: {
        thanksgiving: { name: 'Thanksgiving Day', hours: null },
        'thanksgiving-eve': { name: 'Thanksgiving Eve', hours: h(10, 15) },
        '12-24': { name: 'Christmas Eve', hours: h(10, 15) },
        '12-25': { name: 'Christmas Day', hours: null },
      },
      source: 'https://www.maritimeaquarium.org/plan-your-visit', checked: '2026-12-24',
    },
    link: { label: 'Maritime Aquarium', url: 'https://www.maritimeaquarium.org' },
  },
  {
    id: 'new-haven', name: 'New Haven', stopId: '149', zone: 21, ...NEW_HAVEN,
    kinds: ['museum', 'town'], months: ALL, monthsLabel: 'All year',
    pitch: "Famous pizza, a free Yale art museum and a campus that looks centuries old.",
    todo: [
      "Get the white clam pizza at Frank Pepe on Wooster Street, and expect a line.",
      "See the Yale University Art Gallery for free.",
      "Walk through Yale's Old Campus.",
    ],
    notes: { winter: 'A full day indoors if you want one.' },
    walk: 'About 25 minutes to the gallery.',
    venue: {
      name: 'The gallery', week: [h(11, 17), null, h(10, 17), h(10, 17), h(10, 17), h(10, 17), h(11, 17)],
      seasonal: [{ day: 4, months: [9, 10, 11, 12, 1, 2, 3, 4, 5, 6], hours: h(10, 20) }],
      except: {
        '01-01': { name: "New Year's Day", hours: null },
        '06-19': { name: 'Juneteenth', hours: null },
        '07-04': { name: 'Independence Day', hours: null },
        thanksgiving: { name: 'Thanksgiving Day', hours: null },
        '12-24': { name: 'Christmas Eve', hours: null },
        '12-25': { name: 'Christmas Day', hours: null },
        '2026-12-31': { name: "New Year's Eve", hours: h(10, 17) },
        '2027-01-07': { name: 'January 7', hours: h(10, 17) },
        '2027-01-14': { name: 'January 14', hours: h(10, 17) },
      },
      source: 'https://artgallery.yale.edu/visit', checked: '2026-12-24',
    },
    link: { label: 'Yale University Art Gallery', url: 'https://artgallery.yale.edu/visit' },
  },
  {
    id: 'long-beach', name: 'Long Beach', railroad: 'lirr', stopId: '113', zone: 7, line: 'Long Beach Branch', routes: ['6'], color: '#C8480B',
    kinds: ['water'], months: [6, 7, 8, 9], monthsLabel: 'June to September',
    pitch: "An ocean beach with a boardwalk about two miles long, a short walk from the train.",
    todo: [
      "Walk or bike the boardwalk.",
      "Swim, or take a surf lesson in season.",
      "Eat from the food trucks by the boardwalk in summer.",
    ],
    notes: {
      summer: 'You need a beach pass to go on the sand.',
      fall: 'Lifeguard season ends in early September. The boardwalk stays open.',
      winter: 'Boardwalk only, and it gets windy.',
    },
    walk: 'About 10 minutes to the boardwalk.',
    link: { label: 'Long Beach passes and hours', url: 'https://www.longbeachny.gov/beach' },
  },
  {
    id: 'oyster-bay', name: 'Oyster Bay', railroad: 'lirr', stopId: '154', zone: 7, line: 'Oyster Bay Branch', routes: ['3'], color: '#00843D',
    kinds: ['town', 'water'], months: [4, 5, 6, 7, 8, 9, 10, 11], monthsLabel: 'April to November',
    pitch: "Theodore Roosevelt's hometown, with a harbor park beside the station and a small downtown.",
    todo: [
      "Walk along the harbor in the waterfront park.",
      "Take a taxi to Sagamore Hill, Roosevelt's home, about 3 miles away.",
      "Browse the shops downtown.",
    ],
    notes: { summer: 'The town beach is for residents. The rest of the park is open to everyone.' },
    walk: 'The waterfront park is next to the station.',
    link: { label: 'Oyster Bay guide', url: 'https://away.mta.info/articles/have-you-been-guide-oyster-bay-long-island' },
  },
  {
    id: 'greenport', name: 'Greenport', railroad: 'lirr', stopId: '73', zone: 14, line: 'Greenport Branch', routes: ['13', '4'], color: '#A626AA',
    kinds: ['town', 'water'], months: [5, 6, 7, 8, 9, 10], monthsLabel: 'May to October',
    pitch: "A working harbor with oysters, fishing boats and a 1920s carousel you can ride.",
    todo: [
      "Eat local oysters by the harbor.",
      "Ride the antique carousel in Mitchell Park.",
      "Take the ferry to Shelter Island. It leaves from beside the station.",
    ],
    notes: { winter: 'Many places keep short hours, so call ahead.' },
    walk: 'The ferry and harbor are next to the station.',
    link: { label: 'Greenport Village', url: 'https://greenportvillage.com' },
  },
  {
    id: 'montauk', name: 'Montauk', railroad: 'lirr', stopId: '141', zone: 14, line: 'Montauk Branch', routes: ['5'], color: '#006983',
    kinds: ['water', 'outdoors', 'town'], months: [5, 6, 7, 8, 9, 10], monthsLabel: 'May to October',
    pitch: "The end of Long Island, with miles of ocean beach. It's a long ride, so leave early.",
    todo: [
      "Spend the afternoon on the ocean beach.",
      "Walk into the village for lunch.",
      "Take a taxi to the Montauk lighthouse, which is several miles from the station.",
    ],
    notes: {
      summer: 'Very doable, but you spend much of the day on the train.',
      winter: 'Quiet, cold, and mostly closed.',
    },
    walk: 'About 30 minutes to Kirk Park Beach.',
    link: { label: 'Montauk by train', url: 'https://away.mta.info/articles/have-you-been-guide-montauk-long-island-getaway/' },
  },
  {
    id: 'princeton', name: 'Princeton', stopId: '124', zone: 0, railroad: 'njt', line: 'Northeast Corridor', routes: ['10', '15'], color: '#DD3439',
    kinds: ['museum', 'town'], months: ALL, monthsLabel: 'All year',
    pitch: "An ivy-covered campus to wander, a free art museum in a new building, and a downtown with a great record store.",
    todo: [
      "Walk through campus to Nassau Hall, the oldest building there.",
      "See the Princeton University Art Museum for free.",
      "Dig through the vinyl at Princeton Record Exchange.",
      "Stop in Palmer Square for ice cream.",
    ],
    notes: { winter: 'The museum makes it a good cold-day trip.' },
    walk: 'About 10 minutes to the museum.',
    venue: {
      name: 'The museum', week: [h(12, 17), h(10, 17), h(10, 17), h(10, 17), h(10, 20), h(10, 20), h(10, 17)],
      except: {
        '01-01': { name: "New Year's Day", hours: null },
        '07-04': { name: 'Independence Day', hours: null },
        thanksgiving: { name: 'Thanksgiving Day', hours: null },
        '12-25': { name: 'Christmas Day', hours: null },
        '2026-12-24': { name: 'Christmas Eve', hours: h(10, 16) },
        '2026-12-31': { name: "New Year's Eve", hours: h(10, 16) },
      },
      source: 'https://artmuseum.princeton.edu/visit', checked: '2026-12-24',
    },
    link: { label: 'Princeton University Art Museum', url: 'https://artmuseum.princeton.edu/visit' },
  },
  {
    id: 'red-bank', name: 'Red Bank', stopId: '130', zone: 18, ...COAST,
    kinds: ['town'], months: ALL, monthsLabel: 'All year',
    pitch: "A river town with a lively main street of shops and restaurants, and live music at night.",
    todo: [
      "Shop and eat along Broad Street.",
      "Go antiquing.",
      "See a concert at the Count Basie Center for the Arts.",
    ],
    notes: { winter: 'Most of it is indoors, and the train is direct.' },
    walk: 'About 15 minutes to Broad Street.',
    link: { label: 'Red Bank guide', url: 'https://www.redbank.org' },
  },
  {
    id: 'asbury-park', name: 'Asbury Park', stopId: '8', zone: 21, ...COAST,
    kinds: ['water', 'town'], months: [5, 6, 7, 8, 9, 10], monthsLabel: 'May to October',
    pitch: "An ocean beach, a boardwalk with a pinball arcade, and a town known for live music.",
    todo: [
      "Play old pinball machines at the Silverball Retro Arcade.",
      "Swim, or walk the boardwalk.",
      "See a band at the Stone Pony.",
    ],
    notes: { summer: 'You need a beach pass to go on the sand.', winter: 'Too cold for the beach, but you can walk the boardwalk.' },
    walk: 'About 15 minutes to the boardwalk.',
    link: { label: 'NJ Transit shore guide', url: 'https://www.njtransit.com/shore' },
  },
  {
    id: 'point-pleasant-beach', name: 'Point Pleasant Beach', stopId: '122', zone: 23, ...COAST,
    kinds: ['water'], months: [5, 6, 7, 8, 9], monthsLabel: 'May to September',
    pitch: "A classic Jersey boardwalk with rides, an aquarium and an ocean beach.",
    todo: [
      "Go on the boardwalk rides in summer.",
      "Visit Jenkinson's Aquarium.",
      "Swim in the ocean.",
    ],
    notes: { winter: 'Too cold for the beach. Check what is open on the boardwalk.' },
    walk: 'About 10 to 15 minutes to the boardwalk.',
    link: { label: 'NJ Transit shore guide', url: 'https://www.njtransit.com/shore' },
  },
  {
    id: 'coney-island', name: 'Coney Island', stopId: 'D43', ...SUBWAY, line: 'D, F, N or Q train', color: '#B8500A',
    subway: { terminal: 'herald', from: ['D17', 'R17'], to: 'D43' },
    kinds: ['water'], months: [4, 5, 6, 7, 8, 9, 10], monthsLabel: 'April to October',
    pitch: "A free ocean beach and a long boardwalk, with a wooden roller coaster and a giant Ferris wheel beside it.",
    todo: [
      "Ride the Cyclone, a wooden roller coaster from 1927, and the Wonder Wheel.",
      "Walk the boardwalk, and swim in summer.",
      "Eat a hot dog at the original Nathan's Famous.",
      "See the sharks at the New York Aquarium.",
    ],
    notes: {
      spring: 'The rides usually open on weekends from around Palm Sunday.',
      summer: 'The beach is free. Lifeguards work 10:00 AM to 6:00 PM from Memorial Day weekend to mid-September.',
      fall: 'The rides run on a shorter schedule and close around Halloween.',
      winter: 'The rides are closed. The aquarium and the boardwalk are open.',
    },
    walk: 'About 5 minutes to the boardwalk.',
    link: { label: 'Luna Park hours and tickets', url: 'https://www.lunaparknyc.com' },
  },
  {
    id: 'rockaway-beach', name: 'Rockaway Beach', stopId: 'H13', ...SUBWAY, line: 'A train and shuttle', color: '#2850AD',
    subway: { terminal: 'penn', from: ['A28'], to: 'H13', change: 'H04' },
    kinds: ['water'], months: [6, 7, 8, 9], monthsLabel: 'June to September',
    pitch: "An ocean beach with a wide boardwalk and real surf, for the price of a subway ride.",
    todo: [
      "Swim, or lie on miles of free beach.",
      "Watch the surfers, whose beach starts around Beach 92nd Street.",
      "Walk or bike the boardwalk.",
    ],
    notes: {
      summer: 'The beach is free. Lifeguards work 10:00 AM to 6:00 PM from Memorial Day weekend to mid-September.',
      fall: 'Swimming ends in mid-September. The boardwalk stays open.',
      winter: 'Boardwalk only, and it gets windy.',
    },
    walk: 'About 5 minutes to the boardwalk from Beach 98 St.',
    link: { label: 'Rockaway Beach and Boardwalk', url: 'https://www.nycgovparks.org/parks/rockaway-beach-and-boardwalk' },
  },
  {
    id: 'cloisters', name: 'The Cloisters', stopId: 'A05', ...SUBWAY, line: 'A train', color: '#2850AD',
    subway: { terminal: 'penn', from: ['A28'], to: 'A05' },
    kinds: ['museum', 'outdoors'], months: ALL, monthsLabel: 'All year',
    pitch: "A museum of medieval art built from pieces of real monasteries, on a hill above the Hudson.",
    todo: [
      "See the Unicorn Tapestries.",
      "Sit in the cloister gardens.",
      "Walk through Fort Tryon Park for the river views.",
    ],
    notes: {
      winter: 'The museum is indoors, and the bare trees open up the river view.',
      spring: 'The Heather Garden in Fort Tryon Park is in bloom.',
      fall: 'A good place to see the leaves without leaving the city.',
    },
    walk: 'About 10 minutes through Fort Tryon Park from 190 St.',
    venue: {
      name: 'The museum', week: [h(10, 17), h(10, 17), h(10, 17), null, h(10, 17), h(10, 17), h(10, 17)],
      except: {
        '01-01': { name: "New Year's Day", hours: null },
        thanksgiving: { name: 'Thanksgiving Day', hours: null },
        '12-25': { name: 'Christmas Day', hours: null },
        '2027-05-03': { name: 'the first Monday in May', hours: null },
      },
      source: 'https://www.metmuseum.org/plan-your-visit/met-cloisters', checked: '2026-12-25',
    },
    link: { label: 'The Met Cloisters', url: 'https://www.metmuseum.org/plan-your-visit/met-cloisters' },
  },
  {
    id: 'flushing', name: 'Flushing', stopId: '701', ...SUBWAY, line: '7 train', color: '#9A2A90',
    subway: { terminal: 'gct', from: ['723'], to: '701' },
    kinds: ['town'], months: ALL, monthsLabel: 'All year',
    pitch: "One of the city's biggest Chinatowns, with dumplings, noodles and bakeries in every direction.",
    todo: [
      "Eat your way around the food court under New World Mall.",
      "Try a few dumpling shops along Main Street and share plates.",
      "Walk to the Queens Botanical Garden, about 15 minutes down Main Street.",
    ],
    notes: { winter: 'Lunar New Year, in late January or February, is the liveliest time to go.' },
    walk: 'You come up right on Main Street.',
    link: { label: "The MTA's Flushing food guide", url: 'https://away.mta.info/articles/flushing-queens-nyc-chinatown-food-guide/' },
  },
  {
    id: 'brooklyn-museum', name: 'Brooklyn Museum', stopId: '238', ...SUBWAY, line: '2 or 3 train', color: '#D6002F',
    subway: { terminal: 'penn', from: ['128'], to: '238' },
    kinds: ['museum', 'outdoors'], months: ALL, monthsLabel: 'All year',
    pitch: "A grand art museum with the Brooklyn Botanic Garden and Prospect Park right behind it.",
    todo: [
      "See the ancient Egyptian collection and The Dinner Party.",
      "Walk through the Brooklyn Botanic Garden next door.",
      "Cross into Prospect Park for the Long Meadow.",
    ],
    notes: { winter: 'The museum makes it a good cold-day trip.', spring: 'Cherry blossoms usually peak at the garden in late April.' },
    walk: 'The station is at the front door.',
    venue: {
      name: 'The museum', week: [h(11, 18), null, null, h(11, 18), h(11, 18), h(11, 18), h(11, 18)],
      except: {
        '01-01': { name: "New Year's Day", hours: null },
        thanksgiving: { name: 'Thanksgiving Day', hours: null },
        '12-25': { name: 'Christmas Day', hours: null },
      },
      source: 'https://www.brooklynmuseum.org/visit/faqs', checked: '2026-12-25',
    },
    link: { label: 'Brooklyn Museum', url: 'https://www.brooklynmuseum.org' },
  },
  {
    id: 'rockaway-ferry', name: 'Rockaway by ferry', stopId: '88', ...FERRY, line: 'Rockaway route', color: '#4E008E',
    kinds: ['water'], months: [5, 6, 7, 8, 9, 10], monthsLabel: 'May to October',
    pitch: "An hour on the water, past the Statue of Liberty and under the Verrazzano, with an ocean beach at the end.",
    todo: [
      "Sit on the top deck for the harbor and the bridge.",
      "Swim, or walk the boardwalk.",
      "Watch the surfers, whose beach starts around Beach 92nd Street.",
    ],
    notes: {
      summer: 'Lines for the boat can be long on hot weekends, so get to the pier early. The beach is free.',
      fall: 'Swimming ends in mid-September. The boardwalk stays open.',
      winter: 'The ride is the reason to go. It gets windy on deck and on the boardwalk.',
    },
    walk: 'About 10 minutes across the peninsula to the ocean, from the landing at Beach 108th Street.',
    link: { label: 'Rockaway route and alerts', url: 'https://www.ferry.nyc/routes-and-schedules/rockaway-soundview/' },
  },
  {
    id: 'governors-island', name: 'Governors Island', stopId: '65', ...FERRY, line: 'South Brooklyn route', color: '#8A6500',
    kinds: ['outdoors', 'water'], months: [4, 5, 6, 7, 8, 9, 10], monthsLabel: 'April to October',
    pitch: "A car-free island in the harbor, with old forts, big lawns and hills that look out at the Statue of Liberty.",
    todo: [
      "Climb Outlook Hill for the harbor view.",
      "Walk or bike the loop around the shore.",
      "See Fort Jay and Castle Williams.",
    ],
    notes: {
      summer: 'The island stays open later than in the rest of the year.',
      winter: 'The island is open, but quiet, and fewer places sell food.',
    },
    walk: 'The boat lands on the island.',
    // Later in summer, but those hours for 2027 aren't confirmed.
    venue: {
      name: 'The island', week: Array.from({ length: 7 }, () => h(7, 18)), varies: true,
      source: 'https://www.govisland.com/plan-your-visit', checked: '2026-12-26',
    },
    link: { label: 'Plan a visit to Governors Island', url: 'https://www.govisland.com/plan-your-visit' },
  },
  {
    id: 'red-hook', name: 'Red Hook', stopId: '24', ...FERRY, line: 'South Brooklyn route', color: '#8A6500',
    kinds: ['town', 'water'], months: ALL, monthsLabel: 'All year',
    pitch: "Cobblestone streets and brick warehouses on the Brooklyn waterfront, with places to eat and a pier facing the Statue of Liberty.",
    todo: [
      "See the Statue of Liberty from Louis Valentino Jr. Pier.",
      "Eat and browse along Van Brunt Street.",
      "Look around the old brick warehouses by the water.",
    ],
    notes: { winter: 'Check hours before you go. Some places close early in the week.' },
    walk: 'About 10 minutes to Van Brunt Street from the landing at Atlantic Basin.',
    link: { label: 'South Brooklyn route and alerts', url: 'https://www.ferry.nyc/routes-and-schedules/south-brooklyn/' },
  },
  {
    id: 'ocean-beach', name: 'Ocean Beach, Fire Island', railroad: 'lirr', stopId: '26', zone: 10, line: 'Montauk Branch and ferry', routes: ['5', '1'], color: '#1F6FB2',
    boat: FIRE_ISLAND,
    kinds: ['water', 'town'], months: [6, 7, 8], monthsLabel: 'June to August',
    pitch: "A car-free village on a barrier island, with the ocean on one side and the bay on the other. You take a train, then a boat.",
    todo: [
      "Spend the day on the ocean beach.",
      "Have lunch near the dock.",
      "Walk to the next villages along the sand.",
    ],
    notes: {
      summer: 'Boats run from early morning until late at night, and fill up on weekends.',
      winter: 'A few boats run each day, and most of the village is closed.',
    },
    walk: 'At Bay Shore, the ferry is about a mile south of the train: 20 minutes on foot, or a short taxi ride. Taxis meet the trains. On the island, the ocean is a few blocks from the dock.',
    link: { label: 'Fire Island Ferries schedule and tickets', url: 'https://fireislandferries.com/schedules/ocean-beach/' },
  },
];
