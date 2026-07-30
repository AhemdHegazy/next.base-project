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
`backend/app/Http/Controllers/Api/V1/Admin/PayrollController.php::showSlip()`
(lines 174-183) authorizes an accountant to read a `SalarySlip` when **any
one line** of that slip touches one of their scoped projects:

```php
if ($user?->isAccountant()) {
    $projectIds = $this->accountantScope->scopedProjectIds($user);
    $touchesScope = ! empty($projectIds)
        && $slip->lines()->whereIn('project_id', $projectIds)->exists();
    abort_unless($touchesScope, 403);
}
```

If the check passes, the **entire slip** is returned — `$slip->load([...])`
then `new SalarySlipResource($slip)` — which includes every line for every
project that employee worked on that period, not just the line(s) that
touch the accountant's own project(s).

Before this feature (managers assignable onto a project roster), only
engineers could be rostered, so only an **engineer's** full compensation was
reachable this way — already a known shape of the FEAT-010 design (a
by-design narrow leak, presumably accepted at the time since engineer pay is
already visible to their PM). Now that a **manager** can be rostered
(`docs/superpowers/specs/2026-07-30-project-roster-managers-design.md`), the
same code path make a **manager's** full salary slip — a materially more
sensitive figure than an engineer's — reachable by any accountant whose
project that manager happens to log hours against.

## Expected behavior
An accountant reading a salary slip should see only the pay **lines** that
touch their own scoped projects (or the slip should be denied/redacted down
to those lines), regardless of whether the employee on the slip is an
engineer or a manager. Reaching a slip through one shared project should
never expose the employee's unrelated pay lines from other projects, and
should not depend on the employee's role.

## Investigation notes
- The vector is the **per-row read guard** on `showSlip()`
  (`PayrollController.php:174-183`), not the list endpoint
  (`indexSlips`/`slipsQuery`) — the list is scoped by project already (line
  ~49, ~104) and appears to only return per-project rows, not full slips.
  `showSlip` is the one place a full `SalarySlip` (all lines) is returned
  once *any* line matches.
- `AccountantScopeService::scopedEmployeeIds()`
  (`backend/app/Services/AccountantScopeService.php:44-58`) is **not** the
  vector here — confirmed by a repo-wide grep of `accountantScope->`: every
  production call site (`PayrollController.php:49,104,178`,
  `ReportingController.php:159`) calls `scopedProjectIds()`.
  `scopedEmployeeIds()` has no production caller at all; it appears to be
  dead/reserved code. Do not "fix" this bug by touching it — the actual
  touch point is the `$slip->lines()->whereIn('project_id', $projectIds)`
  existence check in `showSlip()`, which correctly scopes the *existence
  check* but not the *data returned*.
- This is functionally the same class of gap the per-row guard's own
  comment calls out ("list-level scoping alone wouldn't stop an accountant
  from deep-linking a stranger's slip by UUID") — the fix here should apply
  that same discipline one level deeper: to the *lines returned*, not just
  slip-level existence.
- A fix likely needs `SalarySlipResource` (or the `showSlip` controller
  method) to filter `$slip->lines` down to the accountant's scoped projects
  before serializing, rather than gating access to the whole slip on a
  single matching line. Check whether `slipTotals()`
  (`backend/app/Services/PayrollService.php` or wherever it lives) needs the
  same treatment for any per-slip total shown alongside the filtered lines.
- Out of scope for this ticket: whether an accountant *should* be able to
  see a manager's pay at all for the shared project's line — that line
  itself seems intentional (FEAT-010's whole premise is projectaccountant
  finance visibility). The bug is specifically about the **other, unrelated
  lines** riding along on the same slip response.

## Relevant files
- `backend/app/Http/Controllers/Api/V1/Admin/PayrollController.php` (`showSlip`, lines 166-187)
- `backend/app/Services/AccountantScopeService.php` (`scopedProjectIds`, `scopedEmployeeIds`)
- `backend/app/Http/Resources/SalarySlipResource.php`
- `backend/app/Services/PayrollService.php` (or equivalent — `slipsQuery`/`slipTotals`)

## Acceptance criteria
- [ ] An accountant fetching a salary slip via `GET /api/v1/admin/payroll/periods/{period}/slips/{slip}` sees only the pay lines for their own scoped project(s) — not the employee's full slip.
- [ ] This holds for both engineer and manager employees on the slip (no role-specific carve-out).
- [ ] Any slip-level total shown to the accountant reflects only the visible (scoped) lines, not the full slip total, or is hidden if that can't be made consistent.
- [ ] Existing admin behavior (full slip, all lines) is unchanged.
- [ ] Feature test: an accountant scoped to Project A, given a slip with lines for Project A (their own) and Project B (not theirs, same employee), only sees the Project A line(s) in the response.
- [ ] Feature test: same scenario but the employee is a rostered manager rather than an engineer.

## Notes
Found during the final review of the "assign managers onto a project roster"
feature (`014d61a..247fa09`). Before that feature, this exact code path
already under-scoped engineer pay by the same mechanism; it was not filed as
a bug at the time, but rostering managers raises the stakes enough that it's
being filed now rather than deferred again. Consider whether an
engineer-only variant of this ticket is worth backfilling as a related, even
lower-severity issue — not created here to avoid inventing scope beyond what
was asked.
