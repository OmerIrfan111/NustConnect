# Marketplace, FYP/ESE Hardware & SkillSwap (`marketplace`)

> Module notes: scope, checklists, known issues and session log. Work happens on `module/marketplace` branches (`CONTRIBUTING.md`).
> Claude sessions: read this first, and append to the **Session log** before ending.

| | |
|-|-|
| Branch | `module/marketplace` |
| Folders | `client/src/modules/marketplace/`, `server/src/modules/marketplace/`, `docs/modules/marketplace/` |
| Requirements | FR-7, FR-11 |
| Design | WF-04 (`docs/design/wireframes/WF-04.png`); prototype screens `market`, `product` (Product Details); Post an Item |
| Client routes | /marketplace /marketplace/new /marketplace/:id /skillswap /skillswap/new /skillswap/:id /skillswap/:id/edit |
| API prefix | `/api/marketplace/*` |
| Collections | `marketplace_items`, `marketplace_skillposts` |
| Contracts provided | `searchProvider`, `summaryProvider` (Marketplace Listings), `moderationHooks` |
| Contracts consumed | Session (auth, `verified` + contact preference), `notify()` (dashboard), ReportButton (admin) |

Roadmap: `docs/PROJECT_PLAN.md` §3. Contracts: `docs/CONTRACTS.md`.

## Current state

**Phase:** 1 (Core) built and verified on a real MongoDB and in a browser (2026-12-03), plus mark-as-sold, delete and My listings from Phase 2. Built for Assignment 3.  
**SkillSwap & Team Finder (Phase 3):** built 2026-12-09 on `module/marketplace-skillswap` (API, pages, search, moderation, tests); real-browser pass pending.  
**Next step:** the rest of Phase 2 (edit listing, contact preference, FYP/ESE fields, auto-archive) after the Assignment 3 submission.

## Phase 1 — Core

**Deliverables**

- [x] Marketplace per WF-04: search, chips (All, Electronics, Books, Hostel Essentials, FYP/ESE Hardware, Other), filters (category, price, condition, availability), 3-col product cards
- [x] Item model, list/search API, seeded sample items
- [x] Product Details page; Post an Item with image upload (multer, type/size limits)

**QA gate (plus the QA checklist in PROJECT_PLAN §5)**

- [x] Journey 3a: Dashboard → Marketplace → Product Details
- [x] Chips and filters combine; price formatted "PKR 2,500"
- [x] Upload rejects non-images and oversize files

## Phase 2 — Depth

**Deliverables**

- [ ] Edit, delete, mark as sold; "My listings" *(delete, mark as sold and My listings done for Assignment 3; edit still to do)*
- [ ] Seller profile card with verified badge + contact preference
- [ ] FYP/ESE Hardware fields: component list, project type, hardware condition
- [ ] Auto-archive stale listings

**QA gate (plus the QA checklist in PROJECT_PLAN §5)**

- [x] Only seller can edit/mark sold; Sold badge, dropped from default results *(mark sold verified; edit not built yet)*
- [ ] Contact info respects seller's privacy preference

## Phase 3 — Integration & hardening

**Deliverables**

- [x] SkillSwap & Team Finder: offer / request / team posts, search by skill, contact flow
- [x] `searchProvider`, `notify()` on interest, ReportButton, moderation hooks *(SkillSwap; `summaryProvider` not needed)*
- [ ] Image compression + lazy loading; tests

**QA gate (plus the QA checklist in PROJECT_PLAN §5)**

- [ ] < 3 s on throttled mobile with 50+ listings
- [x] SkillSwap posts in global search
- [x] Moderator-hidden items unreachable by URL for students *(items and skill posts)*

