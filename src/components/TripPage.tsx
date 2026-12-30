import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react';
import { boatsOn } from '../lib/boats.ts';
import { titleOf, type Place } from '../lib/places.ts';
import { MONTHS, addDays, longDate, monthOf, newYorkNow, seasonOf } from '../lib/dates.ts';
import { fareFor } from '../lib/fares.ts';
import { PHOTOS, photoSet, photoUrl } from '../lib/photos.ts';
import { hasLive, RAILROADS } from '../lib/railroads.ts';
import { alertsFor, bestTrip, clock, dueOut, duration, everyMinutes, explain, hoursNote, keyOf, lastBack, money, statusOf, TERMINALS } from '../lib/trips.ts';
import type { Journey } from '../lib/types.ts';
import { SHARED, viewed } from './analytics.ts';
import { LiveLine } from './LiveLine.tsx';
import type { Service } from './Planner.tsx';
import { Strip } from './Strip.tsx';
import { TimePicker } from './TimePicker.tsx';
import { TrainLoader } from './TrainLoader.tsx';
import { TrainList } from './TrainList.tsx';
import type { LiveState } from './useLive.ts';

/** The shortest visit you can pick by hand, in minutes. */
const TURNAROUND = 30;

interface Props {
  heading: RefObject<HTMLHeadingElement | null>;
  place: Place;
  date: string;
  today: boolean;
  now: number;
  after: number;
  by: number;
  service?: Service;
  live?: LiveState[keyof LiveState];
  loading: boolean;
  out: string;
  back: string;
  choose: (out: string, back: string) => void;
  close: () => void;
  /** Move to the day before or after. Missing at either end of the calendar. */
  previous?: () => void;
  next?: () => void;
}

/** Wide enough for the trip and the train lists side by side. Matches the 64rem layout in the CSS. */
const WIDE = matchMedia('(min-width: 64rem)');
const watchWide = (change: () => void) => { WIDE.addEventListener('change', change); return () => WIDE.removeEventListener('change', change); };

