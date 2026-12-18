# RideShare & Trip / Meetup Organizer (`rideshare`)

> Module notes: scope, checklists, known issues and session log. Work happens on `module/rideshare` branches (`CONTRIBUTING.md`).
> Claude sessions: read this first, and append to the **Session log** before ending.

| | |
|-|-|
| Branch | `module/rideshare` |
| Folders | `client/src/modules/rideshare/`, `server/src/modules/rideshare/`, `docs/modules/rideshare/` |
| Requirements | FR-3, FR-9 |
| Design | WF-03 (`docs/design/wireframes/WF-03.png`); prototype screens `rides`, `ride` (Ride Details), `rideok` (Request Confirmation); Post a Ride |
| Client routes | /rides /rides/new /rides/mine /rides/:id /rides/:id/edit /rides/:id/confirmation /trips /trips/new /trips/:id /trips/:id/edit |
| API prefix | `/api/rideshare/*` |
| Collections | `rideshare_rides`, `rideshare_requests`, `rideshare_trips` |
| Contracts provided | `searchProvider` (rides, open trips), `summaryProvider` (Active Rides + `stats`: Upcoming Events), `moderationHooks` (`ride`, `trip`), `deleteUserData` |
| Contracts consumed | Session (auth), `notify()` (dashboard), campus locations (campus, free-text fallback), ReportButton (admin); links to `/bills/:id` by path |

Roadmap: `docs/PROJECT_PLAN.md` §3. Contracts: `docs/CONTRACTS.md`.

## Current state

**Phase:** 1–3 built (2026-12-18). Phase 1 verified for Assignment 3; Phases 2–3 verified with `npm run smoke` on a real
MongoDB and in a browser at 1440/768/375.  
**Next step:** deployment check on Render/Atlas (Stage 1); polish from user feedback.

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

- [x] Seat request lifecycle: requested / accepted / declined / cancelled; "My rides" + "My requests"
- [x] Seat count updates, cost share, pickup points (locations contract + free-text fallback)
- [x] Auto-archive expired rides: no job needed; every list and search filters on `departAt > now` / `startAt > now`, so past rides and trips drop out on their own (past trips stay under the **Past** tab)
- [x] Trips & Meetups basics: create event, invite, attendance list

**QA gate (plus the QA checklist in PROJECT_PLAN §5)**

- [x] Cannot request own / full ride; double request blocked
- [x] Expired rides never in search
- [x] Only owner can edit/cancel; others 403

## Phase 3 — Integration & hardening

**Deliverables**

- [x] Trips link to `rideId` and `billId` by route path only
- [x] `notify()` on request / accept / decline / event change
- [x] `searchProvider`, `summaryProvider`, ReportButton on rides and events
- [x] Request lifecycle tests; mobile polish

**QA gate (plus the QA checklist in PROJECT_PLAN §5)**

- [x] Murree trip: trip → ride → bill links open correct pages
- [x] Bell notifications for each lifecycle event
- [x] Moderation hide removes ride from search

## API endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/rideshare/rides | verified | Upcoming open rides, soonest first. Query: `from`, `to` (case-insensitive), `date` (YYYY-MM-DD, PKT), `passengers` / `minSeats`, `departure` (morning, afternoon, evening, night: PKT hour window via `$expr`), `maxPrice`, `pickup`, `limit`. Returns `{ rides, total }` |
| POST | /api/rideshare/rides | verified | Post a Ride: `from, to, date, time (HH:MM PKT), seats (1–6), pricePerSeat (PKR 0–5000), pickupPoint?, notes?`. The signed-in user is the driver. 400 with per-field `details` |
| GET | /api/rideshare/rides/:id | verified | `{ ride, isDriver, myRequest, requests }`: the passenger sees their own live request, the driver sees all requests. Hidden rides 404 for students |
| POST | /api/rideshare/rides/:id/requests | verified | `{ seats?, message? }`. 409 for own ride, full / departed / cancelled ride or a second live request; 400 for more seats than available. Notifies the driver |
| PATCH | /api/rideshare/rides/:id | driver | Edit any Post a Ride field (missing fields keep their value). 400 if seats drop below accepted seats; 409 if cancelled or departed. Notifies passengers with live requests |
| POST | /api/rideshare/rides/:id/cancel | driver, admin | Cancels the ride and every live request; notifies those passengers |
| PATCH | /api/rideshare/requests/:requestId | driver / passenger | `{ action: accept \| decline \| cancel }`. Accept and decline are the driver's; cancel is the passenger's. Accept takes seats atomically (`seatsAvailable >= seats` guard, 409 if gone); decline / cancel of an accepted request gives the seats back. Notifies the other side |
| GET | /api/rideshare/mine | verified | `{ driving: [ride + pendingRequests], requests: [{ request, ride }] }` |
| GET | /api/rideshare/trips | verified | `scope=upcoming` (open trips + mine), `mine`, `past`; `q` searches title / destination. `{ scope, trips }` |
| POST | /api/rideshare/trips | verified | `title, destination, date, time, endDate?, endTime?, meetingPoint?, description?, visibility (open \| invite), rideId?, billId?`. Ride / bill accept a link, path or id; a ride link must exist |
| GET | /api/rideshare/trips/:id | verified | `{ trip, isOrganizer }`. Invite-only trips 404 for anyone not on them (staff excepted); hidden trips 404 for students |
| PATCH | /api/rideshare/trips/:id | organizer | Edit; notifies attendees |
| POST | /api/rideshare/trips/:id/cancel | organizer, admin | Cancels; notifies attendees |
| POST | /api/rideshare/trips/:id/invite | organizer | `{ users: [{ id, name }] }` from the user lookup contract. Skips the organizer, people already on the trip and duplicates; cap 100. Notifies invitees |
| POST | /api/rideshare/trips/:id/rsvp | verified | `{ status: going \| maybe \| declined }`. 409 for the organizer or a cancelled / started trip; 403 on an invite-only trip you are not invited to. Notifies the organizer |

