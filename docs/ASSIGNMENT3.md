# Assignment 3: Website Implementation (CS344): submission checklist

> Brief: `Submissions/Handouts/Assignment 3 – Website Implementation.pdf` (outside the repo). Due on LMS, 3–7 days from 2026-12-03.
> This deliverable comes first: no other implementation work until it is submitted.
> Decision 2026-12-03: build the three Assignment 2 pages that are still placeholders (RideShare, Marketplace, Review Hub,
> Phase 1) before writing the report, so all three Assignment 2 user journeys work.

## Marking (30)

| Criterion | Marks | What earns it |
|-----------|-------|---------------|
| Review and refine | 3 | Clear recap, justified FR selection, future work listed |
| Front-end implementation | 9 | Fidelity to A2 wireframes, completeness, responsive, consistent, accessible |
| Dynamic functionality | 10 | Working server-side features with the database, correctness, code quality |
| Version control and collaboration | 3 | Commit history, fair participation, documented contributions |
| Report | 5 | All sections, screenshots, schema, contribution table |

## 1. Build (front end + server)

| Page (A2 design) | Module | State |
|------------------|--------|-------|
| Home (UI-01, WF-01) | core | ✅ |
| Login (UI-06), Register (UI-07) | auth | ✅ |
| Student Dashboard (WF-02) | dashboard | ✅ |
| Find a Ride (WF-03), Ride Details, Request Confirmation (prototype), Post a Ride | rideshare | ✅ Phase 1 (2026-12-03) |
| Student Marketplace (WF-04), Product Details (prototype), Post an Item | marketplace | ✅ Phase 1 + sold/delete (2026-12-03) |
| Campus Review Hub (WF-05), Write Review, Review Confirmation (prototype), review detail | reviews | ✅ Phase 1 (2026-12-04) |
| Not in A2 wireframes (design system only): map, guide, lost & found, complaints, help box, FAQ, bills, donations, admin, profile, settings | various | ✅ |

For each new page: compare a screenshot with its wireframe / prototype screen at 1440 px, check 1440 / 768 / 375 px, and run
`npm run check` and `npm run smoke`. Note every deliberate deviation from the wireframe (for report section 3).

## 2. Accessibility pass (brief: alt text, labels, contrast, keyboard)

Done 2026-12-04 with axe-core 4.10 (WCAG 2.0/2.1 A + AA rules) in headless Chrome on 41 pages (guest, student, admin):

- [x] Every `<img>` has `alt`; decorative icons are `aria-hidden` (no axe image / ARIA violations).
- [x] Every form control has a `<label>` (no axe label violations).
- [x] Text contrast meets WCAG AA. Fixed 147 failing elements: teal fills behind white text now use the design's deeper
      teal `#0F766E` (sidebar active item, landing button, avatar, skip link); muted text on navy lightened to `#A7B4C8`;
      amber count badges use the body text colour (as the prototype did); grey on tinted fills uses `#475569`. Exception:
      the teal "Connect" in the logo (logotypes are exempt under WCAG 1.4.3).
- [x] Keyboard: "Skip to content" is the first Tab stop, focus order follows the layout, every focused element shows the
      focus ring.

## 3. Report (4–6 pages, PDF): ✅ written 2026-12-04

1. Project recap and refinements: concept, changes since A2, FRs implemented (one-line reason each), future work.
2. Technology stack with a short justification per choice.
3. Front-end implementation: screenshots of every implemented page, desktop + mobile; deviations from A2 and why.
4. Dynamic functionality: each server-side feature, its FR, the browser → server → database flow; database schema (ER
   diagram); screenshots of each feature working.
5. Version control and collaboration: repo link, branches/PRs, screenshot of commit history or contributors.
6. Contribution table: one row per member (Omer, Musa, Ali), taken from the git history.
7. Challenges and lessons learned: two or three.

## 4. Submission package (single compressed folder)

Built 2026-12-04 in `Submissions/Assignment 3/submission/` (outside the repo, because the report carries student IDs):
`Assignment3_MuhammadOmer502830_MusaNadeem501775_AliAbdullah501454.zip`.

- [x] PDF report: 6 pages (sections 1–7) + Appendix A (screenshots of the remaining pages). Source: `Submissions/Assignment 3/report/report.html`.
- [x] Complete source code: `git archive` of `main` (no `node_modules`, `.env` or uploads)
- [x] README with setup and run instructions, tested on a fresh clone (`npm ci`, `npm run seed -- all`, `npm run dev`, smoke 97/97)
- [x] Database scripts / sample data: Mongoose models + `seed.js` per module, demo accounts (`SUBMISSION.txt` explains)
- [x] Link to the shared Git repository (in the report and `SUBMISSION.txt`)
- [ ] Submitted on LMS (by the team)
