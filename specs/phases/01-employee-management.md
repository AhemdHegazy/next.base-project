# Phase 1 — Employee Management

**Status:** not started
**Depends on:** Phase 0
**Goal:** Every other module attaches data (timesheets, attendance, leave, payroll) to an `employees` row. We need a fully working employee directory before any of those phases can ship.

---

## Feature gate

**Flag key:** `employees` · **Core:** ✅ yes (cannot be disabled)

This module is gated by the feature-flag system from Task 00-04. Wire it up while shipping the module — the gate is **not** an afterthought:

- **Backend:** wrap every employee route group with `feature:employees` middleware in `routes/api.php`.
- **Frontend:** wrap the `/employees` route in `<FeatureRoute flag="employees">` and the sidebar item in `<Feature flag="employees">`.
- **Seeder:** the `FeatureFlagSeeder` from Phase 0 already seeds this key with `is_core = true`. Do not duplicate it.

Because `employees` is a core flag, the admin Settings page renders its switch as disabled with the tooltip "Required — every other module depends on it." Confirm this still holds when shipping.

---

## Data model

### `employees`
| Column            | Type                                              | Notes |
| ----------------- | ------------------------------------------------- | ----- |
| `id`              | UUID PK                                           | matches `users.id` style |
| `user_id`         | UUID, nullable, FK → `users.id`, unique           | nullable so HR can add a person before issuing a login |
| `employee_code`   | varchar(32), unique                               | e.g. `RGD-0042` — auto-suggested, editable |
| `full_name_en`    | varchar(255)                                      | |
| `full_name_ar`    | varchar(255)                                      | |
| `department`      | varchar(64)                                       | enum-style: Engineering, Administration, Accounting, Management |
| `position`        | varchar(128)                                      | free text |
| `employment_type` | enum                                              | `full_time`, `part_time`, `contract` |
| `hire_date`       | date                                              | |
| `basic_salary`    | bigint (piasters)                                 | always integer |
| `phone`           | varchar(32), nullable                             | |
| `address`         | text, nullable                                    | |
| `national_id`     | varchar(32), nullable, unique                     | |
| `status`          | enum                                              | `active`, `inactive`, `terminated` (default `active`) |
| `manager_id`      | UUID, nullable, FK → `employees.id`               | reporting line — used by Phase 2/4 approvals |
| `notes`           | text, nullable                                    | |
| `created_at` / `updated_at` / `deleted_at` | timestamps + soft deletes | |

**Indexes:** `(department, status)`, `(manager_id)`, `(employee_code)`.

---

## Tasks