## API endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/marketplace/items | verified | Query: `q` (title/description), `category` (electronics, books, hostel, fyp, other), `condition` (new, like-new, good, used), `minPrice`, `maxPrice`, `status` (available default, sold, all), `sort` (newest, price-asc, price-desc), `mine=true`, `limit`. Returns `{ items, total }` |
| POST | /api/marketplace/items | verified | Post an Item: multipart (`title, description, category, condition, price` + up to 3 `photos`: JPEG/PNG/WebP, `MAX_UPLOAD_MB` each, random file names) or JSON. The signed-in user is the seller. 400 with per-field `details` |
| GET | /api/marketplace/items/:id | verified | `{ item, isSeller, contacted, interestCount? }` (count only for the seller). Hidden items 404 for students |
| PATCH | /api/marketplace/items/:id/status | seller | `{ status: 'available' \| 'sold' }`; others 403 |
| DELETE | /api/marketplace/items/:id | seller / admin | Removes the listing and its photo files; others 403 |
| POST | /api/marketplace/items/:id/interest | verified | "Contact Seller": notifies the seller once per buyer; 409 on your own or a sold item |
| GET | /api/marketplace/skills | verified | SkillSwap list. Query: `kind` (offer, request, team), `skill`, `q`, `mine=true`, `limit` (max 60). Closed posts only with `mine`. Returns `{ posts, total, topSkills }` |
| POST | /api/marketplace/skills | verified | New post `{ kind, title, description, skills, contactPreference }`; owner comes from the session; 409 at 20 open posts |
| GET | /api/marketplace/skills/:id | verified | `{ post, isOwner, contacted, interestCount? }`. Hidden posts 404 for students |
| PATCH | /api/marketplace/skills/:id | author | Edit fields or `status` (open/closed); everyone else, moderators included, gets 403 |
| DELETE | /api/marketplace/skills/:id | author / admin | 204 |
| POST | /api/marketplace/skills/:id/interest | verified | Contact: notifies the author once per person; 409 on your own or a closed post |

## Models

- `marketplace_items` (`Item`): title, description, category, condition, price (PKR, index), photos[], status
  (`available`/`sold`), sellerId, sellerName, sellerVerified, sellerDepartment, sellerBatch, interestedIds (never sent to
  clients), hidden, isSample, timestamps.

- `marketplace_skillposts` (`SkillPost`): kind (offer/request/team), title, description, skills[] (lowercase, max 8),
  contactPreference (in-app/email/phone), status (open/closed), ownerId, ownerName, ownerVerified, interestedIds (never
  sent), hidden, isSample, timestamps.

## Deviations from the Assignment 2 design

- Listings without a photo show a tinted category tile with an icon (the prototype's coloured blocks) instead of WF-04's grey
  "Image placeholder".
- Added a "Sort by" control and a "My listings only" checkbox to the filters; filters apply on change.
- Contact Seller sends the seller an in-app notification (there is no chat yet, see the SRS future work); the button then
  reads "Seller notified".
- Post an Item is not in the wireframes; it uses the design system's form pattern with photo previews.

## Known issues

- SkillSwap `contactPreference` (email / phone) is shown as the author's preference only; no address or number is ever
  returned by the API (privacy rule), so contact always starts with the in-app notification.
- SkillSwap has no chat or reply thread yet: the author is notified and answers outside the app.
- Closed SkillSwap posts are listed only under "My posts"; there is no auto-archive.

## QA log

| Date | Gate | Tester | Result | Issues |
|------|------|--------|--------|--------|
| 2026-12-03 | QA-1 (Phase 1) | Musa | Pass: chips, filters, price range and sort verified as database queries; photo upload (PNG stored and served, .txt and 6 MB rejected, no leftover files); contact seller once; seller-only sold/delete with photo cleanup; `npm run smoke` marketplace section; pages at 1440/768/375 compared with WF-04 and the prototype. 14 server + 6 client tests. | Edit listing and contact preference are Phase 2 |
| 2026-12-09 | QA-3 (SkillSwap, automated) | Omer | Server 38 + client 9 SkillSwap tests pass with in-memory models; sample posts seeded into a real MongoDB; `npm run smoke` now checks post, skill filter, contact-once, author-only edit/close/delete. Browser pass at 1440/768/375 and a smoke run against a live server still to do. | None known |

## Session log

> Newest at the bottom. One entry per Claude/dev session: what was done, what is next, blockers.

| Date | Dev | Done | Next / blockers |
|------|-----|------|-----------------|
| 2026-12-03 | Musa | Phase 1 built: Item model, search/chips/filters/sort API, photo upload, details, mark sold, delete, Contact Seller with notify, providers, seed (prototype items); Student Marketplace, Product Details, Post an Item pages. | Review Hub Phase 1 (Assignment 3) |
| 2026-12-09 | Omer | SkillSwap & Team Finder: model, list/create/edit/close/delete/contact API, 20-open-post cap, search + moderation + delete-my-data hooks, 6 sample posts; client list (tabs, search, skill chips), post/edit form, detail page; server and client tests. | Musa review; browser check on the deployed site |
