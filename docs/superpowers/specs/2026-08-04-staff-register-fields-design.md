# Staff registration: trim to essentials, polish the lookup dropdowns

**Date:** 2026-08-04
**Status:** Approved, ready to implement

## Problem

`/teacher/register` (and `/manager/register`, which share `StaffRegister.tsx`)
asks for more than sign-up needs, and its three lookup dropdowns look unfinished
next to the fields above them.

1. **Phone and address belong to the profile, not the sign-up form.** Both are
   collected at registration today; neither is needed to create an account.
2. **The three selects don't match the other fields.** Every text input renders
   as a pill with a leading icon; `المنطقة` / `الإدارة التعليمية` / `المدرسة`
   use `inputClass(false)` — no icon, and the browser's native arrow.

Area → department → school cascading is already implemented and correct,
including clearing the child selects when a parent changes, and the API
cross-checks that the department belongs to the area and the school to the
department. Nothing to add there.

## The catch

Removing the two fields is not symmetric.

**Phone** is already `nullable` in `RegisterStaffRequest`, and both the teacher
and manager profiles already show and update it. Dropping it from the form is
all that is needed.

**Address** is not. Two things block it:

- `RegisterStaffRequest` has `'address' => 'required_if:role,teacher'`, so
  removing the input alone would 422 every teacher signup on a field no longer
  on screen.
- **The teacher profile has no address at all.** `Teacher\ProfileController`
  neither returns it from `serialize()` nor accepts it in `update()`, and
  `teacher/ProfilePage.tsx` has no input for it.

So "move address to the profile" is not a move — the destination does not exist.
Implementing only the literal request would make `address` permanently
unsettable for every teacher. Building the profile side is therefore in scope.

`users.address` is already `nullable` on the table and listed in
`User::$fillable`, so no migration is needed.

## Design

### 1. Dropdown polish — `StaffRegister.tsx`

The selects get the same treatment as the text inputs: `appearance-none`, a
leading icon in the same position and colour, and a custom `ChevronDown` on the
trailing edge. Icons: `MapPin` for المنطقة, `Building2` for الإدارة التعليمية,
`School` for المدرسة.

They stay native `<select>` rather than becoming shadcn `<Select>`. On mobile
the OS picker handles long lists better, and this screen is deliberately built
from bare inputs with inline focus styling — a shadcn control would introduce a
second visual language mid-form.

One extra touch: the placeholder option renders in the muted placeholder grey
while nothing is chosen, matching how the text inputs' placeholders read, then
switches to the normal foreground colour once a value is selected.

### 2. Registration drops phone and address

Both inputs go, along with their `FormState` keys, `emptyForm` entries,
`validate()` branches, and payload spreads. The teacher-only block collapses to
the school select alone.

`RegisterStaffRequest`: `'address' => 'required_if:role,teacher|nullable|...'`
becomes `'address' => 'nullable|string|max:500'`. The rule is kept rather than
deleted so an admin-side or future caller can still pass one, and the
`attributes()`/`messages()` entries stay valid.

`phone` needs no backend change — it is already `nullable` and simply stops
being sent.

### 3. Address gains a home — teacher profile

- `Teacher\ProfileController::serialize()` returns `address`.
- Its `update()` rules gain `'address' => 'sometimes|nullable|string|max:500'`,
  matching the register cap so the two cannot disagree.
- `teacher/ProfilePage.tsx` renders an address input beside phone, saved through
  the same form and the existing `handleFormError` path.

Managers are untouched: address was always teacher-only (`isTeacher`-gated), and
the manager profile keeps the fields it has.

## Testing

The register form's behaviour is inline JSX with no seam worth a unit test, and
the repo has no DOM-testing library — the existing frontend tests cover hooks and
registries. Verification is therefore the type-checker plus the recorded
baselines, and a backend check that a teacher can register without an address.

**Baselines** on this branch before the work:

| Gate | Command | Baseline |
|---|---|---|
| Frontend types | `npx tsc -p tsconfig.app.json --noEmit` | **52 errors**, none in `StaffRegister.tsx` or `teacher/ProfilePage.tsx` |
| Frontend tests | `npx vitest run` | **6 failed / 178 passed**, all 6 in `src/components/journey/activityRegistry.test.tsx` (unrelated) |

A `php -l` syntax check on both changed PHP files, and a route-level check that
`RegisterStaffRequest` no longer lists `address` as required for teachers.

## Scope

**In:** the three dropdowns' styling; removing phone and address from
registration; relaxing the backend rule; adding address to the teacher profile
(controller and page).

**Out:** the manager profile; converting the selects to shadcn; any change to
the cascading lookup logic or its cross-field validation; the student profile.
