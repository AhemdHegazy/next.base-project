# Claude Code Prompt — Allow future payment dates (remove "cannot be in the future" rule)

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (Laravel 12 in `backend/`, React 18 + TS in `src/`). **Read `CLAUDE.md` first** and follow its conventions. If anything contradicts it, stop and ask.

## Problem

When an accountant adds an invoice and checks "add a payment record" with a future `paid_on` date, the payment POST fails:
```
POST /api/v1/projects/{id}/payments → 422
{ "errors": { "paid_on": ["The payment date cannot be in the future."] } }
```
This blocks scheduling a payment dated in the future (e.g. recording the payment that accompanies a freshly created invoice). Remove the future-date restriction so `paid_on` may be today, past, **or** future. Keep it a required valid date.

## Exact changes

1. `backend/app/Http/Requests/ProjectPayment/StoreProjectPaymentRequest.php`
   - Line ~32: change
     ```php
     'paid_on' => ['required', 'date', 'before_or_equal:today'],
     ```
     to
     ```php
     'paid_on' => ['required', 'date'],
     ```
   - Remove the now-unused custom message (line ~49):
     ```php
     'paid_on.before_or_equal' => 'The payment date cannot be in the future.',
     ```

2. `backend/app/Http/Requests/ProjectPayment/UpdateProjectPaymentRequest.php`
   - Line ~33: change
     ```php
     'paid_on' => ['sometimes', 'required', 'date', 'before_or_equal:today'],
     ```
     to
     ```php
     'paid_on' => ['sometimes', 'required', 'date'],
     ```
   - Remove the matching `'paid_on.before_or_equal' => ...` message (line ~49).

3. **Frontend** — check the payment form (`src/components/projects/PaymentsTab.tsx` and any payment add/edit dialog + its zod schema) for a mirrored client-side "not in the future" / `max(today)` constraint on the date field. If present, remove it so the UI doesn't block future dates before the request is even sent. Keep "required, valid date".

## Verify

- Recording (and editing) a payment with a `paid_on` in the future now returns `201`/`200`, not `422`.
- The invoice + "add payment record" flow that triggered this works with a future date.
- Past and today dates still work; an empty/invalid date still fails with "payment date is required".
- Update the payment feature test(s) (`tests/Feature/.../ProjectPayment*Test.php`) so any assertion expecting a future-date rejection is removed/inverted to expect success.
- Run `composer test`, `composer lint:fix`, `composer analyze` (no new PHPStan errors above baseline). If you touched the frontend, run `bun run lint` and `bun run build`.

## Deliverable

Apply the changes, verify the flow, and summarize the files touched and any test updated. **Ask before** changing payment *amount* validation or anything beyond the `paid_on` date rule.
