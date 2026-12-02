# NUSTConnect: Project Plan

> **Single developer:** Musa Nadeem maintains and builds the project from here on. This plan replaces the original
> three-person division plan, which is still in git history (commit `55a9997`, `docs/PROJECT_PLAN.md`).
> **Stack:** React (Vite) + Node/Express + MongoDB · CS-313 Web Engineering.
> Last revised: 2026-12-02.

The work is ordered so that the app is always runnable on `main`. Each stage ends with a self-QA gate and a tag.

---

## 1. Where the project stands (2026-12-02)

| Module (slug) | What it covers | Requirements | State |
|---------------|----------------|--------------|-------|
| Base: client core, server core, UI kit, tooling | Landing, shells, router, module loaders, contracts, CI | — | ✅ Built and merged (tag `v0.1-base`) |
| Auth & Profiles (`auth`) | Login, register, verify, reset, profile, settings, roles | FR-1, FR-2 | 🟡 Built (Phases 1–3), **not yet verified on a real DB** |
| Dashboard, Notifications & Search (`dashboard`) | Dashboard, bell, notifications, global search, digest | FR-15 | 🟡 Built, not yet verified |
| Admin, Moderation & Donations (`admin`) | Moderation queue, audit log, categories, campaigns, analytics | FR-13, FR-16, FR-17 | 🟡 Built, not yet verified |
| Lost & Found with OCR (`lostfound`) | Board, posting, OCR masking, matching, claims | FR-10 | 🟡 Built, not yet verified |
| Complaints, Help Box & FAQ (`support`) | Complaint tracker, anonymous help box, FAQ wiki, staff queue | FR-6, FR-12 | 🟡 Built, not yet verified |
| Campus Map & Guide + Bill Splitting (`campus`) | Leaflet map, freshie guide, bills | FR-8, FR-14 | 🟡 Built, not yet verified |
| RideShare & Trips/Meetups (`rideshare`) | Find/post rides, seat requests, trips | FR-3, FR-9 | ⬜ Base stub only |
| Marketplace, FYP/ESE Hardware & SkillSwap (`marketplace`) | Listings, details, posting, SkillSwap | FR-7, FR-11 | ⬜ Base stub only |
| Review Hub & Opportunities (`reviews`) | Reviews, ratings, opportunities, alumni | FR-4, FR-5 | ⬜ Base stub only |

On `main`, lint is clean and all tests pass (223 client, 234 server, 17 tooling), but every test uses mocked models. Nothing has
been run end to end against a real MongoDB or checked in a real browser at 1440 / 768 / 375 px.

## 2. How the work is organised

There is no ownership split any more. Any file may be changed, but the **architecture** stays modular because it keeps the
code easy to change and is what the SRS asks for (NFR Maintainability, O5):

1. **One folder per module.** A module's code lives in `client/src/modules/<slug>/`, `server/src/modules/<slug>/` and its notes
   in `docs/modules/<slug>/README.md`.
2. **Auto-discovery, no central lists.** Client manifests (`module.config.js`) and server manifests (`index.js`) are found by glob.
   Adding a route, sidebar item or API never means editing a shared table.
3. **Modules don't import each other.** They talk through the contracts in `docs/CONTRACTS.md` or link by route path. ESLint
   enforces this. The only allowed cross-module imports are the session contract (`auth/useAuth.js`, `auth/session.js`).
4. **Core is shared code, not frozen.** `client/src/core/`, `server/src/core/` and root configs can be changed directly. A core
   change must keep every module's tests green and, if it changes a contract, update `docs/CONTRACTS.md` in the same commit.
5. **Collections are prefixed with the module slug** (`rideshare_rides`). Seeds live in `server/src/modules/<slug>/seed.js`.
6. **Privacy rules are hard requirements.** Help-box data stores no user id. Complaints are visible only to the owner and staff.
   OCR text is masked and never returned raw. User lookup never returns email or phone. Reviewer identity is never exposed.

Branching and the day-to-day loop are in `CONTRIBUTING.md`.

## 3. Roadmap

