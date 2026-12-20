# Review Hub & Opportunities (`reviews`)

> Module notes: scope, checklists, known issues and session log. Work happens on `module/reviews` branches (`CONTRIBUTING.md`).
> Claude sessions: read this first, and append to the **Session log** before ending.

| | |
|-|-|
| Branch | `module/reviews` |
| Folders | `client/src/modules/reviews/`, `server/src/modules/reviews/`, `docs/modules/reviews/` |
| Requirements | FR-4, FR-5 |
| Design | WF-05 (`docs/design/wireframes/WF-05.png`); prototype screens `reviews`, `write` (Write Review), `reviewok` (Confirmation); Opportunities dashboard widget |
| Client routes | /reviews /reviews/:id /reviews/new /reviews/confirmation /opportunities /opportunities/new /opportunities/:id /opportunities/:id/edit /alumni ; also /reviews/place/:id /reviews/compare /reviews/:id/edit /alumni/profile /alumni/requests /alumni/:id |
| API prefix | `/api/reviews/*` |
| Collections | `reviews_entities`, `reviews_reviews`, `reviews_opportunities`, `reviews_mentorship` |
| Contracts provided | `searchProvider`, `summaryProvider` (Saved Reviews, Recommended opportunities), `moderationHooks` |
| Contracts consumed | Session (auth, roles incl. alumni), `notify()` (dashboard), ReportButton (admin) |

Roadmap: `docs/PROJECT_PLAN.md` §3. Contracts: `docs/CONTRACTS.md`.

## Current state

**Phase:** 1 (Core) built and verified on a real MongoDB and in a browser (2026-12-04), plus aggregated ratings, one review per student and anonymous display. Built for Assignment 3.  
**Opportunities board (Phase 2 / FR-5):** built 2026-12-11 on `module/reviews-opportunities` (Opportunity model, CRUD + filter API, client board/form/detail pages, global search, `summaryProvider`, moderation & delete-my-data hooks, live Dashboard recommended-opportunities widget, seeded sample data, unit + smoke tests).  
**Phases 2–3:** completed 2026-12-20 (entity page, compare, edit/delete own review, helpful votes, alumni directory, mentorship).  
**Next step:** check on the deployed site.

## Phase 1 — Core

**Deliverables**

- [x] Review Hub per WF-05: tabs (Teachers, Cafes, Hostels, Mess, Schools), filter bar (search, category, rating, department), review cards, "Popular on campus" panel
- [x] Entity + Review models, list/search API, seeded sample data
- [x] Write a Review form → Review Confirmation

**QA gate (plus the QA checklist in PROJECT_PLAN §5)**

- [x] Journey 3b: Dashboard → Review Hub → Write Review → Confirmation
- [x] Tabs and filters combine; stars handle 0–5 and halves

## Phase 2 — Depth

**Deliverables**

- [x] Aggregated rating per entity, entity detail page, compare two entities
- [x] One review per user per entity; edit/delete own; helpful votes
- [x] Opportunities board: list, post, filter (internship / job / referral), deadlines

**QA gate (plus the QA checklist in PROJECT_PLAN §5)**

- [x] Second review by same user blocked / edit-only
- [x] Average recalculates after add/edit/delete
- [x] Past-deadline opportunities marked closed

## Phase 3 — Integration & hardening

**Deliverables**

- [x] Alumni directory and mentorship requests
- [x] `searchProvider`, `summaryProvider`, `notify()`, ReportButton, moderation hooks *(search, summary, ReportButton and moderation hooks done for reviews and opportunities, `notify()` on mentorship and first helpful vote)*
- [x] Anonymous-style display (name hidden, Verified Student badge); tests

**QA gate (plus the QA checklist in PROJECT_PLAN §5)**

- [x] Reviewer identity not exposed in API to other students
- [x] Dashboard recommended-opportunities widget shows real data
- [x] Phase 1 journey regression passes

