## What this PR does

<!-- Module / stage / phase, and a few lines on what is delivered. -->

## QA checklist (`docs/PROJECT_PLAN.md` §5)

- [ ] **Functional:** the phase deliverables work and the module QA bullets in `docs/modules/<slug>/README.md` are ticked
- [ ] **Real stack:** checked against a real MongoDB (seeded), not only the mocked-model tests
- [ ] **Design fidelity:** colours, Inter type scale, radius and spacing from tokens; matches the wireframe / hi-fi / prototype
- [ ] **Responsive:** 1440, 768 and 375 px with no horizontal scroll; usable touch targets
- [ ] **States:** loading, empty and error states for every list and form
- [ ] **Quality:** no console errors; `npm run check` green; new code covered by tests; sample data labelled
- [ ] **Docs:** module README updated (endpoints, models, known issues, QA log row, session log entry); `docs/CONTRACTS.md` updated if a contract changed

## Hard rules

- [ ] No import from another module (only the session contract: `auth/useAuth.js`, `auth/session.js`)
- [ ] Privacy: help box stores no user id; complaints visible only to owner and staff; Lost & Found keywords masked; lookup never returns email or phone; reviewer identity hidden
- [ ] No AI attribution in commits or in this description
- [ ] `package.json` and `package-lock.json` committed together if dependencies changed

## Dependencies added

<!-- None, or: package, version, why. -->

## Not verified / known issues

<!-- Anything not tested in a browser, against a real MongoDB, etc. -->