| Stage | Goal | Ends with |
|-------|------|-----------|
| 0 | Housekeeping: one developer, docs updated, tidy repo | ✅ Done 2026-12-02 |
| 1 | Run the real stack and verify the six built modules; pay down known tech debt | Tag `v0.2-verified` |
| 2 | RideShare & Trips (Phases 1–3) | Tag `v0.3-rideshare` |
| 3 | Marketplace & SkillSwap (Phases 1–3) | Tag `v0.4-marketplace` |
| 4 | Review Hub & Opportunities (Phases 1–3) | Tag `v0.5-reviews` |
| 5 | Integration & release: journeys, NFRs, demo data, docs | Tag `v1.0` |

**Why this order:** Stage 1 proves the stack works with a real database before anything new is built on it, so later bugs
are clearly in new code. RideShare comes first because it carries user journey 2 and the trip → ride → bill scenario. Reviews
comes last within the build stages because the dashboard's "Recommended opportunities" and "Saved Reviews" widgets already fall
back to sample data until it lands.

### Stage 1: Verify what exists

**Environment**
- [x] Local MongoDB (or a free Atlas cluster) in `.env` (`MONGODB_URI`). `npm ci`, `npm run seed -- all`, `npm run dev`.
- [x] `/api/health` shows `db: "connected"`. All nine `/api/<slug>/ping` respond. (`npm run smoke` covers this and the flows below.)

**Verify each built module against a real DB and in a real browser (1440 / 768 / 375 px)**, ticking the unticked QA bullets in its
`docs/modules/<slug>/README.md` and adding a QA log row:
- [ ] `auth`: register → verify (console mailer) → login → refresh keeps session. Reset token single-use. Role matrix. Delete-my-data.
- [ ] `dashboard`: stats and recent activity from real providers. Bell + notifications page. Global search across modules. Lighthouse mobile ≥ 80. Keyboard pass.
- [ ] `admin`: report → queue → hide/restore (content disappears for students only). Audit log. Campaign + pledges. Moderator vs admin matrix.
- [ ] `lostfound`: post lost + found with photos. Real tesseract OCR on a few sample images. Masking. Matches only visible to the two owners. Claim flow.
- [ ] `support`: complaint lifecycle + history. Help-box documents have no user reference (check in the DB). FAQ public search. Staff queue.
- [ ] `campus`: map with tiles and with tiles blocked (fallback list). Guide public. Bill with 3 people, all split methods, payments, settle-up.

**Tech debt to clear**
- [ ] `notify()` access: `campus`, `lostfound` and `support` each reach `dashboard/notify` through a `path.resolve` workaround that
      dodges the lint rule. Make `dashboard/notify.js` an allowed contract import in `eslint.config.mjs` (like the session contract),
      replace the three `notifyHelper.js` files with a direct require, and update `docs/CONTRACTS.md`.
- [ ] Landing page and shell use their own button and card styles. Switch them to the `@core/ui` kit (Button, Card, ServiceCard, Badge).
- [ ] Route tests print harmless network errors because real pages now call the API in jsdom. Add a default axios mock in `client/src/test/setup.js`.
- [ ] Reminder jobs (dashboard email digest, campus bill reminders) need a trigger. Add a small in-process daily scheduler (dev) or document a cron line.
- [ ] Re-read each module's "Known issues" list and either fix or explicitly accept each item.

**Gate:** zero S1/S2 defects in the six modules. Tag `v0.2-verified`.

### Stage 2: RideShare & Trip / Meetup Organizer (`rideshare`)

Design: WF-03 Find a Ride; prototype screens `rides`, `ride` (Ride Details), `rideok` (Request Confirmation); Post a Ride (design system).
Routes: /rides /rides/new /rides/:id /rides/:id/confirmation /trips /trips/:id · API `/api/rideshare/*` · Collections `rideshare_rides`, `rideshare_requests`, `rideshare_trips`.

