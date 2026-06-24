# Master prompt — process the issue batch

Paste this whole file as your prompt to Claude Code, run from the repo root.

---

You are working in the RegD ERP monorepo. Before anything else, read `CLAUDE.md`
at the repo root in full — it defines the tech stack, folder layout, API
conventions, coding standards, and the Definition of Done. Everything below
is governed by that file; if anything here conflicts with it, follow
`CLAUDE.md` and flag the conflict to me instead of improvising.

## 0. Setup check

- Confirm you're on branch `work/issue-batch-2026-06-24` (`git branch --show-current`).
  This branch already exists and already contains a snapshot commit of prior
  WIP. If you're somehow on `master`, stop and tell me — do not create a new
  branch yourself or commit to `master`.
- Read `issues/PROGRESS.md`. This is the source of truth for what's already
  done. If it has rows marked `done`, skip those issues.

## 1. Build the work queue

- List every file in `issues/bugs/*.md` and `issues/features/*.md`.
- Order: all bugs before all features. Within each group, sort by the
  `Severity` / `Priority` field (Critical → High → Medium → Low), then by
  file number.
- If `issues/PROGRESS.md` is empty or missing rows for some files, add a row
  per file first (Status=pending) before starting work.

## 2. Process one issue at a time

For each issue file, in order:

1. Set its row in `issues/PROGRESS.md` to `in_progress`.
2. Read the issue file fully. If it's a bug, also search the relevant
   module's code to confirm root cause before changing anything. If it's a
   feature, read the matching phase doc under `specs/phases/` if one exists.
3. Implement the change following `CLAUDE.md` → Coding standards and
   Definition of Done exactly:
   - Migrations reversible, FK + filter columns indexed.
   - Every write endpoint has a dedicated FormRequest.
   - Authorization via Policy / `role:` middleware — never inline role checks.
   - Every list endpoint paginates via `ApiResponse::paginated()`; every list
     UI uses `DataTablePagination` (unless it's an aggregation report or a
     short fixed-config list — comment why if so).
   - Controllers thin, logic in Services, responses via Resources.
   - Frontend: loading/empty/error states, AR+EN strings via `t()`, RTL
     sane, mobile breakpoint checked at 375px, toast on every mutation.
4. Add/update tests: happy path + auth denial + validation failure for any
   touched endpoint (backend Feature test). Run the relevant test file(s)
   and the linter for whatever you touched (`composer test`, `composer
   lint:fix`, `bun run lint`, scoped to changed areas if a full run is slow).
   Do not move on with failing tests.
5. Commit with one commit per issue, message format:
   - `fix(BUG-001): <short title>` for bugs
   - `feat(FEAT-001): <short title>` for features
6. Check off the issue's acceptance criteria in its own file, set its
   `issues/PROGRESS.md` row to `done` with the commit hash, then continue to
   the next issue.

If an issue turns out to be ambiguous, conflicts with `CLAUDE.md`/`specs/`, or
needs a product decision — stop, mark it `blocked` in `PROGRESS.md` with a
one-line reason, and move to the next issue rather than guessing.

## 3. Context management — compact at ~40% remaining

Watch your own context usage as you work. As soon as you estimate the
remaining context window has dropped to roughly 40% (i.e. you've consumed
about 60% of the budget):

1. Finish committing whatever issue is currently in progress (or roll it
   back if it's not in a clean state — don't leave half-applied changes
   uncommitted).
2. Make sure `issues/PROGRESS.md` is fully up to date (this is what you'll
   reload your sense of progress from).
3. Run `/compact`.
4. Immediately after compacting, re-read `issues/PROGRESS.md` and pick up
   the next `pending` issue. Don't re-read already-`done` issue files.

Repeat this cycle for the rest of the batch.

## 4. Guardrails

- Never push, never merge, never touch `master`, never force-push, never
  rewrite existing history. All work stays as commits on
  `work/issue-batch-2026-06-24` for review.
- Don't touch files unrelated to the issue you're on.
- Don't bundle multiple issues into one commit, even small ones.
- If a bug fix and a feature touch the exact same lines and conflict, do the
  bug first, then re-read the feature file before implementing it on top.

## 5. When the queue is empty

Print a summary: total issues done / blocked, commit list (`git log
--oneline master..work/issue-batch-2026-06-24`), and any blocked items with
their reasons. Then stop and wait for review — don't merge or open a PR
yourself.
