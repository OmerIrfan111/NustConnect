# NUSTConnect: Project Status

> Updated on `main` when a stage gate passes or something significant changes. Day-to-day progress lives in
> `docs/modules/<slug>/README.md`. The roadmap is in `docs/PROJECT_PLAN.md` §3.

## Current stage: **Stage 1: verify the built modules** (Stage 0 housekeeping done 2026-12-02)

## Milestones

| Stage | Tag | Status | Date |
|-------|-----|--------|------|
| Repo + planning docs | — | ✅ Done | 2026-11-23 |
| Base version (client core, server core, UI kit, tooling) | `v0.1-base` | ✅ Done | 2026-11-25 |
| 0: Housekeeping (single developer) | — | ✅ Done | 2026-12-02 |
| 1: Verify built modules on a real DB + tech debt | `v0.2-verified` | ⏳ Next | |
| 2: RideShare & Trips | `v0.3-rideshare` | ⬜ | |
| 3: Marketplace & SkillSwap | `v0.4-marketplace` | ⬜ | |
| 4: Review Hub & Opportunities | `v0.5-reviews` | ⬜ | |
| 5: Integration & release | `v1.0` | ⬜ | |

## Modules

| Module | Phase 1 | Phase 2 | Phase 3 | Verified on real DB + browser |
|--------|---------|---------|---------|-------------------------------|
| auth | ✅ built | ✅ built | ✅ built | ⬜ |
| dashboard | ✅ built | ✅ built | ✅ built | ⬜ |
| admin | ✅ built | ✅ built | ✅ built | ⬜ |
| lostfound | ✅ built | ✅ built | ✅ built | ⬜ |
| support | ✅ built | ✅ built | ✅ built | ⬜ |
| campus | ✅ built | ✅ built | ✅ built | ⬜ |
| rideshare | ⬜ | ⬜ | ⬜ | ⬜ |
| marketplace | ⬜ | ⬜ | ⬜ | ⬜ |
| reviews | ⬜ | ⬜ | ⬜ | ⬜ |

Legend: ⬜ not started · ⏳ in progress · ✅ done

**Automated checks on `main` (2026-12-02):** lint clean · 17 tooling tests · 223 client tests · 234 server tests · build OK.
All tests use mocked models.

## Tech debt (Stage 1)

- `campus`, `lostfound` and `support` reach `dashboard/notify` through a `path.resolve` workaround. Make it a sanctioned contract import.
- Landing page and shell use local button and card styles instead of the `@core/ui` kit.
- Route tests print harmless network errors from real pages calling the API in jsdom.
- No scheduler for the dashboard email digest and campus bill reminders.

## Decisions log

| Date | Decision |
|------|----------|
| 2026-11-23 | Repo initialised. Word/PDF docs converted to Markdown in `docs/`. Originals kept outside git. |
| 2026-11-25 | Base merged into `main` (PRs #1, #3, #6). Tagged `v0.1-base` retroactively on 2026-12-02 at `d4b858e`. |
| 2026-11-26 | `auth`, `dashboard`, `admin`, `lostfound`, `support`, `campus` merged (PRs #2, #4, #5, #9, #10, #11). |
| 2026-12-02 | Single developer from now on. Ownership split, CODEOWNERS, path-ownership CI check and cross-testing removed. Modular architecture and import-boundary lint kept. New roadmap in `PROJECT_PLAN.md`. Merged branches deleted from GitHub. |