| Phase | Deliverables | QA |
|-------|--------------|----|
| 1 Core | Find a Ride per WF-03: search (From, Destination, Date, Passengers), filter panel (departure time, price, seats, pickup), "N rides available" list, ride cards with verified badge. Ride model, list/search API, seed. Ride Details. "Request seat" → Request Confirmation. Post a Ride with validation. | Journey 2 end to end (Dashboard → RideShare → Details → Confirmation). Filters narrow results; empty state. Card shows seats, price per passenger, Full badge at 0 seats. |
| 2 Depth | Seat-request lifecycle (requested / accepted / declined / cancelled), "My rides" + "My requests". Seat counts, cost share, pickup points via the campus locations contract with free-text fallback. Auto-archive expired rides. Trips: create event, invite, attendance. | Cannot request own or full ride; no double requests. Expired rides never in search. Only owner edits/cancels (403 otherwise). |
| 3 Integration | Trips link to `rideId` and `billId` by route path. `notify()` on request / accept / decline / event change. `searchProvider`, `summaryProvider` (Active Rides, Upcoming Events), `moderationHooks`, `deleteUserData`, ReportButton. Lifecycle tests, mobile polish. | Murree trip: trip → ride → bill links work. Bell notifications for each lifecycle event. Moderation hide removes a ride from search. |

### Stage 3: Marketplace, FYP/ESE Hardware & SkillSwap (`marketplace`)

Design: WF-04 Student Marketplace; prototype `market`, `product` (Product Details); Post an Item (design system).
Routes: /marketplace /marketplace/new /marketplace/:id /skillswap · API `/api/marketplace/*` · Collections `marketplace_items`, `marketplace_skillposts`.

| Phase | Deliverables | QA |
|-------|--------------|----|
| 1 Core | Marketplace per WF-04: search, chips (All, Electronics, Books, Hostel Essentials, FYP/ESE Hardware, Other), filters (category, price, condition, availability), 3-column cards. Item model, list/search API, seed. Product Details. Post an Item with image upload (multer, type/size limits). | Journey 3a (Dashboard → Marketplace → Product Details). Chips and filters combine. Price "PKR 2,500". Upload rejects non-images and oversize files. |
| 2 Depth | Edit, delete, mark sold, "My listings". Seller card with verified badge and contact preference. FYP/ESE fields (component list, project type, hardware condition). Auto-archive stale listings. | Only the seller edits or marks sold. Sold badge, dropped from default results. Contact respects the seller's privacy setting. |
| 3 Integration | SkillSwap & Team Finder (offer/request posts, search by skill, contact flow). `searchProvider`, `summaryProvider` (Marketplace Listings), `notify()` on interest, `moderationHooks`, `deleteUserData`, ReportButton. Image compression + lazy loading. Tests. | < 3 s on throttled mobile with 50+ listings. SkillSwap posts in global search. Hidden items unreachable by URL for students. |

### Stage 4: Review Hub & Opportunities (`reviews`)

Design: WF-05 Campus Review Hub; prototype `reviews`, `write` (Write Review), `reviewok` (Confirmation); dashboard opportunities widget.
Routes: /reviews /reviews/:id /reviews/new /reviews/confirmation /opportunities /alumni · API `/api/reviews/*` ·
Collections `reviews_entities`, `reviews_reviews`, `reviews_opportunities`, `reviews_mentorship`.

| Phase | Deliverables | QA |
|-------|--------------|----|
| 1 Core | Review Hub per WF-05: tabs (Teachers, Cafes, Hostels, Mess, Schools), filter bar (search, category, rating, department), review cards, "Popular on campus". Entity + Review models, list/search API, seed. Write a Review → Confirmation. | Journey 3b (Dashboard → Review Hub → Write Review → Confirmation). Tabs + filters combine. Stars handle 0–5 and halves. |
| 2 Depth | Aggregated rating per entity, entity page, compare two entities. One review per user per entity; edit/delete own; helpful votes. Opportunities board (internship / job / referral, deadlines). | Second review blocked / edit-only. Average recalculates after add/edit/delete. Past-deadline opportunities closed. |
| 3 Integration | Alumni directory + mentorship requests. `searchProvider` (incl. opportunities as `type: 'opportunity'`), `summaryProvider` (Saved Reviews), `notify()`, `moderationHooks`, `deleteUserData`, ReportButton. Anonymous-style display (name hidden, Verified Student badge). Tests. | Reviewer identity never in API responses to other students. Dashboard recommended-opportunities widget shows real data. Phase 1 journey regression passes. |

