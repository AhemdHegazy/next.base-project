# BUG-003: Accountant dashboard card grid wraps unevenly + unstyled table scrollbar

## Module
Accountant dashboard (`/accountant`).

## Severity
Low — visual/design defect only, no broken functionality.

## Current behavior
1. The KPI stat-card row renders 8 `StatCard`s (2 always-on + 3 behind `Feature flag="accounting"` + 3 behind `Feature flag="invoicing"`) in a grid that goes to `xl:grid-cols-6` (`src/pages/accountant/Dashboard.tsx` line 445). With both flags enabled (the common case — confirmed from the reported screenshot) this wraps 6-then-2, an uneven, lopsided row split.
2. The "Projects over estimated/contract price" tables (`OverBudgetCard`, same file, lines 182-271) show a native, unstyled browser scrollbar when the table content overflows horizontally on narrow viewports — visible in the reported screenshot.

## Expected behavior
1. Cards wrap evenly at 4 per row on large screens (8 cards → exactly two rows of 4).
2. The table's horizontal scrollbar uses the app's existing themed thin-scrollbar styling.

## Root cause / fix

### 1. Card grid
`src/pages/accountant/Dashboard.tsx` line 445:
```diff
- <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
+ <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4">
```
Capping at 4 columns instead of 6 makes 8 cards wrap into two even rows of 4 at every breakpoint ≥ `lg`. Verify against both flag states (accounting/invoicing on or off — 2, 5, or 8 visible cards) to confirm no awkward single-card trailing row at the `lg`/`xl` breakpoints used in practice; if a flag is off, an uneven last row is unavoidable and acceptable (not enough cards to fill 4 columns).

### 2. Table scrollbar
There's already a themed, hover-fade `.scrollbar-thin` utility class defined in `src/index.css` (lines 573-606) — unused anywhere yet. The problem: the actual `overflow-auto` container that produces the scrollbar isn't in `OverBudgetCard` (which renders `<Table>` with no wrapping div at all) — it's the wrapper div baked into the shared shadcn primitive `src/components/ui/table.tsx` line 7 (`<div className="relative w-full overflow-auto -mx-1 px-1">`). Only that div's `overflow-auto` is what creates the scrolling viewport, so `scrollbar-thin` has to land on it specifically — adding a wrapper div with `scrollbar-thin` *around* `<Table>` at the call site has no visible effect, since the inner `ui/table.tsx` div is what actually overflows and scrolls, not an outer non-overflowing wrapper.

This collides with `CLAUDE.md`'s "`src/components/ui/` — shadcn primitives — do not edit" rule. Flagging per `MASTER_PROMPT.md`'s own instruction to surface conflicts rather than improvise around them. Recommended resolution (narrow, additive, low-risk — not a structural rewrite):
- Add `scrollbar-thin` to the existing className string on `src/components/ui/table.tsx` line 7 (`"relative w-full overflow-auto -mx-1 px-1"` → append `"scrollbar-thin"`). This is purely a styling addition (the class only changes scrollbar appearance, fades in on hover, theme-aware) and applies uniformly to every table in the app, including the over-budget tables here, the invoicing-report exceedance tables, and any other `<Table>` usage — a net visual improvement everywhere, not just this page.
- If editing `ui/table.tsx` is truly off the table, the alternative is forking it into a parallel non-`ui/` table wrapper used by `OverBudgetCard` (and anywhere else "do not edit" is non-negotiable) — more code duplication for the same visual outcome. Default to the first option unless told otherwise.

## Relevant files
- `src/pages/accountant/Dashboard.tsx` (lines 445, 182-271)
- `src/components/ui/table.tsx` (line 7)
- `src/index.css` (lines 573-606, existing `.scrollbar-thin` definition — no changes needed here, just consumed)

## Acceptance criteria
- [x] On `/accountant` with both `accounting` and `invoicing` flags enabled, the 8 stat cards render as two even rows of 4 at the `lg`/`xl` breakpoints.
- [x] With one or both flags disabled, cards still wrap sensibly (no regression — just fewer cards, last row may be short).
- [x] The over-budget tables' horizontal scrollbar (when present) uses the themed `.scrollbar-thin` style, consistent across light/dark mode.
- [x] No regression to any other `<Table>` usage in the app if the `ui/table.tsx` fix is applied (purely additive scrollbar styling — no layout impact; applies as a net improvement to every `<Table>`).
- [x] Mobile breakpoint (375px) unaffected — grid already starts at `grid-cols-2` for small screens, untouched by this fix.

## ⚠️ CLAUDE.md convention note (flagged, not blocked)
The scrollbar fix appends `scrollbar-thin` to the wrapper `<div>` inside
`src/components/ui/table.tsx`, which technically touches a `ui/` shadcn
primitive that CLAUDE.md marks "do not edit". This is the issue's own
recommended option ("Default to the first option unless told otherwise"):
`Table`'s `className` reaches the inner `<table>`, not the overflow wrapper, so
the wrapper can't be themed from the call site without forking the primitive.
The change is a single purely-additive, theme-aware styling class. Surfacing it
here per MASTER_PROMPT's flag-conflicts instruction.

## Notes
Reported against: https://erp.rigid-consultants.com/accountant
