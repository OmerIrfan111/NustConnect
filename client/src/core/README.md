# client/src/core: shared client core

Theme, shells, router, module registry, landing and static pages. Shared by every module: a change here must keep all module
tests green (`CLAUDE.md` §2). The UI kit lives in `core/ui/` (`import { Button, Card } from '@core/ui'`; demo at `/dev/ui`).

## Layout

| Path | What it is |
|------|------------|
| `theme/tokens.css` | **The one theme file.** Every colour, font size, radius, shadow and spacing token (`--nc-*`). |
| `theme/global.css` | Schibsted Grotesk and IBM Plex Mono, reset, base element styles. Imported once in `main.jsx`. |
| `modules/registry.js` | Globs `src/modules/*/module.config.js` and builds `registry.{nav, routes, publicRoutes, adminRoutes, slots}`. |
| `router/routes.jsx` | Builds the React Router tree from the registry. `router/guards.jsx` holds `RequireAuth`, `RequireRole` and `AdaptiveLayout`. |
| `layouts/` | `VisitorLayout` (top nav + footer), `AppShell` (sidebar + top bar + content), `Sidebar`, `Topbar`, `Footer`. |
| `landing/` | The landing page: three full-screen sections over a fixed 3D robot. Copy is in `content.js`, scroll and typing hooks in `motion.js`. |
| `robot/` | The 3D robot, also used by the login pages and the dashboard. `Robot.jsx` loads the three.js scene (`robotScene.js`) on demand. The ring colours are the `--nc-ring-*` tokens. |
| `ui/` | The UI kit. Modules may reuse its styles with `composes: … from '../../../core/ui/Button.module.css'`. `Ruled.module.css` holds the shared grid and list. |
| `motion.js` | `prefersReducedMotion()`. |
| `pages/` | `Placeholder` (used by every module stub), About, Contact, Privacy, 404, 403, loading. |
| `brand/Logo.jsx` | Logo and logo mark. |
| `api/http.js` | Shared axios instance (`/api`, cookies, normalised errors). |

## For module owners — how to build your module

1. Everything you write goes in `client/src/modules/<slug>/`. Start by replacing the `placeholder(...)` components in your
   `module.config.js` with real pages (`pages/FindRide.jsx` and so on). Lazy-load big pages:
   `component: lazy(() => import('./pages/FindRide.jsx'))`. Core wraps every route in `<Suspense>`.
2. Manifest route options:

   | Key | Meaning |
   |-----|---------|
   | `routes[]` | Signed-in only, rendered inside the AppShell. Guests are redirected to `/login?next=…`. |
   | `publicRoutes[]` | Guests allowed. `layout: 'adaptive'` (default) shows the AppShell when signed in and the visitor shell otherwise. `'visitor'` always uses the top-nav shell. `'bare'` uses no shell (for example a full-screen login, UI-06). |
   | `adminRoutes[]` | Admin/moderator only, rendered inside the admin module's layout. |
   | `roles: [...]` | On any route: shows a 403 unless the user has one of these roles. |
   | `title` | Sets the browser tab title. |
   | `nav[]` | Sidebar entries: `{ label, path, icon, group, order, roles? }`. `group` is a key of `NAV_GROUPS` in `modules/registry.js` (`home`, `travel`, `trade`, `learn`, `support`, `account`). `icon` is a `lucide-react` component. |
3. Imports you may use from core: `@core/api/http.js`, `@core/pages/Placeholder.jsx`, `@core/ui`
   and tokens via CSS variables. Use CSS modules (`Thing.module.css`) next to your components, with tokens only.
4. Auth: `import { useAuth } from '../auth/useAuth.js'` (the one allowed cross-module import). It returns
   `{ user, isAuthenticated, login, logout }`.
5. Never import from another module's folder. Link to it by path (`<Link to="/bills/123">`).

## Dev fake auth

Set these in the **repo-root** `.env` (Vite reads env from the root via `envDir: '..'`):

```
VITE_DEV_FAKE_AUTH=true      # sign in as demo user "Ahmed Khan" on load
VITE_DEV_FAKE_ROLE=student   # student | alumni | moderator | admin
```

With fake auth off, protected routes redirect to the `/login` placeholder. In dev, that page has a
"continue as demo user" button.

## Running

From the repo root: `npm ci`, then `npm run dev` (client on http://localhost:5173, API proxied to :5000) and
`npm test -w client` for the Vitest suite.

## Known debt

- None open.

## Session log

| Date | Dev | Done | Next / blockers |
|------|-----|------|-----------------|
| 2026-11-23 | Musa | Vite + React scaffold, tokens + Inter, module registry + 9 client stubs, auth stub with fake auth, router + guards, VisitorLayout, AppShell (manifest sidebar, top bar slots, profile menu, mobile drawer), landing page (UI-01, 1440/768/375), About/Contact/Privacy/404/403, http client, 15 tests | Swap landing/shell buttons and cards to the `core/ui` kit after Base-3. Wire `npm run setup && npm run dev` once root workspace + server exist. Run the QA gate 0 no-conflict test. |
| 2026-11-23 | Musa | Moved the last rgba colours into tokens (all colours now come from `tokens.css`). Added QA gate 0 tests: every sidebar item opens its placeholder with fake auth, and every protected route redirects guests to /login. 67 tests green, build clean. Pushed `base/client`. | Base-1 is done. Remaining gate-0 items need Base-2/Base-3: one-command setup, CI, and the three-branch no-conflict merge test. |
| 2026-12-02 | Musa | Docs: core is shared code now (single developer), removed base-phase handoff notes. | Stage 1: switch landing/shell to `@core/ui`. |
| 2026-12-20 | Musa | Landing, visitor header, About, Contact, 403, 404 and Placeholder use `@core/ui` Button and Card. `npm run build` always makes a production build, whatever `NODE_ENV` in `.env` says. Profile button has a name for screen readers. | — |
| 2026-12-22 | Omer | Landing page redesign: 3D robot (three.js, own chunk), paper background with grid lines, working search box, service carousel, "How it works" steps, announcement bar. Replaces the navy hero, sample cards and "Popular campus services". Checked in Chrome from 320 to 1920 px, with reduced motion, and as a production build under the CSP. | Review and merge `chore/landing-robot`. |
| 2026-12-22 | Omer | The whole site now uses the landing page design: new tokens and fonts, square ink buttons, paper sidebar in named groups, ruled grids instead of shadowed cards, `FilterPanel`, robot on the login pages and dashboard. Navy and Inter are gone. Every page checked in Chrome at 1440, 768 and 375 px (189 views): no overflow, no text under WCAG AA contrast. Also fixed a duplicate React key on admin Analytics. | Review and merge `chore/site-redesign` (it contains `chore/landing-robot`). |
| 2026-12-22 | Omer | The sidebar keeps its scroll position between the private and public shells. The robot starts when the page is idle and compiles one material at a time, and the landing headline shows from the first paint: Lighthouse mobile on `/` went from 49 to 72 (largest paint about 5 s to 0.8 s). `robots.txt` added (SEO 100). No layout jump on Review Hub. Every main button is ink. | The robot is still the main cost on `/`. |
