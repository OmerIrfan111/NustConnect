# NUSTConnect: Project Status

> Updated on `main` when a stage gate passes or something significant changes. Day-to-day progress lives in
> `docs/modules/<slug>/README.md`. The roadmap is in `docs/PROJECT_PLAN.md` §3.

## Current stage: **Assignment 3 ready to submit** (2026-12-04, see `docs/ASSIGNMENT3.md`). After submission: Stage 1 tech debt, then Phase 2 of RideShare, Marketplace and Review Hub.

## Milestones

| Stage | Tag | Status | Date |
|-------|-----|--------|------|
| Repo + planning docs | — | ✅ Done | 2026-11-23 |
| Base version (client core, server core, UI kit, tooling) | `v0.1-base` | ✅ Done | 2026-11-25 |
| 0: Housekeeping (single developer) | — | ✅ Done | 2026-12-02 |
| 1: Verify built modules on a real DB + tech debt | `v0.2-verified` | ⏳ In progress | |
| 2: RideShare & Trips | `v0.3-rideshare` | ⬜ | |
| 3: Marketplace & SkillSwap | `v0.4-marketplace` | ⬜ | |
| 4: Review Hub & Opportunities | `v0.5-reviews` | ⬜ | |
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
| rideshare | ✅ built | ⬜ | ⬜ | ✅ Phase 1 (smoke + browser) |
| marketplace | ✅ built | ⏳ sold/delete done | ⬜ | ✅ Phase 1 (smoke + browser) |
| reviews | ✅ built | ⏳ ratings + one per user done | ⏳ anonymity done | ✅ Phase 1 (smoke + browser) |

Legend: ⬜ not started · ⏳ in progress · ✅ done

**Checks (2026-12-03):** lint clean · 9 tooling · 226 client · 243 server tests · build OK.
**Real stack:** `npm run smoke` 73/73 against a seeded MongoDB; signed-in browser sweep of every built page (student,
moderator/admin, guest) at 1440 / 768 / 375 px: no console or HTTP errors, no horizontal scroll after the fixes below.

## Tech debt (Stage 1)

- Landing page and shell use local button and card styles instead of the `@core/ui` kit.
- Route tests print harmless network errors from real pages calling the API in jsdom.
- No scheduler for the dashboard email digest and campus bill reminders.
- Seeded sample bill (`campus`) and complaint (`support`) belong to the old fake-auth id `demo-ahmed-khan`, so no real account sees them.
- Bill detail table is cramped at 375 px (S3).
- Still to verify by hand: email-link verification/reset via the console mailer, Lighthouse mobile ≥ 80, keyboard / screen-reader pass.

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
