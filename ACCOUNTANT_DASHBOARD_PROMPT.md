# Claude Code Prompt — Accountant finance dashboard (stats, charts, alerts)

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (Laravel 12 in `backend/`, React 18 + TS in `src/`). **Read `CLAUDE.md` first** and follow its conventions (thin controllers, Service/Resource layering, API envelope, pagination, i18n AR+EN+RTL, no `any`, loading/empty/error states, mobile at 375px, feature-flag gating). If anything contradicts it, stop and ask.

## Goal

Replace the bare accountant dashboard at `/accountant` (`src/pages/accountant/Dashboard.tsx`, in `AccountantLayout`) with a real finance dashboard **scoped to the projects the accountant manages** (`projects.accountant_id = current user id`). Show:
- **KPI stat cards:** total contract value, total paid, total remaining, overall % paid, project count, invoice counts by status.
- **Charts:** payments collected over time, invoice status breakdown, payment-progress / collection overview.
- **Next-payment alerts table:** projects with a `next_payment_date` upcoming or overdue.
- **Over-budget tables:** projects whose actual cost exceeds the **estimated price** and projects whose collected payments exceed the **contract price**.

Match the **admin dashboard's** visual language (`src/pages/admin/Dashboard.tsx`): Recharts (`BarChart`, `PieChart`/donut), shadcn `Card` stat tiles with an icon chip, `CHART_COLORS`, skeleton loaders.

## Ground truth (don't break, reuse where possible)

