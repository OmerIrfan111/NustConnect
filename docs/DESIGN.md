# NUSTConnect: Design Reference

> Markdown version of **Assignment 2: Website Design** (15 Nov 2026) plus the design-system board.
> Figma source: https://www.figma.com/design/w48djUFeKM5mkgF7JCW7bu (page 00 design system, page 01 wireframes,
> page 02 high-fidelity). Images are in `docs/design/`.

> **Redesign, 22 Dec 2026.** Sections 1 to 6 describe the built site. They replace the navy, Inter and rounded-card look of
> Assignment 2. The wireframes, hi-fi screens and prototype in `docs/design/` are still right about content and flow, but no
> longer about colour, type or shape. Token values live in `client/src/core/theme/tokens.css`.

## 1. Design identity

Warm paper, ink lines and square corners, with one character: a small 3D robot whose face ring runs from teal to amber. Lines and
spacing separate things, not shadows or boxes inside boxes. Tagline: **"One campus. One community. Everything connected."**

**The robot** appears on the landing page, the login pages and the dashboard greeting only. It closes its eyes while a password is
typed, and stands still with reduced motion.

**Logo:** an original symbol of three connected nodes forming a network (ink square, teal and white nodes) next to the wordmark
**NUST**Connect ("Connect" in teal). It does **not** use the NUST crest or any official identity.

## 2. Colour tokens

| Token | Value | Use |
|-------|-------|-----|
| `--nc-ink` | `#141414` | Headings, main buttons, active tabs, avatars, footer |
| `--nc-paper` / `--nc-bg` | `#EFECE6` | Page background |
| `--nc-surface` | `#F7F5F1` | Cells, fields and menus: one step lighter than the page |
| `--nc-tint` | `#E3DFD6` | Neutral fills: image placeholders, hover |
| `--nc-border` | `#D2CDC2` | Rules, cell borders |
| `--nc-teal` / `--nc-teal-700` | `#14B8A6` / `#0C6A62` | Accent fills / teal text and button hover |
| `--nc-teal-light` | `#CDECE6` | Verified badges, image tiles |
| `--nc-amber`, `-light`, `-ink` | `#F59E0B`, `#F9E3B8`, `#6B4100` | Stars, notifications, sample-data labels. **Use sparingly.** |
| `--nc-text` / `--nc-text-2` | `#1D1C1A` / `#5D5952` | Body / supporting text |
| `--nc-danger` | `#AB2A1C` | Errors and destructive actions |
| `--nc-ring-1..4` | teal to amber | The robot's ring and the framed headline. Nowhere else. |

All text meets WCAG AA (4.5:1, or 3:1 from 24 px).

## 3. Typography

**Schibsted Grotesk** for headings and reading. **IBM Plex Mono**, uppercase at 12 px (`font: var(--nc-type-label)`), for buttons,
field labels, badges, tabs and table headings.

| Role | Size / weight |
|------|---------------|
| Landing headline, section titles, greeting | `--nc-fs-display`, `-2`, `-3` (fluid), Regular |
| Page heading | 36 px Regular (32 tablet, 28 phone) |
| Section heading | 24 px Regular |
| Card heading | 18 px Medium |
| Body / supporting text | 16 px / 14 px Regular |

## 4. Shape, spacing, elevation

