# <Module name> (`<slug>`)

> Module notes: scope, checklists, known issues and session log. Work happens on `module/<slug>` branches (`CONTRIBUTING.md`).
> Claude sessions: read this first, and append to the **Session log** before ending.
> Copy this template to `docs/modules/<slug>/README.md` and fill in the `<...>` parts.

| | |
|-|-|
| Branch | `module/<slug>` |
| Folders | `client/src/modules/<slug>/`, `server/src/modules/<slug>/`, `docs/modules/<slug>/` |
| Requirements | <FR-x, NFRs> |
| Design | <wireframe / hi-fi / prototype screens, or "follow the design system"> |
| Client routes | <paths> |
| API prefix | `/api/<slug>/*` |
| Collections | `<slug>_...` (always prefixed with the slug) |
| Contracts provided | <searchProvider, summaryProvider, moderationHooks, notify use, ...> |
| Contracts consumed | <what you call, through the registry or by route path> |

Roadmap: `docs/PROJECT_PLAN.md` §3. Contracts: `docs/CONTRACTS.md`.

## Current state

**Phase:** <not started | 1 | 2 | 3>
**Next step:** <one line>

## Phase 1 — Core

**Deliverables**

- [ ] <copy from PROJECT_PLAN.md>

**QA gate (plus the QA checklist in PROJECT_PLAN §5)**

- [ ] <copy the QA-1 bullets>

## Phase 2 — Depth

**Deliverables**

- [ ] <...>

**QA gate**

- [ ] <...>

## Phase 3 — Integration & hardening

**Deliverables**

- [ ] <...>

**QA gate**

- [ ] <...>

## API endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| | | | |

## Models

_Each Mongoose model: collection name, key fields, indexes._

## Known issues

_None yet._

## QA log

| Date | Gate | Tester | Result | Issues |
|------|------|--------|--------|--------|
| | | | | |

## Session log

> Newest at the bottom. One entry per Claude/dev session: what was done, what is next, blockers.

| Date | Dev | Done | Next / blockers |
|------|-----|------|-----------------|
| | | | |
