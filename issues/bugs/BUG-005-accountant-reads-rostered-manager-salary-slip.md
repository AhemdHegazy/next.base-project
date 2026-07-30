# BUG-005: An accountant can read a rostered manager's full salary slip

## Module
Payroll — accountant-scoped access (FEAT-010).

## Severity
Medium — this is a compensation-privacy exposure, not a data-corruption or
availability bug, and it requires a specific chain of events to trigger: an
admin/manager has to deliberately roster a manager onto a project that has an
accountant assigned, that manager has to log approved hours on the project,
and a payroll run has to include a pay period covering those hours. It is not
exploitable by choice of the accountant alone — they cannot pick which
manager's data becomes reachable, staffing does that for them. Rating it
above Medium would treat it like an admin-only breach; rating it Low would
understate that a real person's full salary line — not just a project-scoped
number — becomes readable to a role that should only ever see project/
invoicing data. Judgement call: **Medium**, revisit to **High** if any
customer complaint or audit finding treats compensation confidentiality as a
harder requirement than assumed here.

## Current behavior
There are **two** vectors, one coarser than the other:

1. **List endpoint** — `PayrollController::slips()` (lines 149-166) returns
   every slip whose lines touch a scoped project:
   ```php
   $query = $this->payroll->slipsQuery($period, $filters, $this->restrictionFor($request->user()));
   ```
   `PayrollService::slipsQuery()` restricts with
   `whereHas('lines', fn ($q) => $q->whereIn('project_id', $restrictProjectIds))`
   — an **existence** filter, not a data filter — and only eager-loads
   `employee` (not `lines`). Each matching slip is then serialized with
   `SalarySlipResource`, and `backend/app/Http/Resources/
   SalarySlipResource.php:26-34` emits `hourly_rate_piasters` (both the
   slip's own and `employee.hourly_rate_piasters`), `regular_hours`,
   `overtime_hours`, `regular_pay_piasters`, `overtime_pay_piasters`, and
   `total_pay_piasters` unconditionally (they are plain slip columns, not
   gated by `whenLoaded`). Those are **full-period aggregates across every
   project the employee worked that period** — not scoped to the
   accountant's project at all. So the accountant's projects list
   (`GET /api/v1/admin/payroll/periods/{period}/slips`) already leaks an
   employee's total pay and hourly rate for the whole period, for anyone
   whose slip merely *touches* one of the accountant's projects.
2. **Detail endpoint** — `PayrollController::showSlip()` (lines 174-183)
   adds the **per-line breakdown** on top, once again gated by an existence
   check rather than a data filter:
   ```php
   if ($user?->isAccountant()) {
       $projectIds = $this->accountantScope->scopedProjectIds($user);
       $touchesScope = ! empty($projectIds)
           && $slip->lines()->whereIn('project_id', $projectIds)->exists();
       abort_unless($touchesScope, 403);
   }
   ```
   If the check passes, `$slip->load([...])` then `new
   SalarySlipResource($slip)` returns **every line for every project** that
   employee worked that period, not just the line(s) touching the
   accountant's own project.

So the list leaks the full-period aggregate figures for every touching
slip; the detail view adds the full per-project line breakdown on top for
whichever slip UUID is opened. A fix that only patches `showSlip()` would
still leave `total_pay_piasters`, `hourly_rate_piasters`, `regular_hours`,
and `overtime_hours` visible on the list for every scoped-adjacent slip.

Before this feature (managers assignable onto a project roster), only
engineers could be rostered, so only an **engineer's** full compensation was
reachable this way — already a known shape of the FEAT-010 design (a
by-design narrow leak, presumably accepted at the time since engineer pay is
already visible to their PM). Now that a **manager** can be rostered
(`docs/superpowers/specs/2026-07-30-project-roster-managers-design.md`), the
same code paths make a **manager's** full-period pay and hourly rate — a
materially more sensitive figure than an engineer's — reachable by any
accountant whose project that manager happens to log hours against.

## Expected behavior
An accountant reading the payroll slips list or a single salary slip should
see only the pay figures/lines that touch their own scoped projects (or the
slip/row should be denied/redacted down to that scope), regardless of
whether the employee is an engineer or a manager. Reaching a slip through
one shared project should never expose the employee's unrelated pay figures
from other projects, on either the list or the detail response, and this
should not depend on the employee's role.

## Investigation notes
- **Both** the list (`slips()`/`slipsQuery()`) and the detail
  (`showSlip()`) endpoints are vectors, not just the detail one: the list
  leaks slip-level aggregates (`total_pay_piasters` and friends, full period,
  all projects) for every slip whose lines merely touch a scoped project;
  `showSlip()` adds the full per-line breakdown on top once a slip UUID is
  opened. Both use the same pattern — an existence check
  (`whereHas`/`->exists()`) that correctly gates *whether* a slip is
  reachable but does nothing to filter *what's inside it*.
- `AccountantScopeService::scopedEmployeeIds()`
  (`backend/app/Services/AccountantScopeService.php:44-58`) is **not** the
  vector here — confirmed by a repo-wide grep of `accountantScope->`: every
  production call site (`PayrollController.php:49,104,178`,
  `ReportingController.php:159`) calls `scopedProjectIds()`.
  `scopedEmployeeIds()` has no production caller at all; it appears to be
  dead/reserved code. Do not "fix" this bug by touching it — the actual
  touch points are the two existence checks described above.
- This is functionally the same class of gap `showSlip()`'s own comment
  calls out ("list-level scoping alone wouldn't stop an accountant from
  deep-linking a stranger's slip by UUID") — the fix here should apply that
  same discipline one level deeper on *both* endpoints: to the *data
  returned*, not just row/slip-level existence.
- A fix likely needs `SalarySlipResource` (or the controller methods that
  feed it) to compute/attach a project-scoped view of the figures — e.g. a
  scoped subset of `lines` plus totals recomputed from just that subset —
  for accountant requests, on both the list and detail response, rather
  than gating access to the whole slip's data on a single matching line.
  Check whether `slipTotals()` (`backend/app/Services/PayrollService.php`)
  needs the same treatment for any aggregate total shown alongside a scoped
  list.
- **Excel exports checked — confirmed NOT a vector.** `exportBulkExcel()`
  and `exportEmployeesExcel()` (`PayrollController.php:311,339`) both call
  `$this->payroll->slipsQuery($period, $filters)` with **no** restriction
  argument (unrestricted, same as admin), which would leak just as badly if
  an accountant could reach them — but both routes sit under the
  `role:admin`-only group in `backend/routes/api.php:507-518`
  (`payroll/periods/{period}/export/bulk` and `.../export/employees`),
  disjoint from the `role:admin,accountant` group at lines 496-503 that
  holds `slips`/`showSlip`. An accountant cannot reach either export route,
  so no fix is needed there — noted here so a future reader doesn't
  re-derive it.
- Out of scope for this ticket: whether an accountant *should* be able to
  see a manager's pay at all for the shared project's line — that line
  itself seems intentional (FEAT-010's whole premise is project-accountant
  finance visibility). The bug is specifically about the **other, unrelated
  figures/lines** riding along on the same list/slip response.

## Relevant files
- `backend/app/Http/Controllers/Api/V1/Admin/PayrollController.php` (`slips`, lines 145-166; `showSlip`, lines 166-187)
- `backend/app/Services/PayrollService.php` (`slipsQuery`, `slipTotals`)
- `backend/app/Services/AccountantScopeService.php` (`scopedProjectIds`, `scopedEmployeeIds`)
- `backend/app/Http/Resources/SalarySlipResource.php`

## Acceptance criteria
- [ ] An accountant fetching `GET /api/v1/admin/payroll/periods/{period}/slips` (the list) sees, for each slip, only pay figures/totals that reflect their own scoped project(s) — not the employee's full-period aggregate across every project.
- [ ] An accountant fetching a single slip via `GET /api/v1/admin/payroll/periods/{period}/slips/{slip}` sees only the pay lines for their own scoped project(s) — not the employee's full slip.
- [ ] Both hold for engineer and manager employees on the slip (no role-specific carve-out).
- [ ] Existing admin behavior (full slip, all lines, full aggregates, on both list and detail) is unchanged.
- [ ] Feature test: an accountant scoped to Project A, given a slip with lines for Project A (their own) and Project B (not theirs, same employee) — the **list** response for that slip shows only Project-A-derived figures.
- [ ] Feature test: same scenario, the **detail** response only shows the Project A line(s).
- [ ] Feature test: both of the above repeated with the employee being a rostered manager rather than an engineer.

## Notes
Found during the final review of the "assign managers onto a project roster"
feature (`014d61a..247fa09`). Before that feature, this exact pair of code
paths already under-scoped engineer pay by the same mechanism; it was not
filed as a bug at the time, but rostering managers raises the stakes enough
that it's being filed now rather than deferred again. Consider whether an
engineer-only variant of this ticket is worth backfilling as a related, even
lower-severity issue — not created here to avoid inventing scope beyond what
was asked.
