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
- [x] New migration adds `id_front_path` and `id_back_path` (nullable) to `employees`, reversible.
- [x] Add Employee form accepts front + back image upload.
- [x] Edit Employee form lets admin replace either image independently; old file is deleted on replace.
- [x] Employee profile → Information tab shows both images with preview, gracefully handling the case where one or both are missing (no broken image icon).
- [x] FormRequest validates file type/size for both fields.
- [x] Feature test covers upload, replace, and validation failure (wrong file type).
- [~] English labels ("ID front"/"ID back") added. **AR N/A** — no i18n infrastructure (hardcoded-English convention).

## Implementation note
Mirrors the avatar pattern end-to-end: `id_front_path`/`id_back_path` columns
(reversible migration), model fillable + `id_front_url`/`id_back_url` accessors,
EmployeeResource fields, a `UploadIdImageRequest` FormRequest (image mime/size,
admin-only), and `uploadIdImage`/`deleteIdImage` controller actions (one
`side`=front|back param; replace deletes the old file) on
`POST|DELETE /employees/{id}/id-image`. Frontend: gateway + hooks, two
`ClickableImageInput`s in the form (pending-file-then-upload in create mode,
immediate in edit mode), and click-to-enlarge thumbnails on the Information tab
that only render when an image exists (no broken-image icon).
`EmployeeIdImageTest` (5): upload+replace deletes old, back independent of
front, non-image 422, delete clears file, non-admin 403.

## Notes
Reported against:
- https://rigderp.next-version.net/admin/employees (Add employee)
- https://rigderp.next-version.net/admin/employees/0fef6345-93e4-4893-9fff-c3bb7f669983 (Information tab)
