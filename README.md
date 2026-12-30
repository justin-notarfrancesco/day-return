# Day Return

Day trips from New York by train and ferry. Pick a day, and see where you can go from Grand Central, Penn
Station, Herald Square or the ferry pier at Wall Street, how long you'd have there, and what the round trip costs.

This is a first version: 25 places on Metro-North, the Long Island Rail Road, NJ Transit, the subway, NYC Ferry and the Fire Island ferry.

## Run it

```sh
npm install
npm run dev        # http://localhost:4340
npm test
npm run check
npm run build
```

## How it works

- `/data/schedule` gives the browser one railroad's trips for one date. Nothing is downloaded by hand or at build time.
- `api/refresh-schedules.ts` runs four times a day, starting around 4:30 AM New York time (see `vercel.json`). It asks the MTA,
  NJ Transit and NYC Ferry for their latest schedule files, works out every sensible trip (including changes), and saves the result
  to a private Vercel Blob store, `day-return-schedules`. If a file hasn't changed, it isn't downloaded again.
  If a railroad fails, its last good copy stays. Run it by hand from the project's Schedules page in Vercel.
- Keep the site's own addresses out of `/api`. Vercel reserves it once the top-level `api` folder exists, and they'd 404.
- `src/lib/schedule` does that work. Adding a place makes the next visit fetch that railroad's schedules again.
  Raise `RULES` in `refresh.ts` after changing how trips are worked out, then run the refresh by hand to apply it at once.
- On your own computer the copies go in `.cache/schedules`. The first visit fetches them, and NJ Transit can take
  several minutes. Delete the folder to get newer ones.
- `src/lib/router.ts` finds the trips. Changes need 5 minutes unless the railroad lists a tighter one.
- `src/lib/places.ts` holds the places: best months, notes by season, usual closing days and walks.
- `src/lib/photos.ts` holds each photo's description, photographer and license. The files are in
  `public/photos`, cropped from Wikimedia Commons. Keep the credits: most licenses require them.
  Browsers keep photos for a week, so a replaced file can take that long to reach repeat visitors.
- `src/lib/fares.ts` holds the 2026 adult fares, copied by hand from the MTA's and NJ Transit's fare tables.

### The subway

- `src/lib/schedule/subway.ts` reads the MTA's subway file, which includes planned track work for about the next week
  and the regular timetable after that. It's 144 MB unpacked, so `lines.ts` reads it a line at a time.
- Each subway place has one starting station, set in `places.ts`, so places are easy to compare.
- Trains come every few minutes, so the site shows how often they run and lets people pick a time, not a train.
- Times are scheduled, not live. Trip pages more than a week ahead say that track work isn't included yet.

### The ferries

- NYC Ferry publishes a schedule file, so it works like a railroad. Every trip starts at Wall St/Pier 11.
- That file repeats the current timetable to the end of next year, but the boats change with the seasons. `build.ts` keeps
  only the next 60 days, and later dates show as a sample.
- Fire Island Ferries has no schedule file. `src/lib/boats.ts` holds its Ocean Beach times, copied by hand, and joins
  them to LIRR trains at Bay Shore, with 25 minutes to walk to the dock. Live LIRR times count, so a late train shows a missed boat.
- **Copy in the new boat times each season** from https://fireislandferries.com/schedules/ocean-beach/ and keep the old ones.
  Until then, the site shows the last ones it has for that time of year and says so.
- No boat times were found for April 10 to May 14 or September 9 to November 8.

### Live times

For trips today, the page asks `/data/live` for Metro-North, the LIRR and NJ Transit every 30 seconds while it's on screen.

- `src/lib/live/feed.ts` reads the railroads' live train times and service alerts, and matches trains by
  the number riders see.
- `src/lib/live/apply.ts` puts the live times on the day's full timetable and
  finds the trips again. A canceled express brings up the slower train behind it, and connections use
  real times.
- `src/lib/live/fetch.ts` shares one answer between visitors for 15 seconds (30 for NJ Transit), and refuses data more
  than 3 minutes old.
- A suspension alert overrides the train feed, which can still list those trains as normal.
- The LIRR replaces a changed train by canceling 450 and adding 450X. The site treats that as the 450.
- If live times stop, the page says so and goes back to scheduled ones.

NJ Transit works a little differently:

- It needs a login: `NJT_USERNAME` and `NJT_PASSWORD`, in `.env.local` on your own computer and in the project's settings on Vercel.
- The login gets a token, and an account can only make about 10 a day. `src/lib/live/njt.ts` keeps one in the private
  Blob store for every server to share, replaces it when it stops working, and stops at 8 a day.
- Alerts stay active for 24 hours, so one about a single train is dropped the next day, when another train has its number.
- It doesn't mark suspensions in a way the site can read. The alert shows on trip pages, but trains only count as canceled
  when the train feed says so.

`src/lib/live/fixtures` holds real feeds: the MTA's from December 24, 2026, when trees were down, and NJ Transit's from December 28.

### Who uses it

[Vercel Web Analytics](https://vercel.com/justin-notarfrancesco-projects/day-return/analytics) counts visits without cookies.
The site is one page and the free plan has no custom events, so `src/components/analytics.ts` reports each step as a page view,
at most once per page load. Compare the **Visitors** column, not page views:

| Page | What happened |
| --- | --- |
| `/` | Someone opened the site for the first time, or again on that first day |
| `/returning` | Someone came back on a later day, in the same browser |
| `/planned` | Changed the day, filters or sorting on the list |
| `/trip/beacon` | Opened a place |
| `/times` | Picked a different train or boat |
| `/tickets/beacon` | Followed the ticket link, which for the subway and ferries explains how to pay |
| `/share` | Pressed Share |
| `/from-share` | Arrived from a shared link |

- Open the site once with `?count=off` in each of your own browsers, so your visits don't count. `?count=on` undoes it.
- The free plan keeps one month, so write the numbers down monthly. It allows 50,000 views a month across all your Vercel projects.
- Vercel forgets who a visitor is after 24 hours, so someone who comes on three days can count three times.
- Dates, times and filters people choose are never sent.

The month starts on the current one, and places that don't suit it are left out unless you ask.

## Still to check

Dates past the published schedules use a recent day with the same weekday, marked as a sample.

- **Check the walking times and place notes in person or with each venue.** Some are estimates.
- **Check the fares each January and July.**

## The MTA's rules

- Serve the data from this site, never straight from the MTA.
- Don't say or imply that it's accurate, complete, licensed or endorsed by the MTA.
- Say when live data was last updated if it could be more than a minute old.
- Don't use MTA logos, maps or symbols without a license.
- Terms: https://www.mta.info/developers/terms-and-conditions

## NYC Ferry's rules

- It lets apps use its schedule file, keeps all rights to it, and can withdraw permission.
- Terms: https://www.ferry.nyc/developer-tools/

## NJ Transit's rules

- Serve the data from this site, never straight from NJ Transit, and stay under 100,000 requests a day.
- Don't say or imply that it's accurate, complete, timely or licensed by NJ Transit, and don't use its logos.
- Say that live data may not be real time if it's more than a minute old.
- The data isn't to be relied on for commercial purposes.
- Terms: https://developer.njtransit.com/terms/
- Fares: https://www.njtransit.com/adjustedfares (New York Penn Station chart)
