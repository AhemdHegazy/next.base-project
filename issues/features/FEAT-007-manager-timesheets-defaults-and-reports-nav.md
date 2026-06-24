# FEAT-007: Manager timesheets default filters + Reporting nav cleanup

## Module
Time tracking / Reporting — manager role.

## Priority
Medium

## Problem / motivation
Two related manager-facing cleanups on the same area of the app:

1. The manager timesheets list defaults to a narrow view (current month, "submitted" status only) when it should default to showing everything.
2. The manager sidebar's "Reporting" group only makes sense with two items in it; one of those (Invoicing) shouldn't be visible to managers at all, and once it's removed a one-item dropdown is pointless — flatten it.

## Requirements

### 1. Timesheets default filters
`src/pages/admin/timesheets/AdminTimesheetsList.tsx` currently defaults `month` to the current month and `status` to `'submitted'` (see `useState` calls near the top of the component). Change the defaults to "all months" / "all statuses".

**Note**: this component is shared — it's mounted at both `/admin/timesheets` and `/manager/timesheets` with no role-differentiating props. Changing the default affects both unless you make the default role-aware. Default to changing it for both (simpler, and "all/all" is a reasonable default for admin too) unless that turns out to visibly regress an existing admin workflow — if so, branch the default on role instead of skipping this requirement.

### 2. Reporting nav cleanup (manager only)
In `src/components/layout/ManagerLayout.tsx`, the nav currently has (around line 59-70):

```ts
{
  kind: 'group',
  icon: BarChart3,
  label: 'Reporting',
  key: 'reporting',
  section: 'finance',
  flags: ['reports'],
  children: [
    { kind: 'leaf', icon: Clock, label: 'Time Tracking Reporting', path: '/manager/reports/time-tracking', section: 'finance', flags: ['reports'] },
    { kind: 'leaf', icon: Receipt, label: 'Invoicing Reporting', path: '/manager/reports/invoicing', section: 'finance', flags: ['reports'] },
  ],
},
```

Replace this whole block with a single top-level leaf (no group/dropdown):

```ts
{ kind: 'leaf', icon: Clock, label: 'Time Tracking Reporting', path: '/manager/reports/time-tracking', section: 'finance', flags: ['reports'] },
```

Drop the "Invoicing Reporting" entry — managers should not see invoicing data.

**This needs to be enforced, not just hidden from the nav**:
- Remove (or re-guard) the `/manager/reports/invoicing` route in `src/App.tsx` so direct navigation to that URL doesn't still render `InvoicingReportPage` for a manager.
- Check `backend/app/Http/Controllers/Api/V1/ReportingController.php` — its route group is currently `auth:api` + `role:admin,manager` + `feature:reports` (per the class doc comment), covering both the time-tracking and invoicing report endpoints under one set of middleware. The invoicing endpoint specifically needs to become admin-only — split it into its own route with `role:admin`, rather than loosening/inlining a role check in the controller (per `CLAUDE.md`: never inline role checks; use route middleware or a Policy). Time-tracking reporting stays `role:admin,manager`.

## Out of scope
- Any change to the admin Reporting nav — admin keeps both reports.

## Relevant files
- `src/pages/admin/timesheets/AdminTimesheetsList.tsx`
- `src/components/layout/ManagerLayout.tsx`
- `src/App.tsx` (`/manager/reports/invoicing` route)
- `backend/app/Http/Controllers/Api/V1/ReportingController.php`
- `backend/routes/api.php` (wherever the reporting route group is defined)

## Acceptance criteria
- [ ] `/manager/timesheets` opens with "All months" and "All statuses" selected by default.
- [ ] Manager sidebar shows "Time Tracking Reporting" as a single top-level item, no "Reporting" dropdown, no "Invoicing Reporting" entry.
- [ ] Navigating directly to `/manager/reports/invoicing` as a manager no longer renders the invoicing report (redirect or 403 page, consistent with how other out-of-scope routes are handled elsewhere in the app).
- [ ] `GET /api/v1/reports/invoicing` returns 403 for a manager token; time-tracking report endpoint still works for manager.
- [ ] Feature test added covering the invoicing endpoint's new admin-only restriction.

## Notes
Reported against:
- https://erp.rigid-consultants.com/manager/timesheets
- https://erp.rigid-consultants.com/manager/reports/invoicing
