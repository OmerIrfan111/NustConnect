# NUSTConnect

**One campus. One community. Everything connected.**

A NUST-only student community platform that brings everyday campus services into one verified ecosystem: RideShare,
Review Hub, Marketplace, Lost & Found, Complaint Tracker, Anonymous Help Box & FAQ, Campus Map, Bill Splitting,
Opportunities, Trips & Meetups, SkillSwap and Donations.

CS344 Web Engineering semester project. Maintained and developed by **Muhammad Musa Nadeem**. Earlier contributions by
Muhammad Omer Irfan and Ali Abdullah Wasif are in the git history (see `docs/PROJECT_PLAN.md` §7).

## Stack

React (Vite) + React Router · Node.js + Express · MongoDB (Mongoose) · npm workspaces (`client/`, `server/`)

## Status

See [`docs/STATUS.md`](docs/STATUS.md) for the current phase.

## Run it

**Requirements:** Node.js 20.19 or newer, npm, and MongoDB 6+ (local install, Docker, or a free Atlas cluster).

```bash
# 1. MongoDB (skip if you already have one). With Docker:
docker run -d --name nustconnect-mongo -p 127.0.0.1:27017:27017 mongo:7

# 2. Configuration
cp .env.example .env        # defaults work for a local MongoDB on 27017; set MONGODB_URI otherwise
                            # Windows: copy .env.example .env   (PowerShell: Copy-Item .env.example .env)

# 3. Install, load the sample data, start
npm ci                      # client + server, exactly from the lockfile (npm workspaces)
npm run seed -- all         # demo accounts and sample data for every module
npm run dev                 # client http://localhost:5173 · API http://localhost:5000
```

Open http://localhost:5173 and sign in with a demo account (password `Demo12345`, set `SEED_DEMO_PASSWORD` to change it):

| Role | Email |
|------|-------|
| Student | `demo.student@students.nust.edu.pk` |
| Alumni | `demo.alumni@students.nust.edu.pk` |
| Moderator | `demo.moderator@nust.edu.pk` |
| Admin | `demo.admin@nust.edu.pk` |

New accounts can register with any `@nust.edu.pk` or `@students.nust.edu.pk` email; the verification email is printed in the
server console in development (no SMTP needed).

**Ports in use?** Set `PORT` (API), `CLIENT_PORT` and `CLIENT_URL` in `.env`, for example `PORT=5050`, `CLIENT_PORT=5199`,
`CLIENT_URL=http://localhost:5199`. The Vite proxy follows `PORT`. Avoid ports that browsers block (for example 5060, 5061, 6000):
`fetch` refuses them with "bad port".

**Check it works:** with the app running, `npm run smoke` drives the real API and database (sign-in, every role, all
modules, privacy rules) and prints a pass / fail line per check.

| Command | What it does |
|---------|--------------|
| `npm run dev` | Client + server together with reload |
| `npm run seed -- all` | (Re)load sample data and demo accounts (`-- <module>` for one module). Only sample rows are replaced |
| `npm run smoke` | End-to-end checks against the running app and database |
| `npm test` | Client (Vitest) and server (Jest) unit / API tests, no database needed |
| `npm run lint` | ESLint, including the rule that modules may not import each other |
| `npm run check` | Lint + tooling tests + all tests |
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
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Free hosting: Render + MongoDB Atlas + Cloudinary + Brevo |
| [docs/TEAM_TASKS.md](docs/TEAM_TASKS.md) | Tasks for Omer and Ali |
| [docs/modules/](docs/modules/) | Per-module scope, checklist and session log |
| [docs/design/](docs/design/) | Wireframes, hi-fi screens, design board, clickable prototype |

Figma: https://www.figma.com/design/w48djUFeKM5mkgF7JCW7bu

## Modules

| Module | Slug | State |
|--------|------|-------|
| Auth & Profiles | `auth` | Built (Phases 1–3) |
| Dashboard, Notifications & Search | `dashboard` | Built (Phases 1–3) |
| Admin, Moderation & Donations | `admin` | Built (Phases 1–3) |
| RideShare & Trips/Meetups | `rideshare` | Find / post rides, seat requests (Phase 1) |
| Marketplace, FYP/ESE Hardware & SkillSwap | `marketplace` | Listings with photos, filters, sold / delete (Phase 1) |
| Review Hub & Opportunities | `reviews` | Reviews, ratings, Popular on campus (Phase 1) |
| Lost & Found | `lostfound` | Built (Phases 1–3) |
| Complaints, Help Box & FAQ | `support` | Built (Phases 1–3) |
| Campus Map & Guide + Bill Splitting | `campus` | Built (Phases 1–3) |

See [`docs/PROJECT_PLAN.md`](docs/PROJECT_PLAN.md) for the roadmap.

*All data shown in designs and demos is sample data. Not officially affiliated with NUST.*
