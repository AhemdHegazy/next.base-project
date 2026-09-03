# Claude Code Prompt — Breadcrumbs should show names/titles, not IDs

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (React 18 + TS in `src/`, Laravel 12 in `backend/`). **Read `CLAUDE.md` first** and follow its conventions (no `any`, i18n AR+EN+RTL, loading states, mobile 375px). **Use the `frontend-design` skill** for any visual tweaks. If anything contradicts `CLAUDE.md`, stop and ask.

## Problem

Across every layout/dashboard, the header **breadcrumb is built by capitalizing raw URL path segments**, so dynamic segments render as ugly UUIDs, e.g.:

```
Admin / Payroll / c4bf7d2e-3b2d-41bd-… / Slips / 017d1021-8159-…
```

It should read with human names/titles for the current entities, e.g.:

```
Admin / Payroll / February 2026 / Slips / Sara Nabil
```

This affects all shells. The breadcrumb logic lives in the layout components (`src/components/layout/AccountantLayout.tsx`, `src/components/admin/AdminLayout.tsx`, and any other layout — `UserLayout`, etc.) where something like `pathSegments.map(...)` capitalizes each segment.

## Goal

Make breadcrumbs display meaningful labels for **all** routes, replacing UUID (and other opaque) segments with the entity's name/title, while keeping static segments readable.

## Approach (shared, not per-layout copy-paste)

1. **Central breadcrumb mechanism.** Create a single source of truth so every layout renders breadcrumbs the same way. Recommended: a small **BreadcrumbContext + `useBreadcrumbs()` hook** (in `src/contexts` or `src/components/layout`). The layout renders whatever the context provides; pages contribute the human labels for their dynamic segments.
2. **Default labels for static segments.** Auto-generate readable labels from the path for static segments (e.g. `admin` → "Admin", `payroll` → "Payroll", `project-management` → "Project Management"), via a small map + title-case fallback. Route these through i18n (`t(...)`), AR + EN.
3. **Override dynamic segments with entity names.** Detail pages already load the entity they show (project, employee/slip, payroll period, client, invoice, task, etc.). Let each detail page **set its breadcrumb label(s)** for the id segment(s) it owns — e.g. a `useSetBreadcrumb([{ match: periodId, label: period.label }, { match: slipId, label: slip.employeeName }])` (or a declarative `<PageBreadcrumb segments={[...]}/>`). When the entity is still loading, show a neutral placeholder (e.g. a short skeleton or the static parent label) rather than the UUID.
4. **Never show a raw UUID.** As a safety net, detect id-like segments (UUID/numeric) that no page has labeled and **hide them or replace with a generic label** (e.g. drop the segment, or show "Details") instead of printing the raw id. Static, human-readable segments still render normally.
5. **Links stay correct.** Breadcrumb crumbs remain clickable to the correct parent paths (don't break navigation); only the *label* changes, not the href.

## Pages to wire (apply the override on each detail page)

Audit the app for routes with id params and set proper labels, including at least:
- Payroll: period detail → period label (e.g. month/range), salary slip detail → employee name (the screenshot case).
- Projects: project detail → project name/code; accountant/admin project detail.
- Employees: employee detail → full name.
- Clients, Invoices, Tasks, and any other `/:id` detail route.

Keep it DRY: the per-page call should be one or two lines using the entity already fetched on that page — no extra API calls just for the breadcrumb.

## Definition of done

- No breadcrumb anywhere shows a raw UUID/opaque id — dynamic segments show the entity name/title; static segments show readable, i18n'd labels.
- While the entity loads, a placeholder shows (no UUID flash); crumbs link to the right parents.
- Works in all layouts (admin, accountant, manager, user) and at 375px; RTL correct; no console errors; no `any`.
- Run `bun run lint` and `bun run build`.

## Deliverable

Implement the shared breadcrumb mechanism, wire the detail pages, and summarize: the mechanism added, the list of pages updated, and how unlabeled id segments are handled as a fallback. **Ask before** changing breadcrumb navigation targets or route structure.