export function TripPage({ heading, place, date, today, now, after, by, service, live, loading, out: outKey, back: backKey, choose, close, previous, next: following }: Props) {
  const [shared, setShared] = useState('');
  const wide = useSyncExternalStore(watchWide, () => WIDE.matches);
  // The trip on screen stays put while times change around it, so a cancellation is explained
  // instead of one train quietly turning into another.
  const [pinned, setPinned] = useState({ out: outKey, back: backKey });
  // A new day starts over with its own best trip.
  useEffect(() => { setPinned({ out: outKey, back: backKey }); setShared(''); }, [outKey, backKey, date]);

  const trains = service?.trains[place.id];
  const best = trains && (bestTrip(place, trains, after, by) ?? bestTrip(place, trains, after, 1620));
  const works = (j: Journey) => !j.problem;
  // Only offer trains out that still leave a way home.
  const lastHome = Math.max(0, ...(trains?.back.filter(works).map((j) => j.depart) ?? []));
  const outs = trains?.out.filter((j) => j.depart >= after && j.arrive + TURNAROUND <= lastHome) ?? [];
  const out = trains?.out.find((j) => keyOf(j) === pinned.out) ?? best?.out;
  const returns = out ? trains!.back.filter((j) => j.depart >= Math.max(out.arrive + TURNAROUND, today ? now : 0)) : [];
  const goodReturns = returns.filter(works);
  const back = trains?.back.find((j) => keyOf(j) === pinned.back && out && j.depart >= out.arrive) ?? (out && (lastBack(goodReturns, out.arrive, by) ?? goodReturns.at(-1)));
  useEffect(() => {
    if (out && back && (pinned.out !== keyOf(out) || pinned.back !== keyOf(back))) setPinned({ out: keyOf(out), back: keyOf(back) });
  }, [out && keyOf(out), back && keyOf(back)]);

  const month = monthOf(date);
  const offSeason = !place.months.includes(month);
  const note = place.notes[seasonOf(month)];
  const hours = out && back && hoursNote({ place, out, back }, date);
  const alerts = alertsFor(service?.alerts, place.routes, [out, back].flatMap((j) => j?.legs ?? []));

  const buying = () => viewed(`/tickets/${place.id}`);

  async function share() {
    viewed('/share');
    const url = new URL(location.href);
    url.searchParams.set(SHARED, '1');
    // Name the chosen trains, so the link still shows them if the suggested ones change.
    if (out && back) { url.searchParams.set('out', keyOf(out)); url.searchParams.set('back', keyOf(back)); }
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: titleOf(place), url: url.href });
      else { await navigator.clipboard.writeText(url.href); setShared('Link copied'); }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setShared("Couldn't copy. Use the address bar instead.");
    }
  }

  const photo = PHOTOS[place.id]!;
  const todo = (
    <div className="todo">
      <h2>What to do</h2>
      <ul>{place.todo.map((t) => <li key={t}>{t}</li>)}</ul>
    </div>
  );
  const details = (
    <>
      <dl>
        <div><dt>{place.boat ? 'Getting to the boat' : place.railroad === 'ferry' ? 'From the landing' : 'From the station'}</dt><dd>{place.walk}</dd></div>
        <div><dt>Best time to go</dt><dd>{place.monthsLabel}</dd></div>
        {note && <div><dt>In {MONTHS[month - 1]}</dt><dd>{note}</dd></div>}
      </dl>
      <a href={place.link.url}>{place.link.label}</a>
    </>
  );
  const top = (
    <>
      <button className="link back" onClick={close}>All trips</button>
      <header className="place" style={{ '--line': place.color } as React.CSSProperties}>
        <div className="intro">
          <div className="intro-head">
            <p className="line">{place.line}</p>
            <h1 ref={heading} tabIndex={-1}>{place.name}</h1>
            <p className="pitch">{place.pitch}</p>
          </div>
          <figure>
            <img key={place.id} src={photoUrl(place.id, 640)} srcSet={photoSet(place.id)} sizes="(max-width: 63.99rem) calc(100vw - 2rem), 34rem" width={1280} height={853} alt={photo.alt} fetchPriority="high" />
            <figcaption>Photo: <a href={photo.page}>{photo.by}</a>, <a href={photo.licenseUrl}>{photo.license}</a>, cropped</figcaption>
          </figure>
        </div>
      </header>
      <div className="day">
        <h2 aria-live="polite">{longDate(date)}</h2>
        <div className="day-steps">
          <button className="button quiet" disabled={!previous} onClick={previous}>Previous day</button>
          <button className="button quiet" disabled={!following} onClick={following}>Next day</button>
        </div>
      </div>
      {offSeason && <p className="notice">{MONTHS[month - 1]} isn't the best time for {place.name}. Best from {place.monthsLabel.replace(' to ', ' through ')}.</p>}
      {hours?.warn && <p className="notice">{hours.text}</p>}
    </>
  );
  /** The round trip comes first, and the place's details after it. */
  const about = <section className="about" aria-label={`About ${place.name}`}>{todo}<div className="details">{details}</div></section>;
  const news = alerts.length > 0 && (
    <section className="alerts" aria-label="Service alerts">
      <h2>From {place.railroad === 'njt' ? 'NJ Transit' : 'the MTA'}</h2>
      <ul>
        {alerts.map((a) => (
          <li key={a.title}>
            {a.detail ? <details><summary>{a.title}</summary><p>{a.detail}</p></details> : a.title}
          </li>
        ))}
      </ul>
    </section>
  );
  const { name: railroad, app, buy } = RAILROADS[place.railroad];
  const boat = place.boat && boatsOn(place.boat, date);
  /** What takes you there, where the page would otherwise say train. */
  const ride = place.boat ? 'trip' : place.railroad === 'ferry' ? 'boat' : 'train';
  const freshness = today && (!hasLive(place.railroad) ? (
    <p className="notice"><strong>Scheduled times.</strong> This page can't see delays or cancellations on {railroad} yet. Check {app} before you leave.</p>
  ) : <LiveLine live={live ? { [place.railroad]: live } : {}} railroads={[place.railroad]} />);

  if (!trains || !out || !back) {
    return (
      <article className="trip-page">
        {top}
        {!loading && freshness}
        {news}
        <div className="message" role="status">
          {loading ? <TrainLoader /> : <><h2>No round trip works {today ? 'for the rest of today' : `on ${longDate(date)}`}</h2><p>{place.boat && !boat ? `We don't have a boat timetable for this time of year. Check with ${place.boat.operator}.` : 'Try another day with the buttons above.'}</p></>}
        </div>
        {about}
      </article>
    );
  }

  const fare = fareFor(place, date, out, back);
  const stay = back.depart - out.arrive;
  const next = goodReturns.filter((j) => j.depart > back.depart);
  const final = goodReturns.at(-1) ?? back;
  const from = Math.floor((out.depart - 15) / 60) * 60;
  const to = Math.ceil((back.arrive + 15) / 60) * 60;
  const often = place.railroad === 'subway' ? everyMinutes(returns, back.depart) : undefined;
  const Ride = ride[0]!.toUpperCase() + ride.slice(1);
  const broken = !!(out.problem || back.problem);
  const outLeft = today && out.depart < now;

  // Offer the soonest working train after a broken one, or the last before it if there's none.
  const instead = (list: Journey[], broken: Journey) => {
    const working = list.filter(works);
    return working.find((j) => dueOut(j) >= dueOut(broken)) ?? working.at(-1);
  };
  const trouble = (way: 'out' | 'home', journey: Journey, list: Journey[], pick: (j: Journey) => void) => {
    const status = statusOf(journey);
    if (!status?.bad) return null;
    const other = journey.problem && instead(list, journey);
    return (
      <div className="notice alarm" role="status">
        <p><strong>Your {ride} {way}:</strong> {journey.problem ? explain(journey) : `${clock(dueOut(journey))}, ${status.text[0]!.toLowerCase()}${status.text.slice(1)}.`}</p>
        {journey.problem && !other && <p>No other {ride} works today.</p>}
        {other && <button className="button" onClick={() => pick(other)}>Switch to the {clock(other.depart)}{other.terminal !== journey.terminal && ` ${way === 'out' ? 'from' : 'to'} ${TERMINALS[other.terminal]}`}</button>}
      </div>
    );
  };
  const pickOut = (j: Journey) => choose(keyOf(j), !back.problem && back.depart >= j.arrive + TURNAROUND ? keyOf(back) : '');
  const pickBack = (j: Journey) => choose(keyOf(out), keyOf(j));

  const actions = (
    <div className="actions">
      {wide && <a className="button" href={buy.url} onClick={buying}>{buy.label}</a>}
      <button className="button quiet" onClick={share}>Share this trip</button>
      <span role="status">{shared}</span>
    </div>
  );
  const list = { date, now: today ? now : undefined };

  return (
    <article className="trip-page">
      {top}
      <section className="plan" aria-label="Your round trip">
        <div className="summary">
          {freshness}
          {service!.sample && <p className="notice"><strong>Sample times.</strong> This timetable isn't out yet, so these {place.railroad === 'ferry' ? 'boats' : 'trains'} are from {longDate(service!.date)}. Check again closer to the day.</p>}
          {place.boat && boat && <p className="notice">{boat.sample && <><strong>Last season's boats.</strong> The boat timetable for this day isn't out yet, so these are the times from the last one. </>}{place.boat.operator} can change its boats without notice, and this page can't see delays on the water. Check its site before you go.</p>}
          {place.subway && !service!.sample && date > addDays(newYorkNow().date, 7) && <p className="notice">Planned track work isn't in these times yet. It's usually added about a week ahead, so check again closer to the day.</p>}
          {!outLeft && trouble('out', out, outs, pickOut)}
          {trouble('home', back, returns, pickBack)}
          {!broken && <Strip trip={{ place, out, back, stay }} date={date} from={from} to={to} />}
          {!broken && <dl className="facts">
            <div><dt>Time there</dt><dd>{duration(stay)}{hours && !hours.warn && <small>{hours.text}{place.venue!.varies && ' Hours can change by season.'}</small>}</dd></div>
            <div><dt>Fare for one adult</dt><dd>{money(fare.total)}<small>{fare.dayPass ? `Day Pass${fare.boat ? ` ${money(fare.total - fare.boat)}` : ''}, cheaper than two tickets` : `${money(fare.out)} out, ${money(fare.back)} back`}{fare.boat && `, plus ${money(fare.boat)} for a round trip on the boat`}</small></dd></div>
            {place.subway ? <div><dt>If you miss your train home</dt><dd>{often ? `${often} min wait` : 'Another will come'}<small>About how often they come then. The subway runs all night, but less often.</small></dd></div>
            : <div><dt>If you miss your {place.boat ? 'boat' : ride} home</dt><dd>{next[0] ? clock(next[0].depart) : `No later ${place.boat ? 'boat' : ride}`}<small>{!next[0] ? 'Yours is the last one' : next[0].depart === final.depart ? "That's the last one" : `The last one is ${clock(final.depart)}`}</small></dd></div>}
          </dl>}
          {wide && actions}
          {news}
        </div>
        <div className="choices">
          {place.subway ? (
            <>
              <TimePicker name="Train out" from={TERMINALS[out.terminal]} line={place.line} journeys={outs} chosen={out} pick={pickOut} />
              <TimePicker name="Train home" from={place.name.replace(/^The /, 'the ')} line={place.line} journeys={returns} chosen={back} pick={pickBack} late={by} />
            </>
          ) : (
            <>
              <TrainList name={`${Ride} out`} what={ride} journeys={outs} chosen={out} pick={pickOut} {...list} />
              <TrainList name={`${Ride} home`} what={ride} journeys={returns} chosen={back} pick={pickBack} late={by} {...list} />
            </>
          )}
        </div>
        {!wide && actions}
      </section>
      {about}
      {!wide && (
        <div className="trip-bar" role="group" aria-label="Your trip">
          <p>
            {broken ? <strong className="late">{out.problem ? `${Ride} out: ${statusOf(out)!.text}` : `${Ride} home: ${statusOf(back)!.text}`}</strong>
            : <><strong>{clock(out.depart)} to {clock(back.arrive)}</strong><span>{money(fare.total)}, {duration(stay)} there</span></>}
          </p>
          <a className="button" href={buy.url} onClick={buying} aria-label={`${buy.short}: ${buy.label}`}>{buy.short}</a>
        </div>
      )}
    </article>
  );
}
