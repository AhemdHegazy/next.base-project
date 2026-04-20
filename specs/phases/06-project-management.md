# Phase 6 — Project Management (Light)

**Status:** not started
**Depends on:** Phase 1, Phase 2 (extends the minimum project model from Phase 2)
**Goal:** Promote the lightweight `projects` table from Phase 2 into a real, manageable module: project CRUD, client linkage, engineer assignments, time-entry rollups. Gantt / Kanban / revisions are still **out of scope** for this phase.

---

## Feature gate

**Flag key:** `projects` · **Core:** — (admin can disable)

- **Backend:** wrap every project + client + service route with `feature:projects` middleware.
- **Frontend:** wrap `/admin/clients`, `/admin/projects`, `/admin/projects/new`, `/admin/projects/:id`, and any read-only project routes in `<FeatureRoute flag="projects">`. Sidebar items wrapped in `<Feature flag="projects">`.
- Phase 2 (`time_tracking`) reads from the `projects` table. If `projects` is disabled, the timesheet grid should still let engineers log time against **already-assigned** projects, but new project assignments cannot be created. The grid project picker disables the "Add new project assignment" UI when this flag is off.

---

## Schema additions

We extend Phase 2's `projects` table:

| New column        | Type     | Notes |
| ----------------- | -------- | ----- |
| `client_id`       | UUID FK → clients | replaces `client_name` text |
| `service_id`      | UUID FK → services | replaces `service_name` text (kept for backwards-compat in views) |
| `project_manager_id` | UUID FK → employees, nullable | the lead PM |
| `estimated_hours` | integer  | |
| `start_date`      | date, nullable | |
| `end_date`        | date, nullable | |
| `submission_date` | date, nullable | |
| `revision_number` | varchar(8), nullable | e.g. `R03` |
| `priority`        | tinyint  | 1 (high) – 5 (low) |
| `notes`           | text, nullable | |

### `clients`
| Column | Type | Notes |
| ------ | ---- | ----- |
| `id` | UUID | |
| `name_en` | varchar(255) | |
| `name_ar` | varchar(255) | |
| `type` | varchar(64) | e.g. Contractor, Owner, Consultant |
| `contact_person` | varchar(128), nullable | |
| `phone` | varchar(32), nullable | |
| `email` | varchar(255), nullable | |
| `address` | text, nullable | |
| `status` | enum (`active`, `inactive`) | |
| timestamps + soft deletes | | |

### `services`
| Column | Type | Notes |
| ------ | ---- | ----- |
| `id` | UUID | |
| `name_en` | varchar(64) | |
| `name_ar` | varchar(64) | |
| `is_active` | boolean | |
| `sort_order` | smallint | |

Seed services with: Concrete Design, Steel Design, Technical Report, Site Inspection, Site Supervision, Shop Drawings, Meetings & Coordination, Mogamaa Requirement, Concrete Review & Validation, Invoice Revision, Tender Preparation, Other.

---

## Tasks

### Task 06-01 — Migrations + models
- Create `clients` and `services` tables.
- Alter `projects` to add the new columns + FKs (preserving Phase 2 data via a backfill: try to match `client_name` → `clients.name_en`).
- Models: `Client`, `Service`, extend `Project` with the new relationships and rollup methods (`totalHours()`, `totalOvertime()`, `engineerCount()`).

### Task 06-02 — Services + endpoints
- `ClientService`, `ProjectService` (CRUD + assignments).
- Controllers + routes for `clients`, `services`, `projects`, plus `projects/{id}/assignments` (sync engineer assignments).
- Policies: admin / manager full; engineer read-only on assigned projects.

### Task 06-03 — Frontend
- `/admin/clients` — CRUD list + form.
- `/admin/projects` — list with filters (client, service, status, manager).
- `/admin/projects/new` and `/admin/projects/:id/edit` — form with assignment multiselect.
- `/admin/projects/:id` — detail page with tabs: Overview, Assigned engineers, Hours rollup (pulls from Phase 2), Documents (placeholder).
- Manager view: same pages but scoped to projects they manage.
- Engineer view: read-only project list scoped to assignments.

---

## Phase 6 exit checklist
- [ ] Engineers cannot log time against an unassigned project.
- [ ] Project detail rolls up hours from approved timesheets correctly.
- [ ] Service + client lookups feed the project form via async select.
