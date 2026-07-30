# BUG-006: `docs:sync` would delete the shipped Leave module documentation

## Module
Docs (`/docs` in-app documentation) — build tooling.

## Severity
Medium — no user-facing runtime impact and no data loss to the *database*,
but running the documented, ordinary maintenance command
(`bun run docs:sync`) silently destroys an entire shipped module's
documentation source file with no prompt and no backup, and the only
recovery path is git history. It's a footgun in a command every docs editor
is expected to run after any Markdown or screenshot change, so the blast
radius (whoever next syncs docs) is wide even though the fix is small.

## Current behavior
`scripts/sync-docs.mjs` treats `docs-kit/content` as the sole source of
truth and `src/docs/content` as a pure copy target:

```js
const pairs = [
  ['docs-kit/content', 'src/docs/content'],
  ['docs-kit/screenshots', 'public/docs-assets/screenshots'],
];

for (const [from, to] of pairs) {
  const src = resolve(root, from);
  const dest = resolve(root, to);
  await rm(dest, { recursive: true, force: true });   // <-- wipes the dest first
  await mkdir(dest, { recursive: true });
  await cp(src, dest, { recursive: true });
  ...
}
```

`src/docs/content/features/leave.md` (112 lines, the Leave module's
bilingual AR/EN documentation page, shipped in the leave-management feature)
exists **only** in the live copy — it has no counterpart under
`docs-kit/content/features/`. Confirmed via:

```
diff -rq docs-kit/content src/docs/content
Only in src/docs/content/features: leave.md
```

Running the documented `bun run docs:sync` (or `node scripts/sync-docs.mjs`
directly) does `rm -rf src/docs/content` and then copies `docs-kit/content`
back over it — since the kit has no `leave.md`, the file is simply gone
afterward, along with the entire Leave module's in-app documentation for
both languages and all four roles.

`src/docs/content/features/projects.md`, by contrast, **was** already
brought into sync by this feature (the "assign managers onto a project
roster" work) — `docs-kit/content/features/projects.md` and
`src/docs/content/features/projects.md` are byte-identical as of this
review, confirmed by `diff` returning no output. `leave.md` is the only
remaining file present in the live copy but absent from the kit.

## Expected behavior
`bun run docs:sync` should never be destructive to content that has no kit
counterpart — either every live doc page has a kit counterpart (so the
mirror-and-overwrite approach is safe), or the sync script should not
blindly `rm -rf` the destination without first verifying the kit is a
superset of what's live.

## Fix
Port `leave.md` into `docs-kit/content/features/leave.md` so the kit
becomes the complete source of truth again, matching how `projects.md` was
already handled by this feature. Do **not** copy it blindly — read the
current live `leave.md` first and verify its content/front-matter/screenshot
references still make sense as an authoring-kit source file (the kit's
authoring conventions may differ slightly from the live-only page if it was
originally hand-added without going through the kit workflow). Once ported,
re-run `diff -rq docs-kit/content src/docs/content` and confirm it reports
no differences at all — the current baseline is exactly the one line
`Only in src/docs/content/features: leave.md`, and after the fix that line
should be gone with nothing new appearing in its place.

This bug is filed as documentation/investigation only — per the review that
raised it, the actual port of `leave.md` into the kit is out of scope for
that review's changes and is left for whoever picks up this ticket.

## Relevant files
- `scripts/sync-docs.mjs`
- `src/docs/content/features/leave.md` (source of truth to port — do not modify or delete this file when fixing; it is the correct content, the kit is what's missing it)
- `docs-kit/content/features/` (destination directory for the port)
- `docs-kit/README.md` / `docs-kit/BUILD_DOCS_PROMPT.md` (authoring conventions the ported file should match)

## Acceptance criteria
- [ ] `docs-kit/content/features/leave.md` exists and matches (or is a deliberate, reviewed authoring-kit variant of) the live `src/docs/content/features/leave.md`.
- [ ] `diff -rq docs-kit/content src/docs/content` reports no differences.
- [ ] `bun run docs:sync` (or `node scripts/sync-docs.mjs`) run after the fix leaves `src/docs/content/features/leave.md` intact with unchanged content.
- [ ] No change to `scripts/sync-docs.mjs` is required by this ticket alone, but note in the PR if the reviewer decides the rm -rf-then-copy pattern itself should also gain a safety check (e.g. refuse to run if the kit doesn't already look like a superset) — that would be a separate, larger design decision.

## Notes
Found during the final review of the "assign managers onto a project
roster" feature (`014d61a..247fa09`), which itself brought `projects.md`
into sync but did not touch `leave.md` (leave management is a separate,
earlier-shipped module — see `feat(leave-management): implement leave
module and related updates`, commit `595d1b3`). `NEVER run node
scripts/sync-docs.mjs` is called out explicitly in that review's
instructions specifically because of this bug — treat that warning as still
in force until this ticket is resolved.
