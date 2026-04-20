# Phase 0 — Foundation

**Status:** in progress
**Depends on:** —
**Goal:** Make the existing Laravel + React scaffold ready for ERP modules. No business features yet — only the shared infrastructure that every phase will rely on.

---

## What already exists (do not rebuild)

- Laravel 12 project under `backend/` with JWT auth (`tymon/jwt-auth`).
- `User` model with UUID primary key, `role` field (currently `admin` / `user` only), and JWT claims.
- Auth endpoints under `/api/v1/auth/*` (register, login, refresh, logout, me, forgot/reset password, OTP verification).
- Admin user CRUD under `/api/v1/admin/users` with `role:admin` middleware.
- React + Vite + TS frontend with shadcn/ui, Tailwind, TanStack Query, react-hook-form + zod, react-router v6.
- `AuthContext`, `AdminRouteGuard`, `AdminLayout`, basic admin dashboard pages.

The legacy seeders (`ListingSeeder`, `BookingSeeder`, etc.) and any models named after the previous marketplace project are **out of scope** — leave them alone, they will be removed in a separate cleanup pass.

---

## Tasks

### Task 00-01 — Add `manager` role
**Why:** Every downstream module needs to differentiate engineer / manager / admin permissions.

**Backend**
- Migration: extend the `users.role` enum (or check constraint) to include `manager`. Use a raw SQL alter — Laravel doesn't ship enum-modify out of the box.
- `User` model: add `isManager()`, update `hasAnyRole()` callers, document the role list in a PHPDoc above `$fillable`.
- Middleware: confirm `role` middleware (resolved as `\Spatie\Permission` or custom) accepts comma-lists like `role:admin,manager`. If it's custom, extend it.
- `AdminUserSeeder`: seed one of each role for local dev (`admin@regd.local`, `manager@regd.local`, `engineer@regd.local`, all password `password`).
- Feature test: hitting a `role:manager` route as an `admin` returns 200; as a `user` returns 403; as `manager` returns 200.

**Frontend**
- Add `manager` to the role union type in `src/types/auth.ts` (create the file if missing).
- `AuthContext`: expose `isAdmin`, `isManager`, `isUser` helpers.
- `AdminRouteGuard`: accept an optional `roles` prop (`('admin' | 'manager')[]`) and 403 redirect when the user's role isn't in the list.

**Done when**
- `php artisan migrate:fresh --seed` produces three users, one of each role.
- All three can log in via the existing `/auth` page.
- Visiting `/admin` as `user` redirects to a 403 page; as `manager` lands on a manager dashboard placeholder; as `admin` lands on the existing admin dashboard.

---

### Task 00-02 — API response envelope + base controller
**Why:** Every controller in every phase will use the same response shape, so we standardise it once.

**Backend**
- Create `app/Traits/ApiResponse.php` with `success($data, $message = null, $status = 200)`, `error($code, $message, $details = null, $status = 400)`, `paginated($paginator, $resource = null)`.
- Update `app/Http/Controllers/Controller.php` (the base) to `use ApiResponse`.
- Envelope shape:
  ```json
  { "success": true, "data": {}, "error": null, "meta": { "page": 1, "per_page": 25, "total": 100 } }
  ```
- Update existing `AuthController` and `Admin\UserController` to use the trait. Keep behaviour byte-identical.

**Frontend**
- `src/services/apiClient.ts` (create if missing): axios instance with base URL from `VITE_API_BASE_URL`, interceptors for JWT injection, refresh-on-401, and envelope unwrapping (`response.data.data`).
- A typed `ApiError` class that pulls `error.code` / `error.message` / `error.details`.

**Done when**
- Hitting `/api/v1/auth/me` returns the new envelope and the frontend `useAuth()` still works without changes to consumer components.

---

### Task 00-03 — Shared frontend layout + navigation
**Why:** The current `AdminLayout` only knows about admin routes. Engineers and managers need their own nav.

**Frontend**
- Refactor `AdminLayout` → `AppLayout` with a role-aware sidebar:
  - **Admin** sees: Dashboard, Employees, Projects, Timesheets (review), Attendance, Leave (review), Payroll, Reports, Settings.
  - **Manager** sees: Dashboard, My Team, Projects, Timesheets (review), Leave (review), Reports.
  - **User** sees: Dashboard, My Timesheets, My Attendance, My Leave, My Profile.
- Header shows: company logo placeholder, current user name + role chip, language toggle (AR/EN), logout.
- Mobile: sidebar collapses behind a hamburger; nav becomes a drawer.
- Use shadcn `Sheet` for the mobile drawer, `DropdownMenu` for the user menu.

**Done when**
- All three seeded users see only their nav items.
- Resizing to <768 px collapses the sidebar correctly.

---

### Task 00-04 — Module feature-flag system ⭐
**Why:** Admins need to turn whole modules on and off from a settings page without a developer involved. When a module is **off**, its sidebar entry, routes, and API endpoints all disappear. When it's **on**, everything reappears for users with the correct role. This is the central toggle that gates every module from Phase 1 onward.

**Backend**
- Migration `create_feature_flags_table`:
  | Column        | Type          | Notes |
  | ------------- | ------------- | ----- |
  | `id`          | UUID          | |
  | `key`         | varchar(64) unique | machine name (`employees`, `time_tracking`, `attendance`, …) |
  | `name`        | varchar(128)  | display label for the admin settings page |
  | `description` | text, nullable | one-line explanation of what the flag controls |
  | `is_enabled`  | boolean       | default `true` |
  | `is_core`     | boolean       | core flags cannot be disabled (e.g. `employees`, `auth`) |
  | `category`    | varchar(32)   | grouping for the settings UI: `module`, `feature`, `experimental` |
  | `updated_by`  | UUID, nullable, FK → users.id | last admin to flip it |
  | `created_at` / `updated_at` | timestamps | |
