# CLAUDE.md: instructions for every Claude session on NUSTConnect

One developer (Musa Nadeem) builds this project, one session at a time. There is no ownership split: any file may change.
The rules below keep the code modular, private and shippable.

## 1. Start of every session (do this first)

1. `git fetch` and `git status -sb`. Check `git config user.email` is the developer's real GitHub email (never a placeholder such as
   `your-email@example.com`; commits with an unknown email do not count on the profile). Note the current branch:
   - `main`: always runnable. Start new work on a branch (see `CONTRIBUTING.md`) unless the user says otherwise.
   - `module/<slug>`: you are building or fixing that module. Read `docs/modules/<slug>/README.md`.
   - `fix/<topic>` or `chore/<topic>`: a focused change; confirm the scope with the user if unclear.
2. Read `docs/STATUS.md` (current stage) and the matching stage in `docs/PROJECT_PLAN.md` §3.
3. For module work, read the module README's **Current state**, **Known issues** and **Session log** before changing anything.
4. Before building UI, read `docs/DESIGN.md` and open the matching wireframe / hi-fi / prototype screen in `docs/design/`.

## 2. Architecture rules

1. **One folder per module.** Module code lives in `client/src/modules/<slug>/` and `server/src/modules/<slug>/`, notes in
   `docs/modules/<slug>/README.md`. Prefer keeping a change inside one module.
2. **No central lists.** Modules are auto-discovered (client: `modules/*/module.config.js`; server: `modules/*/index.js`). Routes,
   sidebar items, slots and API routers are declared in the module's manifest, never in a shared table.
3. **Modules never import each other.** Coupling goes through `docs/CONTRACTS.md` (server registry members such as
   `searchProvider`, `notify()`, `moderationHooks`) or route-path links (`/bills/:id`). ESLint enforces it. The only allowed
   cross-module imports are the session contract (`client/src/modules/auth/useAuth.js`, `server/src/modules/auth/session.js`)
   and `server/src/modules/dashboard/notify.js`.
4. **Core is shared code.** `client/src/core/`, `server/src/core/`, root configs and `.github/` may be edited directly, but a core
   change must keep every module's tests green. If it changes a contract, update `docs/CONTRACTS.md` in the same commit.
5. **DB collections are prefixed with the module slug** (`rideshare_rides`). Seeds live in `server/src/modules/<slug>/seed.js`.
6. **Privacy rules are hard requirements.** Help-box data stores no user id. Complaints are visible only to the owner and staff.
   Lost & Found matching keywords are masked and never returned. User lookup never returns email or phone. Reviewer identity is never exposed.

## 3. Stack and conventions

- **JavaScript** (no TypeScript). Client: **React + Vite + React Router**. Server: **Node + Express + Mongoose** on MongoDB.
- npm workspaces: `client/` and `server/`. Client on 5173, server on 5000. Node 20.19+.
- Install with **`npm ci`** (plain `npm install` rewrites `package-lock.json` on some machines). Add a dependency with
  `npm install <pkg> -w client|server` and commit the lockfile in the same commit.
- Auth is JWT in an httpOnly cookie. In dev, `VITE_DEV_FAKE_AUTH=true` signs in the demo user "Ahmed Khan"; `VITE_DEV_FAKE_ROLE`
  switches the role.
- **Use the core HTTP client** (`@core/api/http.js`) for every API call. Auth uses a CSRF double-submit cookie: axios echoes
  `XSRF-TOKEN` as `X-XSRF-TOKEN`, and `requireAuth` / `requireRole` refuse a state-changing request without it. Raw `fetch`
  calls would be rejected. API errors are `{ status, message, error, details? }`.
- Uploads: multer writes to the local `/uploads` folder (gitignored), then **always** pass the file through
  `core/storage.js` (`saveUpload` / `saveUploads` / `removeUpload`). With `CLOUDINARY_URL` set (production) it moves the file to
  Cloudinary; never build `/uploads/...` URLs by hand. Email uses nodemailer; the console mailer in dev.
- Styling: theme tokens from `client/src/core/theme/tokens.css` only. Never hard-code hex values or font sizes. Use the UI kit
  (`@core/ui`: Button, Input, Card, Badge, StarRating, Tabs, …) before writing your own.
