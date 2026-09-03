# Claude Code Prompt — Project Status CRUD (mirror of Task Status)

Copy everything below the line into Claude Code, run from the repo root.

---

You are working in the **Rigid ERP** monorepo (Laravel 12 backend in `backend/`, React 18 + TS frontend in `src/`). **Read `CLAUDE.md` first** and follow every convention (API envelope, thin controllers, Service/Policy/Resource/FormRequest layering, pagination, i18n AR+EN+RTL, feature-flag gating, Definition of Done). If anything here contradicts `CLAUDE.md` or `specs/`, stop and ask before improvising.

## Goal

Add a **Project Status CRUD** that mirrors the existing **Task Status** CRUD, expose it as a **dropdown when creating/editing a project's status**, and add a **"Change status"** action to the project actions menu. Admin manages the status list; the chosen status is selectable wherever a project status is set.

## Mirror this existing pattern exactly (Task Status)

Reuse the Task Status implementation as the template. Existing files to copy the pattern from:

- Backend: `app/Models/TaskStatus.php`; migration `database/migrations/2026_05_29_100001_create_task_statuses_table.php`; `app/Http/Controllers/Api/V1/TaskStatusController.php` (public `index`) and `app/Http/Controllers/Api/V1/Admin/TaskStatusController.php` (admin store/update/destroy/reorder); `app/Services/TaskStatusService.php`; `app/Policies/TaskStatusPolicy.php`; `app/Http/Resources/TaskStatusResource.php`; `app/Http/Requests/TaskStatus/{Store,Update,Reorder}TaskStatusRequest.php`; `database/seeders/TaskStatusSeeder.php`; routes in `routes/api.php`.
- Frontend: `src/hooks/useTaskStatuses.ts`; the task-status methods in `src/services/tasksGateway.ts`; the `TaskStatus` type in `src/types/task.ts`.

Status table fields to replicate: `id` (uuid), `name`, `color` (`#rrggbb`), `order`, `is_default` (boolean — used as the default when creating a project), `is_terminal` (boolean — marks a closing/archived state), timestamps.

## Backend work

1. **Migration `create_project_statuses_table`** — same columns as `task_statuses` (uuid id, name, color default `#6b7280`, order, is_default, is_terminal, timestamps).

2. **`app/Models/ProjectStatus.php`** (model) — mirror `TaskStatus` model: `HasUuids`, fillable, boolean/integer casts, `projects()` HasMany on `project_status_id`, `scopeOrdered`.
   - NOTE: there is currently a PHP **enum** `app/Enums/ProjectStatus.php`. To avoid a name clash, name the new Eloquent model carefully — prefer keeping the model as `App\Models\ProjectStatus` and **removing the enum** as part of the migration described in step 6, or, if you keep the enum temporarily, choose a non-colliding model name and tell me. Surface this decision.

3. **Controllers** — mirror Task Status: a public `ProjectStatusController@index` (any authenticated role, for dropdowns) and an admin `Admin\ProjectStatusController` with `store`, `update`, `destroy`, `reorder`. Keep controllers thin; delegate to a `ProjectStatusService`. `destroy` must return `422 STATUS_IN_USE` if any project references the status (same guard as Task Status delete).

4. **`ProjectStatusService`** — create/update/reorder/delete with the same transaction + in-use guard + single-default enforcement (only one `is_default` at a time) as `TaskStatusService`.

5. **Policy + FormRequests + Resource** — `ProjectStatusPolicy` (admin-only mutations, mirror `TaskStatusPolicy`), `Store/Update/ReorderProjectStatusRequest` (same validation rules incl. `color` regex `^#[0-9a-fA-F]{6}$`), `ProjectStatusResource` (flat shape like `TaskStatusResource`). FormRequest `authorize()` delegates to the policy.

6. **Convert Project.status from enum to FK** (this is the substantive change — handle carefully):
   - Add `project_status_id` (uuid, nullable, FK → `project_statuses`, indexed) to the projects table via a new migration.
   - **Data migration:** seed the `project_statuses` table (mirror the Task Status seeder — e.g. an `active`-equivalent default plus an `archived`-equivalent `is_terminal` status, and any others that make sense for this consultancy), then backfill each existing project's `project_status_id` from its current `status` enum value (`active` → the default status, `archived` → the terminal status). Migration must be reversible.
   - **Preserve existing semantics:** the current `enum('status', ['active','archived'])` column, the `ProjectStatus` PHP enum, `Project::scopeActive()`, the `toggle-status` endpoint, and any dashboard/timesheet/filter code depend on the active/archived distinction. Re-express "active" as *non-terminal status* and "archived" as *terminal status* (`is_terminal = true`). Update `scopeActive()` accordingly (join/whereHas on a non-terminal status). **Do not drop the old `status` column until the backfill and all references are updated.** List every place that reads `status` / `ProjectStatus` / `scopeActive` and confirm each still works. If removing the enum risks breaking another module, stop and ask before deleting it.

