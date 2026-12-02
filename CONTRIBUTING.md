# Contributing to NUSTConnect

NUSTConnect is built by a single developer. This file is the day-to-day workflow; the roadmap is in `docs/PROJECT_PLAN.md`
and the rules every session follows are in `CLAUDE.md`.

## Branches

| Branch | Purpose |
|--------|---------|
| `main` | Always runnable. CI runs on every push. Tagged at the end of each stage. |
| `module/<slug>` | Building a module or one of its phases. |
| `fix/<topic>` | A bug fix or a small change across modules. |
| `chore/<topic>` | Tooling, docs or repo housekeeping. |

Branches are short-lived: merge into `main` when the work is green, then delete the branch (locally and on GitHub).

## Daily loop

```bash
git checkout main && git pull
git checkout -b module/rideshare        # or fix/<topic>, chore/<topic>
npm ci                                  # first time, or after the lockfile changes
npm run dev                             # client :5173, API :5000
# ...work...
npm run check                           # lint + tooling tests + client and server tests
git add -A && git commit -m "rideshare: add seat request endpoint"
```

## Merging into main

1. `git merge main` into your branch if `main` moved, and re-run `npm run check`.
2. Either open a pull request (CI runs on it; fill in the template) and merge it yourself, or merge locally
   (`git checkout main && git merge --no-ff <branch> && git push`). CI also runs on every push to `main`.
3. Delete the branch: `git branch -d <branch>` and `git push origin --delete <branch>`.
4. At the end of a stage: update `docs/STATUS.md`, then tag (`git tag -a v0.3-rideshare -m "..." && git push --tags`).

## Commit messages

`<scope>: <imperative summary>`. The scope is a module slug, `core`, `docs`, `ci` or `deps`.
Examples: `rideshare: add seat request endpoint`, `core: switch landing to the UI kit`, `docs: update status for stage 1`.

No AI attribution in commits, PRs or issues (see `CLAUDE.md` §5).

## Dependencies

Install with `npm ci`. To add a package: `npm install <pkg> -w client` (or `-w server`), then commit `package.json` and
`package-lock.json` together. Never edit the lockfile by hand.

## Bugs

Log defects as GitHub issues labelled with the module slug and a severity: **S1** blocks a journey or leaks private data,
**S2** wrong behaviour with a workaround, **S3** cosmetic. A stage gate needs zero S1 and zero S2.
