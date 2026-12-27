# Feature plan

From a design review on December 24, 2026. Listed in the order to build.
Size: S is a small change, M is moderate, L is the big one.

## Done

- [x] **One headline per page.** The script name leads the list page, and the place name leads a trip page.

- [x] **Quick wins.** Today's chart starts at the current hour, "Sample" tags show only on mixed lists, all 31 days
  fit from 1024 px up (narrower rows fade at the edge), and months and days are one Tab stop each, with a "Skip to trips" link.
- [x] **Opening hours.** Bars are shaded while the main attraction is closed, and "Most usable time" sorts by open hours.
  Towns and beaches count all their time. Hours, sources and dates checked are in `src/lib/places.ts`.
- [x] **Choosing trains.** Lists show the chosen train and its neighbors, with earlier, later and all trains a click away.
  Changes show their length, trains leaving together are grouped, and phones keep the trip and fare in view.

- [x] **Fixes from ten simulated UX reviews (December 26, 2026).** Trip pages show the round trip first on wide screens too,
  and can move a day at a time. Lists name the starting station, phone rows use a small photo, filters reset in one click,
  places left out of the list can be opened, and a day with no trips left links to tomorrow.

## Still to check

- [ ] **Confirm three venues' hours (S).** Dia Beacon, the New York Botanical Garden and the Bruce Museum are marked
  `varies: true` because their seasonal and holiday hours aren't confirmed. The app says "usually" and doesn't guess on holidays.
- [ ] **Recheck all hours every season.** The gallery's early Thursday closings are entered only through January 14, 2027.

## 3. NJ Transit (next)

- [ ] **Justin reads and accepts the developer terms** at https://developer.njtransit.com/terms/ and registers for live data.
- [ ] **Add the schedules (M).** Public file: https://www.njtransit.com/rail_data.zip. On December 24, 2026 it ran through May 30, 2027.
  The terms let us host a copy, limit us to 100,000 requests a day, and don't let us suggest the data is accurate or that NJ Transit licensed the site.
- [ ] **Add fares (M).** From NJ Transit's own fare source, which still has to be found.
- [ ] **Add live times (M).** Needs the account above.

## 4. Phones

- [x] **Compact filters.** The filters fold into one summary line with a Change button, and Sort sits beside the trip count.
- [x] **The round trip first.** On trip pages, times, fare and trains come before things to do and station details.
- [x] **One bar at the bottom.** It holds the chosen times, the fare and the ticket link, in place of a second chart.

## 5. The memorable part

- [ ] **Color for each place (S).** Put the line color in a full-width band behind the place name.
  Done when: text on every line color has at least 4.5:1 contrast.
- [ ] **Choose trains on the bar (L).** Show every departure as a tick, and drag either end of the trip to another train.
  Done when: it works by mouse, touch and keyboard, and the lists still work on their own. Needs the shorter lists first.
- [x] **Photos (M).** One per place, from Wikimedia Commons with credits, plus things to do. Justin's own can replace them.

## 6. The subway

- [x] **First five places.** Coney Island, Rockaway Beach, the Cloisters, Flushing and the Brooklyn Museum.
- [ ] **Live service alerts (M).** So today's trips say when a line is down.
- [ ] **City Island (M).** It needs a bus from Pelham Bay Park.
- [ ] **Start from your own station (L).**

## 7. Ferries

- [x] **First four places.** Rockaway, Governors Island and Red Hook on NYC Ferry, and Ocean Beach on Fire Island.
- [ ] **Summer 2027 boat times for Fire Island (S).** Copy them into `src/lib/boats.ts` once they're out, usually in spring.
- [ ] **Live NYC Ferry times and alerts (M).** It has a public live feed.
- [ ] **More of Fire Island (M).** The Sayville ferries to Cherry Grove, the Pines and Sailors Haven publish times only as PDFs.

## Ideas from the UX reviews

- [ ] **Add to calendar (S).** Both trains, with the station and the last one home. Test the file on a real iPhone.
- [ ] **Fares for more than one person (M).** Needs child and senior fares from each operator.

## Not doing

- Yankee Stadium, for now. Events and tickets are too close to Justin's day job.

- Sorting by shortest ride as a stopgap for opening hours. The Botanical Garden is also the shortest ride, so it would still come first.
- Photo cards instead of the shared time chart, which is what makes places easy to compare.
- A third typeface, or the script anywhere but the name.
- Maps, ratings, taglines or a pretend booking step.

## NJ Transit

- **Done:** schedules, fares and four places (Princeton, Red Bank, Asbury Park, Point Pleasant Beach). Trips today are marked "Scheduled".
- **Waiting on account approval:** live times and alerts. Keep the login in `.env.local`, never in the code.
- **To confirm:** the walk from Princeton station to the art museum (about 10 minutes is an estimate).