- **Accountant scoping is server-enforced:** `ProjectController::index()` already forces `accountant_id = $user->id` when `$user->isAccountant()`. Reuse that scoping rule for the new aggregation — never trust a client-supplied scope.
- **Existing per-project finance** (don't re-derive): `ProjectFinanceSummaryService` → `GET /projects/{project}/finance-summary` returns `contract_price_piasters, total_paid_piasters, total_drafted_piasters, remaining_piasters, percent_paid, payment_count, collected_count, draft_count, next_payment_date, next_payment_value_piasters, actual_price_piasters`. `ProjectMetricsService` computes alerts `estimated_price_breached`, `contract_breached`, `margin_breached`, `hours_breached` (estimated_price = avg engineer rate × `estimated_hours_admin`; contract/margin from `contract_price_piasters`/`margin_price_piasters`).
- **The current dashboard calls `useProjectFinanceSummary()` per row → N+1.** The new dashboard must NOT do that. Aggregate server-side in one endpoint.
- **Invoices:** `GET /projects/{project}/invoices`; `InvoiceStatus` = draft|sent|paid|cancelled; totals in `total_minor_units` **in the invoice's own currency**.
- **Money units:** project finance + payments are **integer piasters (EGP)**. Invoice totals are **per-invoice currency minor units**. ⚠️ **Do NOT sum invoice totals across different currencies.** Group/aggregate invoice money **by currency code**; keep EGP project-payment aggregates separate from invoice-currency aggregates.
- Flags: `projects`, `accounting` (payments/next-payment), `invoicing` (invoices/currencies). The accountant role exists (`isAccountant()`).

## Backend — new accountant analytics endpoint

Create one scoped, batched endpoint (mirror `Admin\AnalyticsController::overview()` style, with short caching if helpful):

- **Route:** `GET /api/v1/accountant/analytics` (or `/accountant/dashboard`), gated by `role:accountant` (admin may also be allowed for testing — your call, note it) and the relevant feature flags. Return the standard API envelope via a Resource or array.
- **Scope every query to `accountant_id = auth user id`.** Compute with grouped/joined queries — **no N+1, no per-project loop hitting the finance service.**
- **Payload (suggested shape):**
  - `totals`: `{ project_count, contract_value_piasters, total_paid_piasters, total_drafted_piasters, remaining_piasters, percent_paid }` — all EGP piasters, summed across the accountant's projects.
  - `payments_over_time`: array of `{ month: 'YYYY-MM', label, collected_piasters }` for the last ~6 months (collected payments by `paid_on`).
  - `invoices_by_status`: `[{ status, count }]` (counts only — safe across currencies) plus optional `invoices_total_by_currency`: `[{ currency_code, total_minor_units, count }]` (grouped by currency, never cross-summed).
  - `next_payment_alerts`: `[{ project_id, code, name, next_payment_date, next_payment_value_piasters, days_until /* negative = overdue */ }]`, only projects with a `next_payment_date`, ordered soonest/overdue first.
  - `over_estimated_price`: `[{ project_id, code, name, estimated_price_piasters, actual_price_piasters, over_by_piasters }]` where actual cost > computed estimated price.
  - `over_contract_price`: `[{ project_id, code, name, contract_price_piasters, total_paid_piasters, over_by_piasters }]` where collected payments > contract price.
- Reuse the breach logic from `ProjectMetricsService` / the existing `/dashboard/projects-over-estimate` endpoint (built earlier for admin/manager) — extend its scoping to include the **accountant** (their own projects) rather than duplicating the math. If that endpoint can serve the over-budget tables when scoped to the accountant, prefer reusing it and only add the new aggregates here.
- Keep the controller thin; put aggregation in a `AccountantAnalyticsService` (or extend an existing analytics service).

## Frontend — rebuild the accountant dashboard

In `src/pages/accountant/Dashboard.tsx`, build the dashboard from the **single** new endpoint via a typed hook + gateway (e.g. `src/services/accountantGateway.ts`, `src/hooks/useAccountantAnalytics.ts`). No `any`. Sections:

1. **Stat cards row** (mirror admin tiles): Projects, Contract value, Total paid, Remaining, % paid, plus invoice counts (Draft/Sent/Paid). Format EGP with the existing `formatEgp`.
2. **Charts** (Recharts, admin style):
   - Bar: **payments collected over time** (last 6 months).
   - Donut: **invoices by status** (counts).
   - A payment-progress overview (overall paid vs remaining) — reuse the paid/remaining color treatment (paid filled, remaining amber) already used on the finance progress bars.
3. **Next-payment alerts table:** date, project, amount, and an overdue/upcoming badge (red for overdue, amber for due soon). Link rows to the project detail. Paginate via `DataTablePagination` if it can grow.
4. **Over-budget tables (two):** "Projects over estimated price" and "Projects over contract price", each showing the figures and `over_by`, with a red accent, linking to project detail.
5. **States:** loading skeletons, empty states ("No projects assigned", "No upcoming payments", "No projects over budget"), and error states. Mobile at 375px.
6. **Feature gating:** invoice sections render only when `invoicing` is on; payments/next-payment when `accounting` is on; the whole dashboard assumes `projects`. Degrade gracefully when a flag is off (hide that section, keep the rest).

⚠️ Currency: never render a single cross-currency invoice total. Show invoice money grouped by currency (or counts only). EGP project-payment KPIs are fine to sum.

## Tests & Definition of Done

- Backend feature test: the endpoint returns only the calling accountant's projects (another accountant's data is excluded); totals/over-budget/next-payment aggregates are correct; non-accountant gets 403 (unless you intentionally allow admin — test that path too); query count is bounded (no N+1).
- Frontend: dashboard renders from one request (verify no per-row finance-summary calls); loading/empty/error states present; mobile 375px; no console errors.
- AR + EN strings for every label (including "Projects over estimated price", "Projects over contract price", "Next payment alerts"); RTL correct.
- Run `composer test`, `composer lint:fix`, `composer analyze` (no new PHPStan errors above baseline), `bun run lint`, `bun run build`.

## Deliverable

Implement the endpoint + service + the rebuilt dashboard, verify scoping and currency handling, and summarize: files added/changed, the analytics payload shape, how aggregation avoids N+1, and how multi-currency invoices are handled. **Ask before** introducing currency conversion/exchange rates, denormalizing finance totals, or any deviation from `CLAUDE.md`.
