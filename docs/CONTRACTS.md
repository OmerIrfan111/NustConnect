# NUSTConnect: Module Contracts

Contracts are the **only** coupling between modules. Modules never import each other's files (ESLint enforces this). They
use the members below, or link to each other by route path. Changing a contract's shape is allowed, but update this file and
every caller in the same commit, and keep all module tests green.

## 1. Module manifests (every module)

**Client:** `client/src/modules/<slug>/module.config.js` (default export), discovered by `client/src/core/modules/registry.js`.

```js
export default {
  slug: 'rideshare',                       // must equal the folder name
  title: 'RideShare & Trips',
  nav: [{ label: 'RideShare', path: '/rides', icon: Car, group: 'travel', order: 20 }],
  routes: [{ path: '/rides', component: lazy(() => import('./pages/FindRide.jsx')), title: 'Find a Ride' }],
  publicRoutes: [],                        // guests allowed (e.g. /map, /faq)
  adminRoutes: [{ label: 'Rides', path: '/admin/rides', component: AdminRides }],
  slots: {},
};
```

- Route objects are `{ path, component, title?, roles? }`. `component` is a React component (use `lazy()` for big pages).
  `routes[]` are signed-in only (AppShell); guests are redirected to `/login?next=…`.
- `publicRoutes[].layout`: `'adaptive'` (default: AppShell when signed in, visitor shell otherwise), `'visitor'` or `'bare'`.
- `adminRoutes[]` render inside the admin module's layout (moderators and admins only); `roles` narrows further.
- `nav[].icon` is a `lucide-react` component. `group` is one of the sidebar blocks in `NAV_GROUPS` (`registry.js`): `home`,
  `travel`, `trade`, `learn`, `support`, `account`; anything else lands under "More". `order` sorts inside the block. `roles` hides an item from other roles.
- Allowed `slots`: `topbarSearch` and `topbarNotifications` (provided by `dashboard`), `adminLayout` (provided by `admin`,
  must render `<Outlet />`).
- The registry reports slug/folder mismatches, duplicate paths and unknown slots; `registry.test.js` fails on them.

**Server:** `server/src/modules/<slug>/index.js`, discovered by `server/src/core/loader.js` and mounted at `/api/<slug>`.

```js
module.exports = {
  slug: 'rideshare',
  router,                                          // Express router
  searchProvider, summaryProvider, moderationHooks, deleteUserData, dailyJobs, // optional, see §3
};
```

Every module answers `GET /api/<slug>/ping → { ok: true, slug }`.

## 2. Session and roles (provided by `auth`)

| Side | File | Exports |
|------|------|---------|
| Server | `server/src/modules/auth/session.js` | `requireAuth`, `optionalAuth`, `requireRole(...roles)` (Express middleware; sets `req.user = { id, name, role, verified, department, batch }`). State-changing requests also need the CSRF header. |
| Client | `client/src/modules/auth/useAuth.js` | `<AuthProvider>` (core wraps the app) and `useAuth() → { user, isAuthenticated, login, logout }`, `user = { id, name, email, role, verified, department, batch }` |

Roles: `student`, `alumni`, `moderator`, `admin`. With `VITE_DEV_FAKE_AUTH=true`, the demo user "Ahmed Khan" is signed in
(`VITE_DEV_FAKE_ROLE` sets the role). These two files and `dashboard/notify.js` (§4) are the **only** sanctioned cross-module imports.

## 3. Server registry members

The server loader keeps every manifest in `app.locals.modules` (slug → manifest); `providersOf()` collects them. All members are
optional: callers must handle "missing", "throws" and "slow" (1.5 s timeout) by skipping that module.

| Member | Provided by | Called by | Shape / meaning |
|--------|-------------|-----------|-----------------|
| `searchProvider(q, { limit })` | every module | `dashboard` (`/api/dashboard/search`) | `[{ id, title, snippet, type, url }]` with a same-site `url`. `reviews` returns opportunities as `type: 'opportunity'` for the dashboard widget. |
| `summaryProvider(userId)` | every module | `dashboard` (`/api/dashboard/summary`) | `{ stat: { label, value }, stats?: [{ label, value }], recent: [{ text, url, at }] }`. `stat` is the module's main card; the optional `stats` (up to 3) adds more cards from the same module (rideshare: Active Rides + Upcoming Events). Labels match the dashboard cards: "Active Rides", "Marketplace Listings", "Saved Reviews", "Upcoming Events". |
| `summaryProvider(null, { scope: 'all' })` | every module | `admin` analytics | Platform-wide figures, no user. `stat` and the optional `stats` are listed. |
| `moderationHooks.hide(id)` / `restore(id)` (+ optional `targetTypes: [...]`) | modules with user content | `admin` moderation | Hidden content is invisible to students (lists, search, direct URL) and visible to moderators. Resolve `true` on success. |
| `userModeration = { warn, suspend, unsuspend }` | `auth` | `admin` | `(userId, note) => true / false` |
| `contactForNotifications(userIds)` | `auth` | `dashboard` email digest | In-process only; returns verified users who allow email. No HTTP route may ever return an email. |
| `dailyJobs: [{ name, order, run({ registry, now }) }]` | `campus` (bill reminders, 10), `dashboard` (email digest, 90) | `core/scheduler.js` | Runs about once a day, lowest `order` first. A job must be safe to run twice: if it throws, it is tried again an hour later. |
| `deleteUserData(userId)` | any module storing personal data | `auth` "delete my data" | Delete or anonymise that user's data. |

## 4. `notify()` (provided by `dashboard`)

```js
// server/src/modules/dashboard/notify.js
notify(userId, { type, title, body, link, important })   // link = client route, e.g. '/rides/123'
```

`important: true` also puts the item in the daily email digest. Never throws.
Modules call it with `require('../dashboard/notify')`: it is a sanctioned cross-module import like the session contract
(`CONTRACT_FILES` in `eslint.config.mjs`). Nothing else in `dashboard` may be imported.

## 5. Reporting

Core UI component `<ReportButton targetType="ride" targetId="123" />` POSTs to `/api/admin/reports`; reports appear in the
admin moderation queue, and actions go through `moderationHooks`.

## 6. User lookup (provided by `auth`)

```
GET /api/auth/users/lookup?q=<text>  →  [{ id, name, verified }]
```

Needs a session. Never returns email or phone. Used by bill splitting and admin user search.

## 7. Campus locations (provided by `campus`)

```
GET /api/campus/locations  →  [{ id, name, category, lat, lng }]
```

Public. Consumers (RideShare pickup points) must fall back to free text if it fails.

## 8. Cross-module links

Modules link to each other only by **route path** with IDs, for example a trip storing `rideId` and `billId` and linking to
`/rides/:id` and `/bills/:id`. No shared models, no imports.