- **Square corners** everywhere. The exceptions are avatars (rounded like the robot's head) and round dots.
- **No shadows**, except on floating menus. Cells that belong together share one ruled grid (`core/ui/Ruled.module.css`).
- Active items get four small corner marks (`--nc-brackets`).
- Page headings sit above a full-width rule (`PageHeader`). Spacing uses the 4 px scale.

## 5. Component library (`@core/ui`)

| Component | Variants / notes |
|-----------|------------------|
| Button | **primary** (ink fill, teal on hover), **outline** (ink line), **danger**, disabled. `secondary` looks the same as primary. `arrow` adds the arrow. One primary per area. |
| Sidebar nav item | Grouped under small mono headings. Active: lighter cell with corner marks. |
| SearchBar, Input | 46 px high, mono label above, ink border on focus, red border and message on error |
| FilterPanel | Side column or row on desktop, a "Filters (n)" button under 1024 px |
| Tabs, Chips | Joined square cells, active one filled with ink |
| Badge | Verified Student (teal, ✓), New (amber), Available (ink), Full (neutral) |
| StarRating | 0–5 stars, amber, half values |
| PageHeader | Title, one line of help, actions on the right |
| Ruled grid / list | For every board of items: rides, listings, trips, reviews |
| Notification dot | small amber circle with a count |

## 6. Navigation

- **Visitor (top bar):** logo, Home, Explore Services, About, Login, Register.
- **Signed-in (left sidebar, a drawer under 1024 px):** Dashboard, then the groups *Get around*, *Share & trade*, *Learn & grow*,
  *Support* and *Account*. A **top bar** holds global search, the notification bell and the profile menu.
- Items come from module manifests; the groups are `NAV_GROUPS` in `core/modules/registry.js` (see `CONTRACTS.md`).

## 7. Sitemap & user journeys

| Level | Pages |
|-------|-------|
| Entry | Landing → Login / Registration |
| Hub | Student Dashboard |
| Modules | RideShare · Marketplace · Review Hub · Opportunities · Campus Map · Lost & Found · Help Box · Complaints · Bill Splitting |
| Detail | Ride Details → Ride Confirmation · Product Details · Write Review → Review Confirmation |

**Journeys (must work end to end in the real app):**
1. **Onboarding:** Landing → Register → Dashboard, and Landing → Login → Dashboard.
2. **Find a ride:** Dashboard → RideShare → Ride Details → Request Confirmation.
3. **Marketplace & reviews:** Dashboard → Marketplace → Product Details, and Dashboard → Review Hub → Write Review → Confirmation.

## 8. Screen inventory

| Screen | Source | File | Module |
|--------|--------|------|-------------|
| Landing (low-fi) | WF-01 | `design/wireframes/WF-01.png` | core (client) |
| Landing (hi-fi) | UI-01 | `design/hifi/UI-01.png` | core (client) |
| Student Dashboard | WF-02 + prototype | `design/wireframes/WF-02.png` | `dashboard` |
| Find a Ride | WF-03 + prototype | `design/wireframes/WF-03.png` | `rideshare` |
| Student Marketplace | WF-04 + prototype | `design/wireframes/WF-04.png` | `marketplace` |
| Campus Review Hub | WF-05 + prototype | `design/wireframes/WF-05.png` | `reviews` |
| Login | UI-06 | `design/hifi/UI-06.png` | `auth` |
| Registration | UI-07 | `design/hifi/UI-07.png` | `auth` |
| Ride Details, Ride Confirmation | prototype only (`ride`, `rideok`) | `design/prototype/index.html` | `rideshare` |
| Product Details | prototype only (`product`) | `design/prototype/index.html` | `marketplace` |
| Write Review, Review Confirmation | prototype only (`write`, `reviewok`) | `design/prototype/index.html` | `reviews` |
| Design system board | — | `design/design-system.png` | core (UI kit) |
Screens **not designed** (profile, settings, admin, lost & found, complaints, help box, FAQ, map, bills, trips, skillswap,
opportunities page, donations) must reuse the shell, tokens and components above. Use the Marketplace list → detail → form
pattern as the default layout.

**Prototype:** open `docs/design/prototype/index.html` in a browser. Screens are switched by `data-go` ids: `landing`,
`login`, `register`, `about`, `dashboard`, `rides`, `ride`, `rideok`, `market`, `product`, `reviews`, `write`, `reviewok`,
`soon`. Use it for content and flow, not for colours or shapes.

## 9. Rules

- All tokens come from **one theme file** in core. Never hard-code hex values or font sizes in modules.
- Mobile-first, responsive at 1440 / 768 / 375 px, no horizontal scroll.
- Verified-student indicators appear on registration, ride listings and seller profiles.
- All demo data is **clearly labelled as sample data**.
- Complaint tracker (identified, trackable) and help box (anonymous) are separate, privacy-aware flows. Never merge their UI or data.