### Task 01-01 — Migration + model
**Backend**
- Migration `create_employees_table` matching the schema above.
- `app/Models/Employee.php`:
  - `HasFactory`, `SoftDeletes`, UUID boot trait.
  - `$fillable` covers every writable column.
  - Casts: `hire_date => date`, `basic_salary => integer`, `status` / `employment_type` cast to PHP enums (`app/Enums/EmploymentType.php`, `app/Enums/EmployeeStatus.php`).
  - Relationships:
    - `user()` → `belongsTo(User::class)`
    - `manager()` → `belongsTo(Employee::class, 'manager_id')`
    - `directReports()` → `hasMany(Employee::class, 'manager_id')`
    - `timesheets()` → `hasMany(Timesheet::class)` *(declared even though Phase 2 hasn't migrated yet — file scoped under PHPDoc until then)*
  - Scopes: `active()`, `inDepartment($dept)`, `managedBy($managerId)`.
  - Accessor: `displayName()` returns AR if locale is AR, else EN.
- Factory + seeder for 20 fake employees + the three role-seed users from Phase 0 linked to real employee rows.

**Done when** `php artisan migrate:fresh --seed` produces a populated employees table linked to the seeded users.

---

### Task 01-02 — Service + FormRequests + Resource
**Backend**
- `app/Services/EmployeeService.php`:
  - `createEmployee(array $data, ?array $accountData = null): Employee`
    - DB transaction.
    - Generates `employee_code` if not provided (`RGD-` + zero-padded next sequence).
    - If `$accountData` is supplied, also creates a `User` and links it.
  - `updateEmployee(Employee $employee, array $data): Employee`
  - `toggleStatus(Employee $employee): Employee`
  - `createUserAccount(Employee $employee, array $accountData): User`
  - `assignManager(Employee $employee, ?Employee $manager): Employee`
- `app/Http/Requests/Employee/StoreEmployeeRequest.php`
  - Authorize via `EmployeePolicy::create`.
  - Rules: `employee_code: nullable|unique`, `full_name_en|full_name_ar: required|string|max:255`, `department: required|in:...`, `position: required|string|max:128`, `employment_type: required|enum`, `hire_date: required|date`, `basic_salary: required|integer|min:0`, `phone: nullable|string|max:32`, `national_id: nullable|unique`, `status: nullable|enum`, `manager_id: nullable|uuid|exists:employees,id`.
  - Optional `account` block: `account.email: required_with:account|email|unique:users,email`, `account.role: required_with:account|in:user,manager,admin`.
- `UpdateEmployeeRequest`: same rules with unique-rule excluding current row.
- `app/Http/Resources/EmployeeResource.php`:
  - Returns `id, employee_code, full_name_en, full_name_ar, department, position, employment_type, hire_date, basic_salary_piasters, basic_salary_egp, phone, status, manager`, `user` (when loaded), and computed `years_of_service`.
- `EmployeePolicy`:
  - `viewAny`: admin + manager only.
  - `view`: admin, manager (if employee is in their tree), or self.
  - `create / update / delete / restore`: admin only.
  - `toggleStatus`: admin only.

---

### Task 01-03 — Controller + routes + tests
**Backend**
- `app/Http/Controllers/Api/V1/EmployeeController.php`:
  - `index` — paginated, supports `?search=&department=&status=&employment_type=&sort=&direction=&per_page=`.
  - `store` — uses `StoreEmployeeRequest`, calls service, returns 201 + `EmployeeResource`.
  - `show` — eager loads `user`, `manager`, `directReports`.
  - `update` — uses `UpdateEmployeeRequest`.
  - `destroy` — soft delete, admin only.
  - `toggleStatus`, `createAccount` — extra endpoints from spec.
- Routes (under `/api/v1` group, `auth:api` middleware):
  ```php
  Route::apiResource('employees', EmployeeController::class);
  Route::post('employees/{employee}/toggle-status', [EmployeeController::class, 'toggleStatus']);
  Route::post('employees/{employee}/create-account', [EmployeeController::class, 'createAccount']);
  ```
- Feature tests covering: list (admin sees all, user sees forbidden), create + validation, update, soft delete, policy denials, search + filter.

**Done when** all feature tests pass and hitting the endpoints from the frontend works end-to-end.

---

### Task 01-04 — Frontend: list page
**Files**
- `src/services/employeesGateway.ts` — typed wrapper around the API endpoints, returns parsed `Employee` objects.
- `src/types/employee.ts` — `Employee`, `EmployeeListParams`, `EmployeeStatus`, `EmploymentType`.
- `src/hooks/useEmployees.ts` — TanStack Query hooks: `useEmployeesList(params)`, `useEmployee(id)`, `useCreateEmployee`, `useUpdateEmployee`, `useDeleteEmployee`, `useToggleEmployeeStatus`. Each mutation invalidates `['employees']` and the specific detail key on success.
- `src/pages/admin/employees/EmployeesList.tsx`:
  - Header: title, "Add employee" primary button (admin only).
  - Search input (debounced 300 ms) + Department / Status / Employment-type filter dropdowns + Sort selector.
  - TanStack Table with columns: code, name (EN + AR stacked), department, position, hire date, status badge, actions menu.
  - Empty state, loading skeleton (8 rows), error state with retry.
  - Mobile breakpoint: render shadcn `Card` per row instead of table.
  - Pagination footer: "Showing X–Y of Z" + page nav.
  - Delete confirmation via shadcn `AlertDialog`.

**Done when** an admin can search, filter, paginate, and delete employees with no console errors.

---

### Task 01-05 — Frontend: create / edit form
**Files**
- `src/pages/admin/employees/EmployeeForm.tsx` — used at `/admin/employees/new` and `/admin/employees/:id/edit`.
- `src/pages/admin/employees/employeeFormSchema.ts` — zod schema mirroring backend FormRequest.

**UX**
- Sectioned card layout (Basic info → Employment → Contact → Account).
- "Account" section is a collapsible: when expanded, requires email + role.
- Salary input is number with thousand separators, stores piasters under the hood.
- Two-column on desktop, single-column on mobile.
- Sticky footer with `Cancel` (secondary) and `Save employee` (primary, loading state).
- Success → toast + navigate to detail page. Error → field-level errors from `error.details`.

---

### Task 01-06 — Frontend: detail / profile page
**File:** `src/pages/admin/employees/EmployeeDetail.tsx` at `/admin/employees/:id`.

**Sections**
- **Header card:** avatar (initials), name (AR + EN), position + department, status badge, action menu (Edit, Toggle status, Create account, Delete).
- **Tabs:**
  1. Information — read-only grid of every field.
  2. Projects — placeholder (filled in Phase 6).
  3. Timesheets — placeholder (filled in Phase 2).
  4. Leave history — placeholder (filled in Phase 4).
  5. Salary history — placeholder (filled in Phase 5).
  6. Documents — placeholder (filled in a later phase).
- 404 handling if employee not found.
- Breadcrumb: Dashboard › Employees › {Name}.

**Done when** the page renders all tabs (placeholders are okay) without errors and the action menu works.

---

## Phase 1 exit checklist

- [ ] All migrations + seeders committed and green.
- [ ] All employee endpoints + tests pass.
- [ ] Admin can do full CRUD from the UI; manager can view their team; user can view own profile.
- [ ] Role-based navigation routes are wired in `App.tsx`.
- [ ] Phase 2 can start without touching anything in Phase 1.