## API endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/reviews/entities?type= | verified | Places / people of a tab with `avgRating` and `reviewCount` (MongoDB `$group` over visible reviews) |
| GET | /api/reviews/popular?type=&limit= | verified | "Popular on campus": entities ranked by average rating, then review count (aggregation) |
| GET | /api/reviews/reviews | verified | Query: `sort` (newest, helpful, highest, lowest), `type` (teacher, cafe, hostel, mess, school), `entityId`, `minRating`, `department`, `q`, `limit`. Newest first. `{ reviews, total }` |
| POST | /api/reviews/reviews | verified | `{ entityId, rating (1–5), title, body, anonymous (default true) }`. 409 for a second review of the same place |
| GET | /api/reviews/reviews/:id | verified | `{ review, entityStats }`. Hidden reviews 404 for students |
| GET | /api/reviews/entities/:id | verified | Entity page: `{ entity, distribution: {1..5}, myReviewId }` |
| GET | /api/reviews/compare?ids=a,b | verified | Two entities of the same tab: `{ compare: [{ entity, distribution, topReview }] }`; 400 otherwise |
| PATCH | /api/reviews/reviews/:id | author | Edit rating, title, body, anonymous; marks the review `edited` |
| DELETE | /api/reviews/reviews/:id | author / admin | 204 |
| POST / DELETE | /api/reviews/reviews/:id/helpful | verified | Add / take back a helpful vote (one per student; 409 on your own). `{ helpfulCount, votedHelpful }` |
| GET | /api/reviews/alumni | verified | Directory. Query: `q`, `field`, `school`, `mentoring=true`, `limit`. Never includes contact details |
| GET / PUT / DELETE | /api/reviews/alumni/me | alumni (PUT) | My profile: read, create or update, leave the directory (declines pending requests) |
| GET | /api/reviews/alumni/:id | verified | `{ profile, isMe, myRequest }`; `profile.contact` only for the mentor and accepted mentees |
| POST | /api/reviews/alumni/:id/mentorship | verified | `{ topic, message? }`. One live request per mentor, 5 pending at most |
| GET | /api/reviews/mentorship | verified | `{ received, sent }` |
| PATCH | /api/reviews/mentorship/:id | mentor / student | `{ action: accept \| decline \| cancel }`; notifies the other side |
| GET | /api/reviews/opportunities | verified | Query: `type` (`internship`, `job`, `referral`), `q`, `open=true` (hides past deadlines), `mine=true`, `limit` (max 60). Open items first by soonest deadline, then closed items. `{ opportunities, total }` |
| POST | /api/reviews/opportunities | verified | `{ type, title, organization, location, description, deadline, applyLink }`. Poster fields taken from `req.user`; 409 at 20 active posts |
| GET | /api/reviews/opportunities/:id | verified | `{ opportunity, canManage }`. Hidden items 404 for students, visible to staff |
| PATCH | /api/reviews/opportunities/:id | poster / staff | Partial update of opportunity fields; 403 for other students |
| DELETE | /api/reviews/opportunities/:id | poster / staff | Removes the opportunity (204); 403 for other students |

Every review is returned as `{ id, entity, author: { name, anonymous }, mine, rating, title, body, createdAt }`: the author's id
never leaves the server, and anonymous reviews show "Anonymous Student".

## Models

- `reviews_entities` (`Entity`): name, type, department, description, isSample. Unique (type, name).
- `reviews_reviews` (`Review`): entityId, entityType, entityName, department (copied from the entity for one-query filtering),
  authorId, authorName, anonymous, rating (1–5), title, body, hidden, isSample, timestamps. Unique (entityId, authorId).
- `reviews_opportunities` (`Opportunity`): type (`internship` / `job` / `referral`), title, organization, description,
  location, deadline (Date, index), applyLink (`http(s)` or `mailto:`), postedById (never returned in `toPublic`),
  postedByName, postedByRole, postedByVerified, hidden, isSample, timestamps.

- `reviews_reviews` also has helpfulIds (voters, never returned), helpfulCount, editedAt.
- `reviews_alumni` (`AlumniProfile`): userId (unique), name, verified, headline, company, field, school, batch, city, skills[],
  bio, mentoring, contactPreference (in-app/email/linkedin), contactValue (`select: false`), hidden, isSample, timestamps.