7. **Project model/service/resource/requests:**
   - `Project` — add `projectStatus(): BelongsTo`, add `project_status_id` to fillable, remove the `status` enum cast once converted.
   - `ProjectResource` — return the related status object (`project_status: { id, name, color, is_terminal }`) instead of a bare string; keep a backward-compatible `status` label only if other consumers still need it (note which).
   - `Store/UpdateProjectRequest` — replace the enum rule with `'project_status_id' => ['nullable','uuid','exists:project_statuses,id']`; default to the `is_default` status when omitted (handled in the service).
   - `ProjectService` — use `project_status_id` on create/update; default to the `is_default` record.

8. **Change-status endpoint** — replace/augment the existing `POST /projects/{id}/toggle-status` with a generic `PATCH /projects/{project}/status` taking `{ project_status_id }`, authorized via `ProjectPolicy` (admin always; manager for projects they manage — confirm against the role matrix in `specs/README.md`). Keep it idempotent and behind `feature:projects`. Remove or redirect the old toggle if it's no longer needed (note callers first).

9. **Routes** — add public `project-statuses` index and admin `project-statuses` CRUD + reorder under the existing auth group (admin writes under the `admin` prefix like task-statuses). Keep the project status routes consistent with the `feature:projects` gating where appropriate.

## Frontend work

1. **Types** — add a `ProjectStatus` interface in `src/types/project.ts` (`id, name, color, order, is_default, is_terminal`). Change the `Project` interface from `status: 'active' | 'archived'` to `project_status_id: string | null` + a nested `project_status` object. Remove/replace the hardcoded `PROJECT_STATUS_LABELS` map; update every consumer.

2. **Gateway + hooks** — add project-status methods to `src/services/projectsGateway.ts` (`getProjectStatuses`, `createProjectStatus`, `updateProjectStatus`, `deleteProjectStatus`, `reorderProjectStatuses`) mirroring the task-status gateway, plus `changeProjectStatus(id, project_status_id)`. Create `src/hooks/useProjectStatuses.ts` mirroring `useTaskStatuses.ts` (query + create/update/delete/reorder mutations with invalidation). Add a `useChangeProjectStatus()` mutation that invalidates the projects list + the project detail key.

3. **Project form** — replace the hardcoded active/archived `<select>` with a **query-driven dropdown** fed by `useProjectStatuses()` (same UX as the existing client/service/project-kind selects), showing the color swatch + name. Update `projectFormSchema.ts`: `project_status_id: z.string().uuid()` (default to the `is_default` status id).

4. **Project list filter** — replace the hardcoded "Active/Archived" status filter with options fetched from `useProjectStatuses()`. Changing the filter resets pagination to page 1.

5. **Change-status action** — in the project row actions menu (`ProjectsList.tsx`) and on the project detail page, replace the current Archive/Reactivate toggle with a **"Change status"** action that opens a small picker (dropdown/menu of statuses with color swatches) and calls `useChangeProjectStatus()`. Show a success/error toast. Gate visibility/enabled-state on the user's permission (admin always; manager for managed projects). Destructive transitions don't need AlertDialog, but keep the existing archive confirmation behavior if a status `is_terminal`.

6. **Admin management screen** — add a Project Statuses management UI mirroring however Task Statuses are managed (same place/pattern — e.g. Settings or an admin tab): list with color, name, default/terminal badges, create/edit/delete/reorder, all behind admin auth and the `projects` feature flag (`<Feature flag="projects">` / `<FeatureRoute flag="projects">`).

7. **i18n** — all new strings via `t('projects.*')` with AR + EN entries in `src/i18n/{ar,en}.json`; verify RTL at 375px.

## Tests & Definition of Done

- Backend: feature tests for `ProjectStatus` CRUD (admin happy path + non-admin 403 + validation failure + `STATUS_IN_USE` on delete), and for the project change-status endpoint (admin + manager-managed allowed, others 403). Update existing project tests affected by the enum→FK change.
- Migrations run forward **and** backward cleanly, including the data backfill; no orphaned `project_status_id`.
- Confirm `scopeActive`, dashboards, timesheet rollups, and project filters still behave after the conversion.
- Lists paginate via `ApiResponse::paginated()` / `DataTablePagination` where applicable (status lists are a short fixed-config list — that exception is allowed with a code comment, same as the feature-flag rows).
- Frontend pages keep loading/empty/error states; mobile at 375px; no console errors.
- Run `composer test`, `composer lint:fix`, `composer analyze` (no new PHPStan errors above baseline), `bun run lint`, `bun run build`. Fix anything you introduce.

## Deliverable

Implement end-to-end (backend → tests → frontend → tests → lint/build). Then summarize: files changed, how project status was migrated from enum to FK (and what happened to `active`/`archived` semantics and `scopeActive`), the new endpoints, and the tests added. **Ask before** dropping the old `status` column or the `ProjectStatus` PHP enum, adding any new migration that isn't reversible, or deviating from `CLAUDE.md`.
