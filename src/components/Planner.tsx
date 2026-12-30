import { useEffect, useMemo, useRef, useState } from 'react';
import { boatsOn, withBoat } from '../lib/boats.ts';
import { PLACES, titleOf, type Kind, type Place } from '../lib/places.ts';
import { MONTHS, WEEKDAYS, addDays, daysIn, holiday, longDate, monthOf, seasonOf, suggestDay, toIso, weekday } from '../lib/dates.ts';
import { fareFor } from '../lib/fares.ts';
import { photoSet, photoUrl } from '../lib/photos.ts';
import { ALL_RAILROADS, hasLive, LIVE_RAILROADS, RAILROADS } from '../lib/railroads.ts';
import { bestThisMonth, bestTrip, clock, dueOut, duration, everyMinutes, hoursNote, money, ride, statusOf, TERMINALS, usable, type Trip } from '../lib/trips.ts';
import type { Alert, DayFile, Railroad, ScheduleDay } from '../lib/types.ts';
import { startAnalytics, viewed } from './analytics.ts';
import { ButtonRow } from './ButtonRow.tsx';
import { LineKey } from './LineKey.tsx';
import { LiveLine } from './LiveLine.tsx';
import { NearEnd } from './NearEnd.tsx';
import { dateFrom, firstDate, lastDate, months, opened } from './request.ts';
import { load, loadEarly } from './schedules.ts';
import { Strip } from './Strip.tsx';
import { TrainLoader } from './TrainLoader.tsx';
import { TripPage } from './TripPage.tsx';
import { useLive, useNow } from './useLive.ts';

type Looking = Kind | 'any' | 'subway' | 'ferry';
const KINDS: [Looking, string][] = [['any', 'Anything'], ['town', 'Towns'], ['water', 'Water'], ['outdoors', 'Outdoors'], ['museum', 'Museums'], ['subway', 'Subway trips'], ['ferry', 'Ferry trips']];
const SORTS = { best: 'Best this month', stay: 'Most usable time', ride: 'Shortest ride', price: 'Lowest fare' } as const;
/** How many trips to show at first, and to add each time someone nears the end of the list. */
const BATCH = 6;
const RIDES = [0, 60, 90, 120, 180];
const range = (from: number, to: number, step: number) => Array.from({ length: (to - from) / step + 1 }, (_, i) => from + i * step);
const AFTER = range(360, 720, 30);
const BY = range(960, 1500, 30);
/** A time without its zeros, like 8 AM. */
const hour = (t: number) => clock(t).replace(':00', '');

interface Search {
  date: string;
  after: number;
  by: number;
  max: number;
  kind: Looking;
  sort: keyof typeof SORTS;
  all: boolean;
  to: string;
  out: string;
  back: string;
}

const defaults: Search = { date: firstDate, after: 480, by: 1260, max: 0, kind: 'any', sort: 'best', all: false, to: '', out: '', back: '' };

function read(): Search {
  const q = new URLSearchParams(location.search);
  const number = (name: string, allowed: number[], fallback: number) => (q.has(name) && allowed.includes(+q.get(name)!) ? +q.get(name)! : fallback);
  const kind = q.get('kind') as Looking;
  const sort = (q.get('sort') ?? '') as Search['sort'];
  return {
    date: dateFrom(q),
    after: number('after', AFTER, defaults.after),
    by: number('by', BY, defaults.by),
    max: number('max', RIDES, 0),
    kind: KINDS.some(([k]) => k === kind) ? kind : 'any',
    sort: Object.hasOwn(SORTS, sort) ? sort : defaults.sort,
    all: q.get('all') === 'true',
    to: PLACES.some((p) => p.id === q.get('to')) ? q.get('to')! : '',
    out: q.get('out') ?? '',
    back: q.get('back') ?? '',
  };
}

function write(search: Search, push: boolean) {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (key === 'date' || value !== defaults[key as keyof Search]) q.set(key, String(value));
  }
  history[push ? 'pushState' : 'replaceState'](null, '', `?${q}`);
}

export interface Service {
  date: string;
  sample: boolean;
  trains: DayFile;
  live?: boolean;
  alerts?: Alert[];
}
const NONE: Railroad[] = [];
const byBoat = (p: Place) => p.railroad === 'ferry' || !!p.boat;
interface Loaded {
  for: string;
  /** When the oldest of the schedules was last confirmed. */
  checked: number;
  /** Railroads whose schedules didn't load. The rest are still worth showing. */
  missing: Railroad[];
  service: Partial<Record<Railroad, Service>>;
}

