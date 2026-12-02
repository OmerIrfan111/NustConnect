# NUSTConnect

**One campus. One community. Everything connected.**

A NUST-only student community platform that brings everyday campus services into one verified ecosystem: RideShare,
Review Hub, Marketplace, Lost & Found (with OCR), Complaint Tracker, Anonymous Help Box & FAQ, Campus Map, Bill Splitting,
Opportunities, Trips & Meetups, SkillSwap and Donations.

CS-313 Web Engineering semester project. Maintained and developed by **Muhammad Musa Nadeem**. Earlier contributions by
Muhammad Omer Irfan and Ali Abdullah Wasif are in the git history (see `docs/PROJECT_PLAN.md` §7).

## Stack

React (Vite) + React Router · Node.js + Express · MongoDB (Mongoose) · npm workspaces (`client/`, `server/`)

## Status

See [`docs/STATUS.md`](docs/STATUS.md) for the current phase.

## Run it

Requirements: Node 20.19 or newer, and a MongoDB (local, or a free Atlas cluster).

```bash
cp .env.example .env        # then edit MONGODB_URI if yours is not on localhost
npm ci                      # installs the client and the server exactly from the lockfile (npm workspaces)
npm run dev                 # client on http://localhost:5173, API on http://localhost:5000
```

With `VITE_DEV_FAKE_AUTH=true` (the default in `.env.example`) you are signed in as the demo user "Ahmed Khan"; change
`VITE_DEV_FAKE_ROLE` to try the other roles. In development the server also starts without MongoDB (`/api/health` then
shows `db: "disconnected"`), and emails are printed to the server console instead of being sent.

| Command | What it does |
|---------|--------------|
| `npm run dev` | Client + server together with reload |
| `npm test` | Client (Vitest) and server (Jest) tests |
| `npm run lint` | ESLint, including the rule that modules may not import each other |
| `npm run test:tooling` | Tests for the import-boundary lint rule |
| `npm run check` | Lint + tooling tests + all tests (run this before a PR) |
| `npm run format` | Prettier |
| `npm run seed -- all` | Load demo data (`-- <slug>` for one module) |
| `npm run build` | Production build of the client |

The UI kit (buttons, inputs, badges, star rating, ...) is shown at `/dev/ui` while developing.

## Documentation

| Doc | What's in it |
|-----|--------------|
| [CLAUDE.md](CLAUDE.md) | Rules for every Claude Code session (read first) |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Branching, commits and merging |
| [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md) | Roadmap, stage checklists, QA checklist |
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | Proposal + SRS: FR-1 to FR-17, NFRs, sitemap |
| [docs/DESIGN.md](docs/DESIGN.md) | Design tokens, typography, components, screens, journeys |
| [docs/CONTRACTS.md](docs/CONTRACTS.md) | The interfaces modules use to talk to each other |
| [docs/STATUS.md](docs/STATUS.md) | Current stage and module status |
| [docs/modules/](docs/modules/) | Per-module scope, checklist and session log |
| [docs/design/](docs/design/) | Wireframes, hi-fi screens, design board, clickable prototype |

Figma: https://www.figma.com/design/w48djUFeKM5mkgF7JCW7bu

## Modules

| Module | Slug | State |
|--------|------|-------|
| Auth & Profiles | `auth` | Built, verification pending |
| Dashboard, Notifications & Search | `dashboard` | Built, verification pending |
| Admin, Moderation & Donations | `admin` | Built, verification pending |
| RideShare & Trips/Meetups | `rideshare` | Planned (Stage 2) |
| Marketplace, FYP/ESE Hardware & SkillSwap | `marketplace` | Planned (Stage 3) |
| Review Hub & Opportunities | `reviews` | Planned (Stage 4) |
| Lost & Found with OCR | `lostfound` | Built, verification pending |
| Complaints, Help Box & FAQ | `support` | Built, verification pending |
| Campus Map & Guide + Bill Splitting | `campus` | Built, verification pending |

See [`docs/PROJECT_PLAN.md`](docs/PROJECT_PLAN.md) for the roadmap.

*All data shown in designs and demos is sample data. Not officially affiliated with NUST.*