- `reviews_mentorship` (`Mentorship`): profileId, mentorId, mentorName, studentId, studentName, topic, message, status
  (requested/accepted/declined/cancelled), respondedAt, timestamps. Unique live request per (profileId, studentId).

## Deviations from the Assignment 2 design

- WF-05's "Category" select lists the places or people of the current tab (e.g. a specific cafe); the tab itself is the category.
- Write a Review adds a "Which teacher / cafe / …?" select: reviews attach to a seeded list of places and people instead of free
  text, so ratings can be aggregated and junk entries are avoided.
- "Popular on campus" shows a numbered tile instead of WF-05's image box (no photos of places yet).
- Sample teachers are fictional ("Dr. Sample (CS)", as in the prototype) so that no real person is reviewed.
- The dashboard's "Saved Reviews" card stays sample data: saving reviews is not built; `summaryProvider` reports open opportunities count (`Open Opportunities`) plus recent reviews and posted opportunities, while `/api/dashboard/recommended` pulls live open opportunities via `searchProvider('', { type: 'opportunity' })`.

## Known issues

- Opportunities apply externally via `https://` or `mailto:` links; in-app resume/application tracking is out of scope.

## QA log

| Date | Gate | Tester | Result | Issues |
|------|------|--------|--------|--------|
| 2026-12-04 | QA-1 (Phase 1) | Musa | Pass: tabs + filters, aggregated averages and Popular ranking, one review per student, anonymity (no author id in any response), average recalculation, moderation hide/restore, `npm run smoke` reviews section; pages at 1440/768/375 compared with WF-05 and the prototype. 13 server + 6 client tests. | Edit/delete own review and Opportunities are Phase 2 |
| 2026-12-11 | QA-2/3 (Opportunities) | Ali | Pass: 21 server + 13 client Opportunities tests pass; real MongoDB seed (5 open + 1 past-deadline sample opportunities) and live `npm run smoke` verified (`open=true` drops closed items, poster/staff-only edit & delete, live `/api/dashboard/recommended` widget, moderation hide/restore, delete-my-data). | None known |
| 2026-12-20 | QA-2/3 (Phases 2–3) | Musa | Pass: `npm run smoke` 143/143 on a real MongoDB (votes, edit/delete with average, compare, directory privacy, mentorship accept reveals the contact); pages at 1440/768/375 with no console errors. 49 server + 29 client tests. | Fixed during QA: rating bars did not fill; core half stars were squashed; avatar initials of names with brackets |

## Session log

> Newest at the bottom. One entry per Claude/dev session: what was done, what is next, blockers.

| Date | Dev | Done | Next / blockers |
|------|-----|------|-----------------|
| 2026-12-04 | Musa | Phase 1 built: Entity/Review models, aggregation for ratings and Popular, filters API, one review per student, providers, seed (fictional teachers); Campus Review Hub, Write a Review, Review Confirmation, Review detail pages. | Assignment 3: accessibility pass, then the report |
| 2026-12-11 | Ali | Built Opportunities board (`module/reviews-opportunities`): `Opportunity` model (`reviews_opportunities`), validation, CRUD + filter API (`type`, `q`, `open=true`, `mine=true`), 6 seeded sample opportunities (5 future + 1 past deadline), `searchProvider` (`type: 'opportunity'` + live Dashboard recommended widget), `summaryProvider`, `moderationHooks` & `deleteUserData`; client `/opportunities`, `/opportunities/new`, `/opportunities/:id/edit` and `/opportunities/:id` pages; unit and smoke tests. | Ready for PR review on `module/reviews-opportunities` |
| 2026-12-20 | Musa | Entity page with star breakdown, compare, edit/delete own review, helpful votes, alumni directory with opt-in profiles, mentorship requests; search, moderation and delete-my-data cover alumni; sample alumni; smoke extended. | Stage 1 cleanup |