## Models

- `rideshare_rides` (`Ride`): driverId, driverName, driverVerified, driverDepartment, driverBatch, from, to, departAt (index),
  seatsTotal, seatsAvailable, pricePerSeat, pickupPoint, notes, status (`open`/`cancelled`), hidden, isSample, timestamps.
- `rideshare_requests` (`RideRequest`): rideId, passengerId, passengerName, seats, message, status
  (`requested`/`accepted`/`declined`/`cancelled`), timestamps. Unique partial index on (rideId, passengerId) for live requests.
- `rideshare_trips` (`Trip`): title, description, destination, meetingPoint, startAt (index), endAt, visibility (`open`/`invite`),
  status (`planned`/`cancelled`), organizerId/Name/Verified, attendees `[{ userId, name, status (invited/going/maybe/declined),
  respondedAt }]` (index on `attendees.userId`), rideId, billId, hidden, isSample, timestamps. `toPublic(viewerId)` adds
  `counts`, `myStatus` and hides the guest list of invite-only trips from outsiders.

## Deviations from the Assignment 2 design

- Ride cards show the driver's initials in a navy circle (as in the prototype and design board) instead of WF-03's grey
  "Image" box: there are no profile photos for drivers yet.
- Filters apply as soon as they change (no separate "apply" button); the four search fields apply on "Search Rides".
- The Request Confirmation adds the total price and a "the driver has been notified" line.
- Post a Ride is not in the wireframes; it uses the design system's form pattern.
- My rides, Trips, Plan a trip and Trip details are not in the wireframes either; they reuse the card, tabs and form patterns
  of the design system. Trip → ride / bill links are pasted links (the organizer creates the ride or bill first), so the
  modules stay decoupled.

## Known issues

_None yet._

## QA log

| Date | Gate | Tester | Result | Issues |
|------|------|--------|--------|--------|
| 2026-12-03 | QA-1 (Phase 1) | Musa | Pass: `npm run smoke` rideshare section (search + filters, post, own-ride / duplicate refused, driver notified, dashboard Active Rides) on a real MongoDB; Find a Ride, Ride Details, Post a Ride at 1440/768/375 with no console errors or horizontal scroll; screenshots compared with WF-03 and the prototype. 20 server + 9 client tests. | Phase 2 items (accept/decline, trips) not started |
| 2026-12-18 | QA-2/3 (Phases 2–3) | Musa | Pass: `npm run smoke` 125/125 on a real MongoDB, incl. 17 new ride/trip checks (accept 403 for non-driver, accept/edit/cancel seats, seats below accepted refused, my rides, cancel ride blocks requests, trip RSVP, search finds open trip, invite-only hidden then visible after invite, only organizer cancels, Upcoming Events card). Trips, Trip details, Plan a trip, My rides at 1440/768/375, no console errors or horizontal scroll. 48 server + 23 client tests. | Fixed during QA: core Tabs showed a vertical scrollbar (overflow-y) |

## Session log

> Newest at the bottom. One entry per Claude/dev session: what was done, what is next, blockers.

| Date | Dev | Done | Next / blockers |
|------|-----|------|-----------------|
| 2026-12-03 | Musa | Phase 1 built: Ride/RideRequest models, search + filters API, seat requests with notify, providers, seed (prototype rides); Find a Ride, Ride Details, Request Confirmation, Post a Ride pages. Session user now carries department and batch. | Marketplace Phase 1 (Assignment 3), then RideShare Phase 2 |
| 2026-12-18 | Musa | Phases 2–3: request accept/decline/cancel with atomic seat counts, edit/cancel ride, My rides, campus-location pickup suggestions; Trips & Meetups (model, API, list/plan/edit/details, RSVP, invites via user lookup, ride/bill links, report, notify); trips in search, Upcoming Events summary card (`stats` contract extension), moderation and delete-my-data cover trips; sample trips seeded; smoke extended. | Marketplace Phase 2 |