- `app/Models/FeatureFlag.php` with scopes `enabled()` and `byKey($key)`.
- `app/Services/FeatureFlagService.php`:
  - `isEnabled(string $key): bool` — cached for 60 seconds via `Cache::remember`.
  - `enable(string $key, User $admin): FeatureFlag`
  - `disable(string $key, User $admin): FeatureFlag` — refuses if `is_core` is true.
  - `all(): Collection` — for the settings page and the bootstrap endpoint.
  - `flush(): void` — clear the 60s cache (called automatically on enable/disable).
- `app/Http/Middleware/EnsureFeatureEnabled.php`:
  - Used as `feature:employees` on route groups.
  - Returns a `503` envelope `{ code: "FEATURE_DISABLED", message: "This module is currently disabled" }` if the flag is off.
  - Registered in `bootstrap/app.php` (Laravel 12) as alias `feature`.
- Endpoints:
  - `GET /api/v1/feature-flags` — public-ish (still requires `auth:api`), returns `[{ key, is_enabled }]` only — no descriptions, no audit data. Used by the frontend bootstrap.
  - `GET /api/v1/admin/feature-flags` — admin only, returns the full list.
  - `PUT /api/v1/admin/feature-flags/{key}` — admin only, body `{ is_enabled: boolean }`. Refuses to disable core flags.
- Seeder `FeatureFlagSeeder`: seed every module key with `is_enabled = true` and the right `is_core` value. Idempotent. Run from `DatabaseSeeder`.
- Initial seed:
  | Key             | Name                  | Core? | Default |
  | --------------- | --------------------- | :---: | :-----: |
  | `employees`     | Employee Management   | ✅    | on |
  | `time_tracking` | Time Tracking         | —     | on |
  | `attendance`    | Attendance            | —     | on |
  | `leave`         | Leave Management      | —     | on |
  | `payroll`       | Payroll               | —     | on |
  | `projects`      | Project Management    | —     | on |
  | `reports`       | Reports & Dashboard   | —     | on |
- Feature tests:
  - Hitting a `feature:foo` route when `foo` is enabled returns 200.
  - Hitting it when `foo` is disabled returns 503 with `FEATURE_DISABLED`.
  - Disabling a `is_core` flag returns 422.
  - Cache invalidates within one second of toggling.

**Frontend**
- `src/types/featureFlags.ts` — `FeatureKey` union (`'employees' | 'time_tracking' | …`), `FeatureFlag` interface.
- `src/services/featureFlagsGateway.ts` — `getFeatureFlags()`, `getAdminFeatureFlags()`, `toggleFeatureFlag(key, enabled)`.
- `src/hooks/useFeatureFlags.ts` — TanStack Query hook that fetches `/feature-flags` once on app boot and caches for the session. `useFeature(key): boolean` is the main consumer hook.
- `src/components/common/Feature.tsx` — wrapper:
  ```tsx
  <Feature flag="employees">{children}</Feature>
  <Feature flag="employees" fallback={<DisabledModuleNotice />}>{children}</Feature>
  ```
  When the flag is off, renders `null` (or `fallback`).
- Sidebar nav: each item declares its `flag` key; the sidebar filters out items whose flag is off **before** rendering.
- Router: each protected route is wrapped in `<FeatureRoute flag="employees">…</FeatureRoute>`. When the flag is off, redirects to a `/disabled-module` page that says "This module has been turned off by your administrator".
- Admin **Settings → Modules** page (`/admin/settings/modules`) — list of all flags with a switch per row. Toggling fires the admin endpoint, then invalidates the `feature-flags` query so the rest of the app reacts within 100 ms.

**Done when**
- Toggling `employees` off in the admin UI hides the Employees nav item, the routes 404, and any direct API call returns 503 — all within one navigation.
- Re-enabling it makes everything reappear without a page refresh.
- A `is_core` flag (`employees`) shows a disabled switch with a tooltip "Required — cannot be disabled".

---

### Task 00-05 — Cleanup + i18n bootstrap
**Backend**
- Add `app/Exceptions/Handler.php` overrides so any unhandled exception in an `/api/v1/*` route returns the standard error envelope (never an HTML stack trace).

**Frontend**
- Install `react-i18next` + `i18next-browser-languagedetector`. Create `src/i18n/index.ts`, `src/i18n/locales/en.json`, `src/i18n/locales/ar.json`.
- Wire `<html dir>` to flip on language change.
- Seed the JSON files with: `nav.*`, `auth.*`, `common.*` (save, cancel, delete, confirm, loading, empty, error).

**Done when**
- Language toggle in the header switches the whole UI + flips RTL.
- Throwing `abort(500)` in any controller returns the JSON envelope, not HTML.

---

## Phase 0 exit checklist

- [ ] Three seeded users, three working roles.
- [ ] Response envelope used everywhere, frontend unwraps it transparently.
- [ ] Role-aware navigation works on desktop + mobile.
- [ ] **Module feature-flag system in place — toggling a flag from the admin UI hides the module everywhere within one navigation.**
- [ ] AR/EN toggle works, RTL flips.
- [ ] All existing auth tests still pass.