### Stage 5: Integration & release

| Area | Pass criteria |
|------|---------------|
| Journey 1: Onboarding | Landing → Register → verify → Dashboard. Landing → Login → Dashboard. |
| Journey 2: Find a ride | Dashboard → RideShare → Details → Request → driver gets a notification. |
| Journey 3: Marketplace & reviews | Dashboard → Marketplace → Product Details. Dashboard → Review Hub → Write Review → Confirmation. Both appear in dashboard activity and global search. |
| Cross-module scenarios | Murree trip (trip → ride → bill). Lost item match → notification. Complaint status change → notification. Report → hide → gone for students. |
| Privacy | Help box has no identity link. Complaint access limited. OCR masked. Lookup exposes no email. Reviewer identity hidden. |
| Non-functional | Page load < 3 s on throttled mobile, search < 2 s, keyboard navigation and contrast, HTTPS-ready config, backup/seed documented. |
| Release | `npm run seed -- all` loads demo data for every module. README run steps tested on a clean clone. Demo script written. Tag `v1.0`. |

## 4. Per-module workflow

For each module (or each phase of a module):

1. Branch `module/<slug>` from `main` (see `CONTRIBUTING.md`).
2. Build the phase deliverables. Tick them in `docs/modules/<slug>/README.md` as they land.
3. Run the **QA checklist** (§5) and the module's QA bullets. Add a QA log row.
4. `npm run check` must be green. Merge into `main` (PR so CI runs, or a local merge + push).
5. Update `docs/STATUS.md` on `main`. Tag at the end of the stage.

## 5. QA checklist (every phase, every module)

| Check | Pass criteria |
|-------|---------------|
| Functional | Every phase deliverable demonstrated; module QA bullets ticked. Tested against a real MongoDB, not only mocks. |
| Design fidelity | Colours, Inter type scale, radius and spacing from tokens; matches the wireframe / hi-fi / prototype where one exists. |
| Responsive | 1440, 768 and 375 px; no horizontal scroll; usable touch targets. |
| States | Loading, empty and error states for every list and form. |
| Quality | No console errors; `npm run check` green; new code covered by tests (API tests at minimum from Phase 2); sample data labelled. |
| Boundaries | No imports from other modules (lint); contracts used as documented. |
| Docs | `docs/modules/<slug>/README.md`: endpoints, models, contracts used, known issues, QA log row, session log entry. |

**Defect severity** (log as GitHub issues labelled with the slug): **S1** blocks a journey or leaks private data, **S2** wrong
behaviour with a workaround, **S3** cosmetic. A stage gate passes with zero S1 and zero S2; S3s stay ticketed.

## 6. Defaults and decisions

| Topic | Decision |
|-------|----------|
| Language / framework | JavaScript; Vite + React Router; Express + Mongoose. |
| Image storage | Local `/uploads` via multer (gitignored); swap to Cloudinary later behind one helper. |
| Email | nodemailer; console / Ethereal in development. |
| Alumni verification, donations | Alumni: manual approval by an admin. Donations: pledge records only, no payment gateway. |
| Extra sidebar entries | Trips, SkillSwap, Donations, FAQ, Admin, Alumni and Freshie Guide sit in the "More" group via manifests. |
| Messages / chat | Out of scope; contact preferences are shown instead. |
| Phase timing | No dates; a stage starts when the previous gate has passed. |

## 7. History

- **2026-11-23:** repo, planning docs and the client core (`base/client`) by Musa Nadeem.
- **2026-11-24 to 26:** server core and tooling/UI kit, then the `auth`, `dashboard`, `admin` modules (Muhammad Omer Irfan) and
  the `lostfound`, `support`, `campus` modules (Ali Abdullah Wasif), merged through PRs #1–#11.
- **2026-12-02:** project continues with a single developer; this plan replaces the three-person division plan.
