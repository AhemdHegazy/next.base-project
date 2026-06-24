# BUG-004: Invoicing Reporting KPI cards wrap unevenly (7 cards in one row)

## Module
Reporting — Invoicing Reporting (`/admin/reports/invoicing`).

## Severity
Low — visual/design defect only.

## Current behavior
`src/pages/admin/reports/InvoicingReport.tsx` line 522 renders all 7 KPI cards in one grid: `grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7`. At the `xl` breakpoint this puts all 7 cards (Projects value, WIP projects, WIP clients, Total collected, Total remaining, Drafts (not collected), Total invoicing) in a single cramped row.

## Expected behavior
4 cards per row: "Projects value, WIP projects, WIP clients, Total collected" on row 1, the remaining 3 ("Total remaining", "Drafts (not collected)", "Total invoicing") on row 2 — exactly what a plain 4-column grid produces with these 7 cards in their existing order, no reordering needed.

## Fix
```diff
- <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
+ <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4">
```
(Or simply drop the `xl:grid-cols-7` override entirely, since `lg:grid-cols-4` already caps it correctly — `xl:grid-cols-7` is the only line that needs to change/go.)

## Relevant files
- `src/pages/admin/reports/InvoicingReport.tsx` (line 522)

## Acceptance criteria
- [ ] On `/admin/reports/invoicing` at `xl` width, the first row shows exactly Projects value / WIP projects / WIP clients / Total collected, and the second row shows the remaining 3 cards.
- [ ] No regression at `sm`/`lg` breakpoints (still 3/4 columns respectively) or mobile (375px, still 2 columns).
- [ ] This component is shared by both admin and accountant once `FEAT-011` lands accountant access — confirm the fix looks correct from both roles (same component, so fixing once covers both, but worth a visual check after `FEAT-011` ships).

## Notes
Reported against: https://erp.rigid-consultants.com/admin/reports/invoicing
