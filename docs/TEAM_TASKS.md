# Team tasks: Omer and Ali

Musa coordinates and reviews. Each of you owns one feature end to end, plus one small fix to warm up on. Work on your own
branch, commit from your own GitHub account, and open a PR. Musa reviews and merges.

Target: warm-up fix merged in week 1, feature merged by the end of week 3.

## Before you start (both)

1. **Set your git identity to the email on your GitHub account.** Otherwise your commits don't count on your GitHub
   profile or the repo's contributor graph. (Omer: about 50 older commits use `your-email@example.com` and are not linked
   to your account.)
   ```bash
   git config user.name  "Your Name"
   git config user.email "the-email-on-your-github-account"
   ```
2. Clone, then `npm ci`, `cp .env.example .env`, `npm run seed -- all`, `npm run dev`. The README has the full steps.
3. Read `CLAUDE.md` (the project rules), `docs/DESIGN.md` (colours, components) and your module's README in `docs/modules/`.
4. You can use Claude or any other tool, but you must understand every line you commit. Expect Musa to ask you to explain
   your code in review, and the teacher may do the same in the viva.

## Omer

### Warm-up: bill table at phone width (`campus`, branch `fix/bill-table-mobile`)
- The bill detail page (`/bills/:id`) has a cramped participants table at 375 px.
- Fix it in `client/src/modules/campus/` so that at 375 px nothing overflows: stack each row as a card, or let the table
  scroll inside its own box.
- Check at 1440, 768 and 375 px. `npm run check` must pass.

### Feature: SkillSwap & Team Finder (FR-11, `marketplace`, branch `module/marketplace-skillswap`)
Today `/skillswap` is a placeholder page (`client/src/modules/marketplace/module.config.js`).

| Part | What to build |
|------|---------------|
| Model | `SkillPost` in `server/src/modules/marketplace/models/`, collection `marketplace_skillposts`: `kind` (`offer` / `request` / `team`), `title`, `description`, `skills` (array of tags), `ownerId`, `ownerName`, `ownerVerified`, `contactPreference`, `status` (`open` / `closed`), `hidden`, timestamps. |
| API | Under `/api/marketplace/skills`: list with search and filters (`kind`, `skill`, `q`), create, get one, edit or close (owner only, 403 otherwise), delete (owner or admin). Validate input as `validation.js` does. |
| Page | `/skillswap`: tabs for Offers / Requests / Team Finder, a search box, skill-tag filter chips, post cards, and a "Post" form. Loading, empty and error states. Uses `@core/ui` components and theme tokens only. |
| Integration | Add skill posts to the module's `searchProvider` in `providers.js` so they appear in global search. `moderationHooks` so moderators can hide a post. |
| Seed + tests | 4–6 sample posts in `seed.js` (marked `isSample`). Server tests with a mocked model (copy the pattern in `marketplace.test.js`), plus a client test for the page. |

Done means: you can post, search and close posts as a student; a different student gets 403 when editing your post; a
hidden post disappears for students; `npm run check` is green; the module README has a session-log entry.

## Ali

### Warm-up: seed data owned by the old demo user (`campus` + `support`, branch `fix/seed-demo-owner`)
- The sample bill (`server/src/modules/campus/seed.js`) and sample complaint (`server/src/modules/support/seed.js`) belong
  to `demo-ahmed-khan`, an id no real account has, so nobody can see them.
- Change both seeds to use the real demo student account created by `npm run seed -- auth`. Look up its id at seed time,
  and skip with a warning if it doesn't exist yet.
- Verify: seed all modules, log in as the demo student, and confirm the bill and the complaint appear.

### Feature: Opportunities board (FR-5, `reviews`, branch `module/reviews-opportunities`)
Today `/opportunities` is a placeholder page (`client/src/modules/reviews/module.config.js`).

| Part | What to build |
|------|---------------|
| Model | `Opportunity` in `server/src/modules/reviews/models/`, collection `reviews_opportunities`: `type` (`internship` / `job` / `referral`), `title`, `organization`, `description`, `location`, `deadline`, `applyLink`, `postedById`, `postedByName`, `hidden`, timestamps. |
| API | Under `/api/reviews/opportunities`: list with filters (`type`, `q`, `open=true` hides past deadlines), create (signed-in users), get one, edit or delete (poster or staff only, 403 otherwise). |
| Page | `/opportunities`: filter chips by type, search, cards showing organization, deadline ("Closes in 5 days" / "Closed") and an Apply button. A "Post an opportunity" form. Loading, empty and error states. |
| Integration | Add opportunities to the module's `searchProvider` as `type: 'opportunity'`, and a `summaryProvider` count. The dashboard's "Recommended opportunities" widget currently shows sample data: switch it to real open opportunities through the contract in `docs/CONTRACTS.md`. |
| Seed + tests | 5–6 sample opportunities with future deadlines, plus one past. Server tests with a mocked model (pattern in `reviews.test.js`), plus a client test. |

Done means: past-deadline items show as Closed and drop out of `open=true`; only the poster or staff can edit; the dashboard
widget shows real data; `npm run check` is green; the module README has a session-log entry.

## Both: test the live site (after the first deployment)

- Use the deployed site on your own phone. Try every page you haven't built.
- File each bug as a GitHub issue: steps to reproduce, what you expected, a screenshot, and the page width.
- Fix at least one issue someone else filed, through a PR.

## How work flows

1. `git checkout main && git pull`, then `git checkout -b <your-branch>`.
2. Commit small and often, in the form `<slug>: what changed` (e.g. `marketplace: add SkillPost model`).
3. Push your branch and open a PR to `main`. Describe what you built and how you tested it.
4. Musa reviews. Fix the review comments by pushing more commits to the same branch. Musa merges.
5. To avoid merge conflicts, Musa will not touch `marketplace` SkillSwap files or `reviews` opportunity files while your
   PRs are open. If you need to change something shared (`client/src/core/`, `server/src/core/`), ask first.
