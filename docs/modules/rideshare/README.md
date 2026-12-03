# RideShare & Trip / Meetup Organizer (`rideshare`)

> Module notes: scope, checklists, known issues and session log. Work happens on `module/rideshare` branches (`CONTRIBUTING.md`).
> Claude sessions: read this first, and append to the **Session log** before ending.

| | |
|-|-|
| Branch | `module/rideshare` |
| Folders | `client/src/modules/rideshare/`, `server/src/modules/rideshare/`, `docs/modules/rideshare/` |
| Requirements | FR-3, FR-9 |
| Design | WF-03 (`docs/design/wireframes/WF-03.png`); prototype screens `rides`, `ride` (Ride Details), `rideok` (Request Confirmation); Post a Ride |
| Client routes | /rides /rides/new /rides/:id /rides/:id/confirmation /trips /trips/:id |
| API prefix | `/api/rideshare/*` |
| Collections | `rideshare_rides`, `rideshare_requests`, `rideshare_trips` |
| Contracts provided | `searchProvider`, `summaryProvider` (Active Rides, Upcoming Events), `moderationHooks` |
| Contracts consumed | Session (auth), `notify()` (dashboard), campus locations (campus, free-text fallback), ReportButton (admin); links to `/bills/:id` by path |

Roadmap: `docs/PROJECT_PLAN.md` §3. Contracts: `docs/CONTRACTS.md`.

## Current state

**Phase:** 1 (Core) built and verified on a real MongoDB and in a browser (2026-12-03). Built for Assignment 3.  
**Next step:** Phase 2 (seat-request lifecycle, My rides / My requests, trips) after the Assignment 3 submission.

## Phase 1 — Core

**Deliverables**

- [x] Find a Ride per WF-03: search (From, Destination, Date, Passengers), filters (departure time, price, seats, pickup), "N rides available" list, ride cards with verified badge
- [x] Ride model, list/search API, seeded sample rides
- [x] Ride Details page; "Request seat" → Request Confirmation
- [x] Post a Ride form with validation

**QA gate (plus the QA checklist in PROJECT_PLAN §5)**

- [x] Journey 2: Dashboard → RideShare → Details → Confirmation
- [x] Search + filters narrow results; empty state on no match
- [x] Card shows seats, price per passenger, Full badge at 0 seats

## Phase 2 — Depth

**Deliverables**

- [ ] Seat request lifecycle: requested / accepted / declined / cancelled; "My rides" + "My requests"
- [ ] Seat count updates, cost share, pickup points (locations contract + free-text fallback)
- [ ] Auto-archive expired rides (TTL index or job)
- [ ] Trips & Meetups basics: create event, invite, attendance list

**QA gate (plus the QA checklist in PROJECT_PLAN §5)**

- [ ] Cannot request own / full ride; double request blocked
- [ ] Expired rides never in search
- [ ] Only owner can edit/cancel; others 403

## Phase 3 — Integration & hardening

**Deliverables**

- [ ] Trips link to `rideId` and `billId` by route path only
- [ ] `notify()` on request / accept / decline / event change
- [ ] `searchProvider`, `summaryProvider`, ReportButton on rides and events
- [ ] Request lifecycle tests; mobile polish

**QA gate (plus the QA checklist in PROJECT_PLAN §5)**

- [ ] Murree trip: trip → ride → bill links open correct pages
- [ ] Bell notifications for each lifecycle event
- [ ] Moderation hide removes ride from search

## API endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/rideshare/rides | verified | Upcoming open rides, soonest first. Query: `from`, `to` (case-insensitive), `date` (YYYY-MM-DD, PKT), `passengers` / `minSeats`, `departure` (morning, afternoon, evening, night: PKT hour window via `$expr`), `maxPrice`, `pickup`, `limit`. Returns `{ rides, total }` |
| POST | /api/rideshare/rides | verified | Post a Ride: `from, to, date, time (HH:MM PKT), seats (1–6), pricePerSeat (PKR 0–5000), pickupPoint?, notes?`. The signed-in user is the driver. 400 with per-field `details` |
| GET | /api/rideshare/rides/:id | verified | `{ ride, isDriver, myRequest, requests }`: the passenger sees their own live request, the driver sees all requests. Hidden rides 404 for students |
| POST | /api/rideshare/rides/:id/requests | verified | `{ seats?, message? }`. 409 for own ride, full / departed ride or a second live request; 400 for more seats than available. Notifies the driver |

## Models

- `rideshare_rides` (`Ride`): driverId, driverName, driverVerified, driverDepartment, driverBatch, from, to, departAt (index),
  seatsTotal, seatsAvailable, pricePerSeat, pickupPoint, notes, status (`open`/`cancelled`), hidden, isSample, timestamps.
- `rideshare_requests` (`RideRequest`): rideId, passengerId, passengerName, seats, message, status
  (`requested`/`accepted`/`declined`/`cancelled`), timestamps. Unique partial index on (rideId, passengerId) for live requests.

## Deviations from the Assignment 2 design

- Ride cards show the driver's initials in a navy circle (as in the prototype and design board) instead of WF-03's grey
  "Image" box: there are no profile photos for drivers yet.
- Filters apply as soon as they change (no separate "apply" button); the four search fields apply on "Search Rides".
- The Request Confirmation adds the total price and a "the driver has been notified" line.
- Post a Ride is not in the wireframes; it uses the design system's form pattern.

## Known issues

_None yet._

## QA log

| Date | Gate | Tester | Result | Issues |
|------|------|--------|--------|--------|
| 2026-12-03 | QA-1 (Phase 1) | Musa | Pass: `npm run smoke` rideshare section (search + filters, post, own-ride / duplicate refused, driver notified, dashboard Active Rides) on a real MongoDB; Find a Ride, Ride Details, Post a Ride at 1440/768/375 with no console errors or horizontal scroll; screenshots compared with WF-03 and the prototype. 20 server + 9 client tests. | Phase 2 items (accept/decline, trips) not started |

## Session log

> Newest at the bottom. One entry per Claude/dev session: what was done, what is next, blockers.

| Date | Dev | Done | Next / blockers |
|------|-----|------|-----------------|
| 2026-12-03 | Musa | Phase 1 built: Ride/RideRequest models, search + filters API, seat requests with notify, providers, seed (prototype rides); Find a Ride, Ride Details, Request Confirmation, Post a Ride pages. Session user now carries department and batch. | Marketplace Phase 1 (Assignment 3), then RideShare Phase 2 |
