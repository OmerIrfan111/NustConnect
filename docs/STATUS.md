# NUSTConnect: Project Status

> Updated on `main` when a stage gate passes or something significant changes. Day-to-day progress lives in
> `docs/modules/<slug>/README.md`. The roadmap is in `docs/PROJECT_PLAN.md` §3.

## Current stage: **development complete, ready to deploy** (2026-12-20). All nine modules are built. Next: first deployment (`docs/DEPLOYMENT.md`), then Stage 5 release checks.

## Milestones

| Stage | Tag | Status | Date |
|-------|-----|--------|------|
| Repo + planning docs | — | ✅ Done | 2026-11-23 |
| Base version (client core, server core, UI kit, tooling) | `v0.1-base` | ✅ Done | 2026-11-25 |
| 0: Housekeeping (single developer) | — | ✅ Done | 2026-12-02 |
| 1: Verify built modules on a real DB + tech debt | `v0.2-verified` | ⏳ Built; manual checks below remain | |
| 2: RideShare & Trips | `v0.3-rideshare` (not tagged yet) | ✅ Built | 2026-12-20 |
| 3: Marketplace & SkillSwap | `v0.4-marketplace` (not tagged yet) | ✅ Built | 2026-12-20 |
| 4: Review Hub & Opportunities | `v0.5-reviews` (not tagged yet) | ✅ Built | 2026-12-20 |
| 5: Integration & release | `v1.0` | ⬜ | |

## Modules

| Module | Phase 1 | Phase 2 | Phase 3 | Verified on real DB + browser |
|--------|---------|---------|---------|-------------------------------|
| auth | ✅ built | ✅ built | ✅ built | ⏳ API + browser ✅, see module QA log |
| dashboard | ✅ built | ✅ built | ✅ built | ⏳ API + browser ✅, see module QA log |
| admin | ✅ built | ✅ built | ✅ built | ⏳ API + browser ✅, see module QA log |
| lostfound | ✅ built | ✅ built | ✅ built | ⏳ API + browser ✅, see module QA log |
| support | ✅ built | ✅ built | ✅ built | ⏳ API + browser ✅, see module QA log |
| campus | ✅ built | ✅ built | ✅ built | ⏳ API + browser ✅, see module QA log |
| rideshare | ✅ built | ✅ built | ✅ built | ✅ smoke + browser |
| marketplace | ✅ built | ✅ built | ✅ built | ✅ smoke + browser |
| reviews | ✅ built | ✅ built | ✅ built | ✅ smoke + browser |

Legend: ⬜ not started · ⏳ in progress · ✅ done

**Checks (2026-12-20):** lint clean · tooling tests pass · 323 client · 403 server tests · build OK.
**Real stack:** `npm run smoke` 143/143 against MongoDB. Email verification and password reset checked end to end with the
console mailer (links work once only). New pages checked at 1440 / 768 / 375 px: no console errors, no horizontal scroll.
**Lighthouse mobile (production build on localhost, simulated slow 4G):**

| Page | Performance | Accessibility | Largest paint |
|------|-------------|---------------|---------------|
| / | 94 | 96 | 2.5 s |
| /dashboard | 94 | 100 | 2.6 s |
| /rides | 92 | 100 | 2.8 s |
| /marketplace | 92 | 100 | 2.8 s |
| /reviews | 92 | 100 | 2.8 s |
| /map | 86 | 100 | 3.3 s (over the 3 s target: the map library) |

## Still open

- Keyboard and screen-reader pass by hand.
- Real email delivery through Brevo, and photo upload to Cloudinary: only testable once deployed.
- Marketplace load time with 50+ listings on throttled mobile.
- Campus map with the tile server blocked (fallback list), by hand.

**Fixed in Stage 1 so far:** dev ports configurable (`CLIENT_PORT`, `PORT`); demo account per role (`npm run seed -- auth`);
real-stack smoke test; per-session rate limiting + `TRUST_PROXY`; a 429 or outage no longer signs users out; tests no
longer read the developer's `.env`; flaky dashboard test; `notify()` is a sanctioned contract import (no lint workaround); horizontal scroll on /profile, /complaints/new and admin pages.

## Decisions log

| Date | Decision |
|------|----------|
| 2026-11-23 | Repo initialised. Word/PDF docs converted to Markdown in `docs/`. Originals kept outside git. |
| 2026-11-25 | Base merged into `main` (PRs #1, #3, #6). Tagged `v0.1-base` retroactively on 2026-12-02 at `d4b858e`. |
| 2026-11-26 | `auth`, `dashboard`, `admin`, `lostfound`, `support`, `campus` merged (PRs #2, #4, #5, #9, #10, #11). |
| 2026-12-02 | Single developer from now on. Ownership split, CODEOWNERS, path-ownership CI check and cross-testing removed. Modular architecture and import-boundary lint kept. New roadmap in `PROJECT_PLAN.md`. Merged branches deleted from GitHub. |
| 2026-12-03 | Global API rate limit counts per session (hashed cookie), guests per IP, under a 5000-per-IP ceiling; `TRUST_PROXY` for reverse proxies. Only a 401 signs a user out. Tests never read the local `.env`. |
| 2026-12-03 | Local dev runs on 5050 / 5199 / MongoDB 27018 (Docker `nustconnect-mongo`) beside the Lab 9 app; defaults stay 5000 / 5173 / 27017. |
| 2026-12-04 | Assignment 3: RideShare, Marketplace and Review Hub Phase 1 built; WCAG AA contrast on all 41 pages; README verified on a fresh clone; report (6 pages + appendix) and submission zip built outside the repo. |
| 2026-12-09 | OCR removed from Lost & Found (tesseract.js too heavy for free hosting). Matching uses text fields and masked keywords. |
| 2026-12-09 | Deployment: one Render free web service serves API + built client (same origin). MongoDB Atlas M0, Cloudinary for uploads (`core/storage.js`), Brevo SMTP. Guide in `docs/DEPLOYMENT.md`. |
| 2026-12-20 | Daily jobs run inside the server (`core/scheduler.js`, `dailyJobs` manifest member) with the last run stored in MongoDB, because the free host sleeps. Responses are compressed. |
| 2026-12-20 | Demo accounts have email notifications off: their mailboxes do not exist, so digests to them would bounce. |
| 2026-12-22 | Hosting moves to Azure App Service (one Linux web app, same design as on Render). Atlas, Cloudinary and Brevo stay. |