- Every list and form has loading, empty and error states. Every page works at 1440, 768 and 375 px. Sample data is labelled.
- **Tests must not need a database or other modules.** Mock your own Mongoose models in memory. Never assert on text another
  module renders. Build per-role apps with `jest.resetModules()` + env, and allow generous timeouts for multi-module tests.
  Unit tests are not enough for a QA gate: also verify against a real MongoDB and in a browser (`PROJECT_PLAN.md` §5).
- Write Markdown as UTF-8. Prefer the Write/Edit tools over long shell heredocs.

## 4. Modules

| Module | Slug / branch | Client routes | API / collections | State |
|--------|---------------|---------------|-------------------|-------|
| Auth & Profiles | `auth` | /login /register /verify /forgot-password /profile /settings | `/api/auth`, `auth_*` | Built |
| Dashboard, Notifications & Search | `dashboard` | /dashboard /notifications /search | `/api/dashboard`, `dashboard_*` | Built |
| Admin, Moderation & Donations | `admin` | /admin/* /donations/* | `/api/admin`, `admin_*` | Built |
| RideShare & Trips/Meetups | `rideshare` | /rides/* /trips/* | `/api/rideshare`, `rideshare_*` | To build |
| Marketplace, FYP/ESE Hardware & SkillSwap | `marketplace` | /marketplace/* /skillswap/* | `/api/marketplace`, `marketplace_*` | Phase 1 + SkillSwap built; FYP/ESE hardware and Phase 2 to build |
| Review Hub & Opportunities | `reviews` | /reviews/* /opportunities /alumni | `/api/reviews`, `reviews_*` | To build |
| Lost & Found | `lostfound` | /lost-found/* | `/api/lostfound`, `lostfound_*` | Built |
| Complaints, Help Box & FAQ | `support` | /complaints/* /help-box /faq/* | `/api/support`, `support_*` | Built |
| Campus Map & Guide + Bill Splitting | `campus` | /map /guide /bills/* | `/api/campus`, `campus_*` | Built |

"Built" means Phases 1–3 are implemented with mocked-model tests; real-DB and browser verification is Stage 1 of the plan.

## 5. End of every session (do this before stopping)

1. Append to the **Session log** in `docs/modules/<slug>/README.md` (or `client/src/core/README.md` / `server/src/core/README.md`
   for core work): date, what was done, what is next, blockers.
2. Tick completed deliverables and QA bullets in that file.
3. Run `npm run check` if code changed. Commit with a clear message (`<slug>: …`, `core: …`, `docs: …`).
   Don't push or merge unless the user asks.
4. **Never rewrite shared history.** No force-push to `main` or to a branch someone else uses without the maintainer's explicit
   agreement (history on `main` was rewritten once, on 2026-12-09, to fix author emails). Prefer a new commit.
5. **No AI attribution:** never add `Co-Authored-By: Claude` trailers, "Generated with Claude Code" lines, or any other AI
   attribution to commits, PRs or issues. Commits are authored only by the developer's own git identity.
6. Update `docs/STATUS.md` only when a stage gate passes or the plan changes.

## 6. Where things are

| Need | File |
|------|------|
| Roadmap, stage checklists, QA checklist | `docs/PROJECT_PLAN.md` |
| Current stage and module status | `docs/STATUS.md` |
| Deployment (Render, Atlas, Cloudinary, Brevo) | `docs/DEPLOYMENT.md`, `render.yaml` |
| Requirements (FR-1 to FR-17, NFRs, roles, sitemap) | `docs/REQUIREMENTS.md` |
| Design tokens, typography, components, screens, journeys | `docs/DESIGN.md` |
| Contracts between modules (client manifest + server registry) | `docs/CONTRACTS.md` |
| Branching, commits, merging | `CONTRIBUTING.md` |
| Client core / server core internals | `client/src/core/README.md`, `server/src/core/README.md` |
| Wireframes, hi-fi screens, design board, prototype | `docs/design/` (`prototype/index.html` opens in a browser) |
| Figma source | https://www.figma.com/design/w48djUFeKM5mkgF7JCW7bu |