startAnalytics();

export default function Planner() {
  const [search, setSearch] = useState(read);
  const now = useNow();
  const [loaded, setLoaded] = useState<Loaded>();
  /** The open trip's own railroad, so its page doesn't wait for the others. */
  const [own, setOwn] = useState<{ for: string; railroad: Railroad; day: ScheduleDay }>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [count, setCount] = useState(BATCH);
  /** Phones keep the filters folded until someone asks for them. */
  const [filtering, setFiltering] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const openedRow = useRef('');

  const { date } = search;
  const today = date === now.date;
  const live = useLive(date, now.date);
  const month = monthOf(date);
  const season = seasonOf(month);
  const place = PLACES.find((p) => p.id === search.to);
  const early = own?.for === date && own.railroad === place?.railroad ? own : undefined;
  const shown = !!loaded || !!early;

  const change = (next: Partial<Search>, push = false) => {
    const merged = { ...search, ...next };
    write(merged, push);
    if (!search.to && !next.to) viewed('/planned');
    setSearch(merged);
  };

  useEffect(() => {
    const back = () => setSearch(read());
    addEventListener('popstate', back);
    return () => removeEventListener('popstate', back);
  }, []);

  useEffect(() => { document.documentElement.dataset.season = season; }, [season]);
  useEffect(() => { document.documentElement.dataset.view = place ? 'place' : 'list'; }, [place]);
  useEffect(() => { if (place) viewed(`/trip/${place.id}`); }, [place]);
  useEffect(() => { document.title = place ? `${titleOf(place)} | Day Return` : 'Day Return: day trips from New York by train and ferry'; }, [place]);
  useEffect(() => {
    // Coming back from a trip returns keyboard users to the row they opened.
    if (search.to) { openedRow.current = search.to; scrollTo(0, 0); heading.current?.focus(); }
    else if (openedRow.current) {
      const row = document.getElementById(`row-${openedRow.current}`);
      if (row) { row.focus(); openedRow.current = ''; }
    }
  }, [search.to, shown]);

  useEffect(() => {
    let current = true;
    setFailed(false);
    (async () => {
      const results = await Promise.allSettled(ALL_RAILROADS.map((railroad) => load(railroad, date)));
      const days = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
      if (!days.length) throw new Error('No schedules loaded');
      if (!current) return;
      setLoaded({ for: date, checked: Math.min(...days.map((d) => d.checked)), missing: ALL_RAILROADS.filter((_, i) => results[i]!.status === 'rejected'),
        service: Object.fromEntries(results.flatMap((r, i) => (r.status === 'fulfilled' ? [[ALL_RAILROADS[i]!, r.value]] : []))) });
    })().catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [date, attempt]);

  useEffect(() => {
    const railroad = place?.railroad;
    if (!railroad) return;
    let current = true;
    // The effect above shares this request, and reports it if it fails.
    load(railroad, date).then((day) => { if (current) setOwn({ for: date, railroad, day }); }, () => {});
    return () => { current = false; };
  }, [place?.railroad, date, attempt]);

  // The footer is part of the static page, so the date is filled in once it's known.
  useEffect(() => {
    const updated = document.getElementById('updated');
    if (updated && loaded) updated.textContent = `, last checked ${new Date(loaded.checked).toLocaleDateString('en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' })}`;
  }, [loaded]);

  const ready = loaded?.for === date;
  const missing = (ready && loaded.missing) || NONE;
  const service = useMemo(() => {
    const result: Loaded['service'] = { ...loaded?.service, ...(early ? { [early.railroad]: early.day } : {}) };
    for (const railroad of LIVE_RAILROADS) {
      const day = ready || early?.railroad === railroad ? live[railroad]?.day : undefined;
      if (day) result[railroad] = { date, sample: false, trains: day.places, live: true, alerts: day.alerts };
    }
    // The railroad's trains stop at the dock, so add the boats.
    for (const p of PLACES) {
      const day = p.boat && result[p.railroad];
      if (day?.trains[p.id]) result[p.railroad] = { ...day, trains: { ...day.trains, [p.id]: withBoat(day.trains[p.id]!, p.boat!, p.name.split(',')[0]!, date) } };
    }
    return result;
  }, [loaded, early, live, ready, date]);
  // Trains that have already left today are no use to anyone.
  const after = today ? Math.max(search.after, now.minutes) : search.after;

  const { trips, later, unfit, stopped } = useMemo(() => {
    const trips: Trip[] = [];
    const later: typeof PLACES = [];
    const unfit: typeof PLACES = [];
    const stopped: typeof PLACES = [];
    for (const p of PLACES) {
      if (search.kind !== 'any' && !(search.kind === 'subway' ? p.subway : search.kind === 'ferry' ? byBoat(p) : p.kinds.includes(search.kind))) continue;
      if (missing.includes(p.railroad)) continue;
      if (!search.all && !p.months.includes(month)) { later.push(p); continue; }
      const trains = service[p.railroad]?.trains[p.id];
      const trip = trains && bestTrip(p, trains, after, search.by);
      if (!trip && trains?.out.some((j) => j.depart >= after && j.problem?.kind === 'suspended')) stopped.push(p);
      else if (!trip || (search.max && ride(trip.out) > search.max)) unfit.push(p);
      else trips.push(trip);
    }
    const price = (t: Trip) => fareFor(t.place, date, t.out, t.back).total;
    const orders: Record<Search['sort'], (a: Trip, b: Trip) => number> = {
      best: bestThisMonth(date),
      stay: (a, b) => usable(b, date) - usable(a, date),
      ride: (a, b) => ride(a.out) - ride(b.out),
      price: (a, b) => price(a) - price(b),
    };
    trips.sort((a, b) => orders[search.sort](a, b) || ride(a.out) - ride(b.out));
    return { trips, later, unfit, stopped };
  }, [service, search, after, month, date, missing]);

  // Keeps the open trip's row in the list, so closing the trip can return to it.
  const openRow = trips.findIndex((t) => t.place.id === search.to);
  useEffect(() => { setCount((c) => Math.max(c, openRow + 1)); }, [openRow]);

  const special = holiday(date);
  const oldCopy = loaded && Date.now() - loaded.checked > 4 * 86_400_000;
  const isSample = (p: Place) => !!service[p.railroad]?.sample || !!(p.boat && boatsOn(p.boat, date)?.sample);
  const sampled = trips.filter((t) => isSample(t.place)).length;
  const notLive = ALL_RAILROADS.filter((r) => !hasLive(r) && trips.some((t) => t.place.railroad === r));
  const mixed = sampled > 0 && sampled < trips.length;

  if (!early && (failed || (place && missing.includes(place.railroad)))) {
    return (
      <div className="message" role="alert">
        <h1>The train times didn't load</h1>
        <p>Check your connection and try again.</p>
        <button className="button" onClick={() => setAttempt(attempt + 1)}>Try again</button>
      </div>
    );
  }

  if (place) {
    return (
      <TripPage
        key={place.id} heading={heading} place={place} date={date} now={now.minutes} after={after} by={search.by}
        service={ready || early ? service[place.railroad] : undefined} loading={!ready && !early} today={today} live={live[place.railroad]} out={search.out} back={search.back}
        choose={(out, back) => { change({ out, back }); viewed('/times'); }}
        previous={date > now.date ? () => change({ date: addDays(date, -1), out: '', back: '' }) : undefined}
        next={date < lastDate ? () => change({ date: addDays(date, 1), out: '', back: '' }) : undefined}
        close={() => change({ to: '', out: '', back: '' }, true)}
      />
    );
  }

  const chosen = months.find((m) => m.month === month)!;
  const days = range(chosen === months[0] ? +opened.date.slice(8) : 1, daysIn(chosen.year, month), 1).map((d) => toIso(chosen.year, month, d));
  // Today's chart starts at this hour, since earlier trains are gone.
  const start = today ? Math.min(Math.max(search.after, Math.floor(now.minutes / 60) * 60), search.by - 60) : search.after;
  const narrowed = (['after', 'by', 'max', 'kind'] as const).some((k) => search[k] !== defaults[k]);
  /** Whether clearing the limits could turn up more trips. */
  const limited = (!today && search.after > AFTER[0]!) || search.by < BY.at(-1)! || search.max > 0 || search.kind !== 'any';
  /** Places left out of the list, which can still be opened. They share the rows' ids, so closing one returns to it. */
  const others = (places: Place[], detail?: (p: Place) => string) => (
    <ul className="others">
      {places.map((p) => <li key={p.id}><button id={`row-${p.id}`} className="link" onClick={() => change({ to: p.id }, true)}>{p.name}</button>{detail && <span>{detail(p)}</span>}</li>)}
    </ul>
  );
  const ticks = range(Math.ceil(start / 60) * 60, Math.floor(search.by / 60) * 60, 60);

  return (
    <>
      <section className="search" aria-label="Plan your day">
        <h1>Day trips from New York by train and ferry</h1>
        <ButtonRow label="Month" className="months" selected={months.indexOf(chosen)} items={months.map((m) => ({
          key: `${m.year}-${m.month}`, label: `${MONTHS[m.month - 1]} ${m.year}`, content: MONTHS[m.month - 1]!.slice(0, 3), season: seasonOf(m.month),
          pick: () => change({ date: suggestDay(m.year, m.month, now) }), soon: () => loadEarly(suggestDay(m.year, m.month, now)),
        }))} />
        <ButtonRow label="Day" className="days" selected={days.indexOf(date)} items={days.map((iso) => {
          const day = weekday(iso);
          return {
            key: iso, label: longDate(iso), content: <><span>{WEEKDAYS[day]!.slice(0, 2)}</span>{+iso.slice(8)}</>, className: day === 0 || day === 6 ? 'weekend' : undefined,
            pick: () => change({ date: iso }), soon: () => loadEarly(iso),
          };
        })} />
        <button type="button" className="filters-toggle" aria-expanded={filtering} aria-controls="filters" onClick={() => setFiltering(!filtering)}>
          <span>{hour(search.after)} to {hour(search.by)} · {search.max ? `Up to ${duration(search.max)}` : 'Any ride'} · {KINDS.find(([k]) => k === search.kind)![1]}</span>
          <strong>{filtering ? 'Done' : 'Change'}</strong>
        </button>
        <div className="filters" id="filters" data-open={filtering || undefined}>
          <label>Leave after
            <select value={search.after} onChange={(e) => change({ after: +e.target.value })}>{AFTER.map((t) => <option key={t} value={t}>{clock(t)}</option>)}</select>
          </label>
          <label>Home by
            <select value={search.by} onChange={(e) => change({ by: +e.target.value })}>{BY.map((t) => <option key={t} value={t}>{clock(t)}</option>)}</select>
          </label>
          <label>Longest ride
            <select value={search.max} onChange={(e) => change({ max: +e.target.value })}>{RIDES.map((t) => <option key={t} value={t}>{t ? duration(t) : 'Any length'}</option>)}</select>
          </label>
          <label>Looking for
            <select value={search.kind} onChange={(e) => change({ kind: e.target.value as Search['kind'] })}>{KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
          </label>
        </div>
      </section>

      <section className="results" id="trips" tabIndex={-1} aria-label="Trips" aria-busy={!ready}>
        <div className="results-head">
          <div>
            <h2>{longDate(date)}</h2>
            <div className="count"><p role="status">{!ready ? <><span className="sr">Loading trains</span>&nbsp;</> : `${trips.length} ${trips.length === 1 ? 'trip fits' : 'trips fit'} your day`}</p>
              {narrowed && <button className="link" onClick={() => change({ after: defaults.after, by: defaults.by, max: defaults.max, kind: defaults.kind })}>Reset filters</button>}
            </div>
          </div>
          <label><span>Sort by</span>
            <select value={search.sort} onChange={(e) => change({ sort: e.target.value as Search['sort'] })}>{Object.entries(SORTS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
          </label>
        </div>
        {today && <LiveLine live={live} railroads={LIVE_RAILROADS} />}
        {today && notLive.length > 0 && <p className="notice">Trips marked "Scheduled" are on {notLive.map((r) => RAILROADS[r].name).join(' and ')}, and don't show delays or cancellations. Check {notLive.map((r) => RAILROADS[r].app).join(' and ')} before you leave.</p>}
        {missing.length > 0 && <p className="notice">Times for {missing.map((r) => RAILROADS[r].name).join(' and ')} didn't load, so those places aren't listed. <button className="link" onClick={() => setAttempt(attempt + 1)}>Try again</button></p>}
        {oldCopy && !today && <p className="notice">These schedules haven't been updated in a few days, so recent changes may be missing. Check the railroad's app before you go.</p>}
        {special && <p className="notice">It's {special}. Metro-North and LIRR fares are off-peak all day, but check that places are open.</p>}
        {ready && sampled > 0 && <p className="notice"><strong>Sample times.</strong> {mixed ? `The ${MONTHS[month - 1]} timetable isn't out for every line. Trips marked "Sample" use an earlier timetable instead.` : `The timetable for this day isn't out yet, so these trips use an earlier one.`}</p>}

        {!ready && <TrainLoader announced />}
        {ready && trips.length > 0 && (
          <>
            {trips.some((t) => t.place.venue) && <p className="key"><i aria-hidden="true" />Main attraction closed</p>}
            <div className="axis" aria-hidden="true">
              <div>{ticks.map((t) => <span key={t} style={{ left: `${((t - start) / (search.by - start)) * 100}%` }}>{clock(t).replace(':00', '').replace(' AM', 'a').replace(' PM', 'p')}</span>)}</div>
            </div>
            <ol className="trips">
              {trips.slice(0, count).map((t, i) => {
                const hours = hoursNote(t, date);
                const troubles = ([['out', t.out], ['home', t.back]] as const).flatMap(([way, j]) => {
                  const status = statusOf(j);
                  return status?.bad ? [`${clock(dueOut(j))} ${way}: ${status.text}`] : [];
                });
                return (
                  <li key={t.place.id}>
                    <button id={`row-${t.place.id}`} className="trip" onClick={() => change({ to: t.place.id }, true)}>
                      <img className="trip-photo" src={photoUrl(t.place.id, 320)} srcSet={photoSet(t.place.id)} sizes="(max-width: 47.99rem) 5.5rem, 9rem" width={320} height={213} alt="" loading={i < 3 ? 'eager' : 'lazy'} />
                      <span className="trip-name">
                        <strong>{t.place.name}</strong>
                        <span>{t.place.line}</span>
                        <span>From {TERMINALS[t.out.terminal]}</span>
                        <span>{duration(ride(t.out))} ride{t.out.legs.length > 1 && `, ${t.out.legs.length - 1} ${t.out.legs.length === 2 ? 'change' : 'changes'}`}{t.place.subway && `, every ${everyMinutes(service.subway!.trains[t.place.id]!.out, t.out.depart) ?? 'few'} min`}</span>
                      </span>
                      <Strip trip={t} date={date} from={start} to={search.by} />
                      <span className="trip-price"><strong>{money(fareFor(t.place, date, t.out, t.back).total)}</strong><span>round trip</span></span>
                      <span className="trip-note">
                        {troubles.length > 0 && <strong className="late">{troubles.join('. ')}</strong>}
                        {mixed && isSample(t.place) && <em>Sample</em>}
                        {today && !hasLive(t.place.railroad) && <em>Scheduled</em>}
                        {t.place.pitch}
                        {hours && <span className="hours">{hours.text}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {count < trips.length && <NearEnd key={count} more={() => setCount(count + BATCH)} />}
            <LineKey trips={trips} />
          </>
        )}
        {ready && trips.length === 0 && (
          <div className="message">
            <h3>{today ? 'No trips left that fit today' : 'No trips fit this day'}</h3>
            <p>{!today ? 'Try leaving earlier, getting home later, or allowing a longer ride.' : limited ? 'Try tomorrow, or a later time home.' : 'Try tomorrow instead.'}</p>
            <div className="actions">
              {today && <button className="button" onClick={() => change({ date: addDays(date, 1) })}>See tomorrow's trips</button>}
              {limited && <button className={today ? 'button quiet' : 'button'} onClick={() => change({ after: AFTER[0]!, by: BY.at(-1)!, max: 0, kind: 'any' })}>Clear the limits</button>}
            </div>
          </div>
        )}
        {ready && (later.length > 0 || unfit.length > 0 || stopped.length > 0 || search.all) && (
          <div className="rest">
            {later.length > 0 && <><h3>Better another month</h3>{others(later, (p) => p.monthsLabel)}</>}
            {(later.length > 0 || search.all) && <button className="link" onClick={() => change({ all: !search.all })}>{search.all ? `Only show places that suit ${MONTHS[month - 1]}` : 'Add them to the list'}</button>}
            {stopped.length > 0 && <><h3>Not running right now</h3><p>Service is suspended.</p>{others(stopped)}</>}
            {unfit.length > 0 && trips.length > 0 && <><h3>{search.max ? "Doesn't fit these times or ride length" : "Doesn't fit these times"}</h3>{others(unfit)}</>}
          </div>
        )}
      </section>
    </>
  );
}
