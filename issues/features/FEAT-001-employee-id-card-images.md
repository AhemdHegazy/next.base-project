# FEAT-001: Upload + preview national ID front/back on employee profile

## Module
Employee management

## Priority
Medium

## Problem / motivation
The employee record only stores `national_id` as plain text (`backend/app/Models/Employee.php`, column from `create_employees_table` migration). There is no way to attach the actual ID card images. Admin needs to upload the front and back of the employee's national ID at creation/edit time and preview them later on the employee's profile.

## Requirements
- Add two image upload fields ("ID front", "ID back") to the Add/Edit Employee form.
- Store both images (follow the existing `avatar_path` pattern already used for profile photos — see `add_avatar_path_to_employees_table.php` migration and however `avatar_path`/`avatar_url` is handled in `Employee.php` and the employee service/controller — reuse the same storage disk/visibility conventions, don't invent a new pattern).
- Show both images with a preview (click-to-enlarge or inline thumbnail is fine) on the employee profile **Information** tab at `/admin/employees/:id`.
- Validate file type (image only) and a reasonable max size; reuse whatever validation rule the avatar upload already uses if one exists.
- Uploading a new ID image replaces the old one (and removes the old file from storage — don't leak orphaned files).

## Out of scope
- OCR/extraction of ID data from the image.
- ID expiry tracking/reminders.

## Relevant files
- `backend/app/Models/Employee.php`
- `backend/database/migrations/2026_04_11_120100_create_employees_table.php` (reference for table shape) — add a new migration, don't edit this one
- migration that added `avatar_path` (pattern to copy) — find via `add_avatar_path_to_employees_table.php`
- `backend/app/Services/EmployeeService.php`
- `backend/app/Http/Requests/` — employee store/update requests
- `backend/app/Http/Resources/` — employee resource (expose new image URLs)
- `src/pages/admin/employees/EmployeeForm.tsx`
- `src/pages/admin/employees/employeeFormSchema.ts`
- `src/pages/admin/employees/EmployeeDetail.tsx` (Information tab — where `national_id` is currently rendered as plain text)
- `src/types/` employee type definition
- `src/services/` employee gateway

## Acceptance criteria
- [ ] New migration adds `id_front_path` and `id_back_path` (nullable) to `employees`, reversible.
- [ ] Add Employee form accepts front + back image upload.
- [ ] Edit Employee form lets admin replace either image independently; old file is deleted on replace.
- [ ] Employee profile → Information tab shows both images with preview, gracefully handling the case where one or both are missing (no broken image icon).
- [ ] FormRequest validates file type/size for both fields.
- [ ] Feature test covers upload, replace, and validation failure (wrong file type).
- [ ] AR + EN labels for both fields.

## Notes
Reported against:
- https://rigderp.next-version.net/admin/employees (Add employee)
- https://rigderp.next-version.net/admin/employees/0fef6345-93e4-4893-9fff-c3bb7f669983 (Information tab)
