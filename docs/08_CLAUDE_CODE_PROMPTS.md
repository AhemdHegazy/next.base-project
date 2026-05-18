# Claude Code Prompts — Phased Build Playbook

> **How to use:** paste each prompt verbatim into Claude Code at the project root, **in order**. Each prompt assumes the previous one has completed and all tests pass. Read the diff, run tests, commit, then proceed to the next prompt.

---

## Global decision block (fill once, reference everywhere)

```
PROJECT_NAME=bis-futureskill
API_URL=https://api.bis-futureskill.sa
FRONTEND_URL=https://bis-futureskill.sa
PHP_VERSION=8.3
LARAVEL_VERSION=11
NODE_VERSION=20
DB=MySQL 8.0 / utf8mb4_unicode_520_ci
CACHE=Redis 7
LOCALE_DEFAULT=ar
LOCALE_FALLBACK=en
FONT=GE SS Two (public/fonts/gess-two/GE-SS-Two.otf)
ROLES=admin,manager,teacher,student
```

---

## Prompt 0 — Project scaffold (backend + frontend)

```
Read docs/00_README.md, docs/02_PHASE_0_OVERVIEW_REQUIREMENTS.md, and docs/03_PHASE_1__ARCHITECTURE.md before starting.

Set up the full monorepo scaffold:

BACKEND (backend/):
1. Create a new Laravel 11 project in backend/ (composer create-project laravel/laravel backend)
2. Install packages:
   - laravel/sanctum
   - laravel/horizon
   - barryvdh/laravel-cors (or use Laravel's built-in cors config)
   - spatie/laravel-query-builder
   - maatwebsite/excel (PhpSpreadsheet wrapper for report exports)
   - pestphp/pest + pestphp/pest-plugin-laravel (dev)
   - larastan/larastan (dev)
3. Configure config/cors.php to allow FRONTEND_URL and localhost:5173
4. Create config/app.php with: locale=ar, fallback_locale=en, timezone=Asia/Riyadh
5. Create .env.example matching docs/07_PHASE_5_ADMIN_ANALYTICS_DEPLOYMENT.md §6
6. Create lang/ar/validation.php and lang/en/validation.php with Arabic-first messages
7. Create Makefile with: make install, make dev, make test, make migrate

FRONTEND (frontend/):
1. Create a new React 18 + TypeScript project with Vite in frontend/ (pnpm create vite frontend --template react-ts)
2. Install packages:
   - tailwindcss, postcss, autoprefixer (+ tailwindcss-rtl or use logical utilities)
   - @radix-ui/react-* (via shadcn/ui init: pnpm dlx shadcn@latest init)
   - react-router-dom v6
   - axios
   - i18next + react-i18next
   - zustand
   - @tanstack/react-query v5
   - @tanstack/react-table
   - react-hook-form + @hookform/resolvers + zod
   - dayjs + dayjs/locale/ar
   - lucide-react
   - sonner
3. Copy public/branding/ to frontend/public/branding/
4. Copy public/fonts/gess-two/ to frontend/public/fonts/gess-two/
5. Copy docs/images/journy image.png to frontend/public/images/journy-image.png
6. Create src/theme/index.css:
   - @font-face for GE SS Two (regular + light) from /fonts/gess-two/GE-SS-Two.otf
   - CSS custom properties: --color-primary, --color-secondary, --color-surface, --color-muted, etc.
   - Tailwind directives
7. Create tailwind.config.ts mapping CSS variables to Tailwind color names
8. Create src/i18n/ar.json and src/i18n/en.json with placeholder keys for all major sections
9. Create src/i18n/index.ts initializing i18next with ar default
10. Create src/stores/auth.ts (Zustand: user, token, setAuth, clearAuth) with localStorage persistence
11. Create src/stores/locale.ts (Zustand: locale, setLocale) with localStorage persistence
12. Create src/api/client.ts (axios instance with Bearer token + Accept-Language interceptors)
13. Create index.html with <html dir="rtl" lang="ar">
14. Verify: pnpm run build succeeds; GE SS Two loads on the test page

DOCKER:
1. Create docker-compose.yml with services: backend (PHP 8.3 + Nginx), frontend (Node 20), db (MySQL 8.0), redis (Redis 7), horizon
2. Create Dockerfile.backend and Dockerfile.frontend
3. Run docker-compose up and verify both services respond

Commit with message: "feat: scaffold backend + frontend monorepo"
```

---

## Prompt 1 — Database schema & models

```
Read docs/04_PHASE_2_DATABASE_SCHEMA.md before starting.

Generate the full database layer:

MIGRATIONS (in backend/database/migrations/, in the exact order from §4):
- 000001: areas
- 000002: departments
- 000003: schools
- 000004: users
- 000005: personal_access_tokens (Sanctum)
- 000006: password_reset_tokens
- 000007: teacher_student
- 000008: activities
- 000009: student_grades
- 000010: grade_history

Match exact column names, types, constraints, indexes, and character sets from §2 of the schema doc.

MODELS (in backend/app/Models/):
- Area, Department, School, User, Activity, StudentGrade, GradeHistory
- Add all relationships and scopes from §3
- User model: implement assignedStudents(), assignedTeacher(), isAtCapacity(), journeyComplete() as documented
- Use SoftDeletes on Area, Department, School, User

FACTORIES (backend/database/factories/):
- UserFactory with states: admin(), manager(), teacher(), student()
- AreaFactory, DepartmentFactory, SchoolFactory, ActivityFactory, StudentGradeFactory

SEEDERS (backend/database/seeders/):
- AreasSeeder: all 13 KSA regions from §2.1
- ActivitiesSeeder: all 12 journey activities from §2.6 with default rubric JSON from §2.6
- AdminUserSeeder: create one admin user using ADMIN_EMAIL + ADMIN_PASSWORD from .env
- DemoDataSeeder: (local only, guarded by APP_ENV=local) — 3 departments, 5 schools, 2 managers, 5 teachers, 20 students, sample grades
- DatabaseSeeder: run in order: Areas → Activities → Admin → Demo (if local)

TESTS (backend/tests/):
- Unit/Models: test User scopes (managers(), teachers(), students(), inArea(), active())
- Unit/Models: test User::isAtCapacity() (true at 100, false at 99)
- Unit/Models: test User::journeyComplete() (true when all activities graded ≥ min_score)
- Feature/Seeds: test AreasSeeder produces 13 rows, ActivitiesSeeder produces 12 rows

Run: php artisan migrate:fresh --seed and verify no errors.
Run: ./vendor/bin/pest and verify all tests pass.

Commit: "feat: database schema, models, factories, seeders"
```

---

## Prompt 2 — Auth API

```
Read docs/05_PHASE_3_BACKEND_API.md §1.1 (public routes) and §2 (AuthController) before starting.

Implement authentication:

BACKEND:
1. Create app/Http/Controllers/AuthController.php with methods:
   - login: validate email+password; check is_active (403 if false); return Sanctum token + UserResource
   - forgotPassword: validate email; create password_reset_tokens row; dispatch SendPasswordResetEmail job
   - resetPassword: validate token+email+password+password_confirmation; update password; delete token
   - logout: delete current Sanctum token
   - me: return UserResource for authenticated user
   - updateProfile: validate name, phone (optional), password change (optional); update user

2. Create app/Domain/Auth/Actions/:
   - LoginUser.php
   - SendPasswordResetLink.php
   - ResetPassword.php (expires after 60 minutes, reject stale tokens)
   - UpdateProfile.php

3. Create app/Jobs/SendPasswordResetEmail.php (queued, uses Mailable)
4. Create app/Jobs/SendWelcomeEmail.php (queued)
5. Create app/Http/Requests/LoginRequest.php, ForgotPasswordRequest.php, ResetPasswordRequest.php, UpdateProfileRequest.php
6. Create app/Http/Resources/UserResource.php (as specified in Phase 3 §6)
7. Create app/Http/Middleware/CheckRole.php and EnsureUserIsActive.php
8. Register middlewares in bootstrap/app.php
9. Create routes/api.php with auth routes (no auth) and profile routes (auth:sanctum + active)
10. Create lang/ar/auth.php and lang/en/auth.php with messages for invalid credentials, account inactive, token expired

FRONTEND:
1. Create src/api/auth.ts:
   - login(email, password) → store token + user in Zustand, redirect to role dashboard
   - logout() → clear Zustand + localStorage, redirect to /login
   - forgotPassword(email)
   - resetPassword(token, email, password, password_confirmation)
   - me() → return current user
2. Create src/pages/auth/Login.tsx:
   - GE SS Two font, RTL Arabic layout
   - logo.png above form card
   - bg-assessment.png background
   - Email + password fields (react-hook-form + Zod)
   - Show API error below form
   - "نسيت كلمة المرور؟" link
3. Create src/pages/auth/ForgotPassword.tsx
4. Create src/pages/auth/ResetPassword.tsx
5. Create src/components/shared/RoleGuard.tsx (redirect to /login if no token; redirect to correct dashboard by role)
6. Wire up React Router for /login, /forgot-password, /reset-password

TESTS (backend):
- Feature/Auth: login success (all 4 roles), login fails (wrong password, inactive account)
- Feature/Auth: forgot-password creates token, reset-password changes password + deletes token, expired token rejected
- Feature/Auth: logout deletes token; me returns correct user

Commit: "feat: authentication (login, password reset)"
```

---

## Prompt 3 — Geographic & user management API (admin)

```
Read docs/05_PHASE_3_BACKEND_API.md §1.3 (admin routes) before starting.

Implement all admin CRUD endpoints:

BACKEND:

1. Create controllers: AreaController, DepartmentController, SchoolController, UserController, AssignmentController
2. Create Domain actions:
   - Geography: CreateArea, UpdateArea, DeleteArea (soft; reject if departments exist)
   - Geography: CreateDepartment, UpdateDepartment, DeleteDepartment (soft; reject if schools exist)
   - Geography: CreateSchool, UpdateSchool, DeleteSchool (soft)
   - Users: CreateUser (dispatch SendWelcomeEmail), UpdateUser, DeleteUser (soft), SetUserActive
   - Users: AssignStudentToTeacher (enforce same area + max 100 capacity), UnassignStudent
3. Create FormRequests:
   - StoreAreaRequest, UpdateAreaRequest
   - StoreDepartmentRequest, UpdateDepartmentRequest
   - StoreSchoolRequest, UpdateSchoolRequest
   - StoreUserRequest (with role-conditional validation as in Phase 3 §5), UpdateUserRequest
   - AssignStudentRequest
4. Create API Resources: AreaResource, DepartmentResource, SchoolResource
5. Register all admin routes in routes/api.php under /api/admin prefix with middleware [auth:sanctum, active, role:admin]
6. Implement paginated listing with search (name/email) and filters (area_id, department_id, school_id, role, is_active) using spatie/laravel-query-builder

TESTS (Feature/Admin):
- CRUD areas: list, create, show, update, soft delete, reject delete if departments exist
- CRUD departments (same pattern)
- CRUD schools (same pattern)
- Users: create (each role), update, activate, deactivate, delete
- Assignment: assign student (success), reject if different area, reject if teacher at capacity, reassign removes old assignment

Commit: "feat: admin CRUD (areas, departments, schools, users, assignments)"
```

---

## Prompt 4 — Manager, teacher, student APIs + activity config

```
Read docs/05_PHASE_3_BACKEND_API.md §1.4–§1.6 and §1.3 (admin activities) before starting.

BACKEND:

MANAGER ROUTES (/api/manager, middleware: auth:sanctum + active + role:manager):
1. Reuse DepartmentController, SchoolController, UserController — add manager scope (filter by auth()->user()->area_id)
2. Manager cannot exceed their area: policies enforce area_id match
3. Create ManagerPolicy: manager can only manage users/schools/departments in their area_id

TEACHER ROUTES (/api/teacher):
1. StudentController@index: return paginated assigned students (via teacher_student pivot) for current teacher
2. StudentController@show: single student with journey progress
3. GradeController@store: submit grade (SubmitGrade action, with grade_history write)
4. GradeController@update: update grade (UpdateGrade action, with grade_history write)
5. GradeController@studentGrades: all grades for a specific student
6. ActivityController@index (teacher): return all active activities with rubric_json parsed

STUDENT ROUTES (/api/student):
1. JourneyController@index: activities grouped by station (1/2/3) with own grade for each (null if not graded)
2. GradeController@myGrades: student's own grades
3. StudentController@myTeacher: assigned teacher info (UserResource)
4. StudentController@progress: { total, graded, passed, completion_percent }

ADMIN ACTIVITIES:
1. ActivityController@index and @show: return all activities with rubric
2. ActivityController@update: allow admin to update min_score, max_score, rubric_json
   - Validate: min_score ≥ 1, max_score ≤ 10, min_score < max_score
   - Validate rubric_json has keys for each score in [min_score..max_score]

PUBLIC:
1. PublicController@stats: return { students_count, teachers_count, schools_count, areas_count, activities_count }

TESTS:
- Manager scope: manager cannot read/write outside their area (403 tests)
- Teacher: cannot grade a student they are not assigned to (403)
- Teacher: submit grade within range (success); outside range (422); update grade writes history
- Student: can only see own journey and grades (not other students')
- Activity update: min > max rejected; rubric missing score level rejected

Commit: "feat: manager/teacher/student APIs + activity grading config"
```

---

## Prompt 5 — Landing page

```
Read docs/06_PHASE_4_FRONTEND.md §3.1 and the branding assets in frontend/public/branding/ before starting.

Build the public landing page at src/pages/public/Landing.tsx.

Requirements:
1. Language is Arabic RTL by default. English LTR when locale=en.
2. Use GE SS Two font throughout. All sizes from Tailwind config.
3. Use public/branding/ assets (logo.png, logo-w.png, bg3.jpg, bg4.jpg, icons/).
4. Use public/images/journy-image.png for the journey section.
5. All text from i18n (ar.json / en.json). Add all landing page keys.
6. Fetch stats from GET /api/public/stats (use TanStack Query; show skeleton during load).

SECTIONS:
1. Navbar: sticky top, logo + site name (AR), LangToggle button (AR ↔ EN), "تسجيل الدخول / Login" CTA
2. Hero: full-width bg3.jpg background, large headline (ar: "رحلة المؤثر المهاري"), subtitle, CTA button → /login
3. About: two-column (text + journy-image.png). Text: program description in AR/EN.
4. Journey stations: 3 cards in a row (station 1, 2, 3) — each with icon (from icons/ folder), station number badge, title AR, duration, 1-line description. Cards have hover effect.
5. Stats: 4 animated count-up cards — Students, Teachers, Schools, Areas. Data from /api/public/stats.
6. How it works: 4 numbered steps with icons.
7. FAQ: accordion with 5 questions (AR/EN). Use Radix Accordion.
8. Footer: logo-w.png (white), quick links, copyright "© 2026 منصة رحلة المؤثر المهاري", LangToggle.

Design notes:
- Use bg-primary for CTA buttons.
- Section backgrounds alternate: white → light gray → white → primary-tinted.
- Hero overlay: semi-transparent dark gradient over bg3.jpg so text is readable.
- All sections have min-height sections with centered content.
- Mobile-responsive (single column on mobile, 3-col on desktop for station cards).

After building: run pnpm run build and visually verify both AR and EN layouts in browser.

Commit: "feat: bilingual landing page with branding"
```

---

## Prompt 6 — Admin dashboard & CRUD pages

```
Read docs/06_PHASE_4_FRONTEND.md §3.3 before starting.

Build all admin frontend pages:

LAYOUT:
1. Create src/components/layout/AppShell.tsx:
   - Sidebar (collapsible on mobile) with role-appropriate nav links
   - Topbar: page title, user menu (name + avatar), lang toggle, logout button
   - Outlet for nested routes
2. Sidebar nav items for admin: Dashboard, Areas, Departments, Schools, Managers, Teachers, Students, Assignments, Activities, Reports, Settings

SHARED COMPONENTS:
1. DataTable.tsx: TanStack Table + pagination + search bar + column visibility toggle. RTL-aware.
2. UserForm.tsx: create/edit form for any user role. Props: role, initialData, onSubmit.
   - Cascading selects: area → departments (filtered) → schools (filtered)
   - Fields: name, email, password (create only), phone, address (required for teacher/student)
3. FormField.tsx: label + field + error; RTL label alignment.
4. ConfirmDialog.tsx: "هل أنت متأكد؟ / Are you sure?" with confirm/cancel.
5. StatusBadge.tsx: green/red pill.
6. LangToggle.tsx: AR ↔ EN button.

ADMIN PAGES:
1. Dashboard.tsx: stat cards (users by role, areas, schools), recent activity
2. Areas.tsx: DataTable + create/edit modal (AreaForm inline)
3. Departments.tsx: DataTable + form + area filter
4. Schools.tsx: DataTable + form + department/area filters
5. Managers.tsx, Teachers.tsx, Students.tsx: each uses DataTable + UserForm modal
   - Each list: search by name/email, filter by area/department/school/active
   - Actions: edit, activate/deactivate, delete (soft)
6. Assignments.tsx:
   - Left: teacher list with "n/100" badge. Click to select.
   - Right: assigned students for selected teacher + "Add Student" button
   - Add Student: searchable dropdown of unassigned students in same area
   - Remove student: unassign button with ConfirmDialog
7. Activities.tsx: list all 12 activities (station, title AR/EN, type, duration)
   - Expand-row or side panel: edit min_score, max_score, rubric (3 score levels, each with label + description AR/EN)
   - Save button, cancel button
8. Reports.tsx: see Phase 5 for layout (tabbed: Overview / By Teacher / Export)

Wire all pages into React Router under /admin prefix with RoleGuard.

Commit: "feat: admin dashboard and CRUD pages"
```

---

## Prompt 7 — Manager & teacher dashboards

```
Read docs/06_PHASE_4_FRONTEND.md §3.4 and §3.5 before starting.

MANAGER PAGES (reuse components from admin, scope to own area):
1. Dashboard.tsx: stats for their area (departments, schools, teachers, students)
2. Departments.tsx, Schools.tsx, Teachers.tsx, Students.tsx: same DataTable/UserForm components
   - API calls go to /api/manager/* endpoints (auto-scoped to area on backend)
3. Reports.tsx: area-level report (grade distribution by activity, completion by school)

TEACHER PAGES:
1. Dashboard.tsx:
   - Student count (n/100 ring chart)
   - Quick stats: graded this week, ungraded students
   - Student list preview with progress bars
2. Students.tsx:
   - DataTable: name, school, area, progress bar (graded/total), "Grade" action button
   - Click "Grade" → navigate to /teacher/grade/:studentId
3. GradeEntry.tsx (/teacher/grade/:studentId):
   - Student info card (name, school, area)
   - Activities list grouped by station (accordion per station)
   - Each activity row:
     - Title (AR/EN toggle respects locale)
     - Score input (number input, min=activity.min_score, max=activity.max_score)
     - Notes textarea
     - ActivityRubric popover: click "?" to see rubric table for all score levels (AR/EN)
     - "Save" button per row; shows success toast on save
     - If already graded: show existing score + "Update" button
   - "Back to students" breadcrumb
4. Journey.tsx (/teacher/journey):
   - View-only catalogue of 12 activities with rubric expanded per activity

Create src/components/shared/ActivityRubric.tsx:
- Props: activity (with rubric_json, min_score, max_score)
- Renders Radix Popover with a table of score | label_ar | label_en | desc_ar/en
- RTL-aware layout

After building: test grade submission flow with a real API (or mock server).

Commit: "feat: manager and teacher dashboards"
```

---

## Prompt 8 — Student dashboard

```
Read docs/06_PHASE_4_FRONTEND.md §3.6 before starting.

Build student frontend pages:

1. Dashboard.tsx (/student):
   - Welcome card with student name
   - Progress ring: completion % (graded activities passing / total)
   - 3 station summary cards: station name, activities graded / total in station
   - Teacher info mini-card (name, school, phone)
   - "عرض رحلتي / View My Journey" CTA button

2. Journey.tsx (/student/journey):
   - Header: "رحلة المؤثر المهاري" with overall progress bar
   - 3 accordion sections (one per station), each showing:
     - Station icon + title + duration
     - Activity cards in a grid/list:
       - Activity title AR (primary), EN (secondary, smaller)
       - Type + modality badges
       - GradeBadge: show score + label (جيد/جيد جداً/ممتاز) if graded; "لم يُقيَّم بعد" if not
   - Smooth expand/collapse animation per station

3. Grades.tsx (/student/grades):
   - Table: Station | Activity | Score | Label (AR) | Label (EN) | Notes | Graded At
   - Summary row at bottom: total scored / total activities, average score

4. Teacher.tsx (/student/teacher):
   - Teacher profile card: name, email, phone, school, department, area
   - "My Teacher" heading

Create src/components/shared/GradeBadge.tsx:
- Props: score (number | null), min_score, max_score
- 10 = green "ممتاز / Excellent"
- 9  = blue "جيد جداً / Above Average"
- 8  = yellow "جيد / Good"
- < min or null = gray "لم يُقيَّم / Not Graded"

After building: test student journey view with a logged-in student account (use DemoDataSeeder data).

Commit: "feat: student dashboard and journey view"
```

---

## Prompt 9 — Reports, polish & accessibility

```
Read docs/07_PHASE_5_ADMIN_ANALYTICS_DEPLOYMENT.md §2 and §3 before starting.

REPORTS (backend — complete the report endpoints):
1. GET /api/admin/reports/overview → see Phase 5 §2.1 for response shape
2. GET /api/admin/reports/by-teacher → teacher-level grades table
3. GET /api/admin/reports/export → Excel download (RTL sheet, Arabic headers) using PhpSpreadsheet
4. GET /api/manager/reports/overview → area-scoped version
5. GET /api/manager/reports/export
6. GET /api/teacher/reports → teacher-specific grade summary

REPORTS (frontend):
1. Admin Reports.tsx: 3 tabs (Overview / By Teacher / Export)
   - Overview: stat cards + area breakdown table
   - By Teacher: sortable table of teachers with grade stats
   - Export: date range selector + "تنزيل Excel / Download Excel" button
2. Manager Reports.tsx: same structure, area-scoped
3. Teacher Reports.tsx: student-by-activity grade grid

POLISH:
1. Add skip-to-content link at top of AppShell (accessible, visually hidden until focused)
2. Verify all form inputs have associated <label> (use FormField component)
3. Add focus-visible rings on all interactive elements in index.css
4. Add loading skeleton states to all DataTable and stat card components
5. Add empty states (illustration + message in AR/EN) when lists are empty
6. Verify no hardcoded Arabic in JSX — all text via t() calls
7. Run: npx tsc --noEmit and fix any type errors
8. Run: pnpm run lint and fix any ESLint warnings

ACCESSIBILITY AUDIT:
- Install axe-core and run in Vitest tests for: Login, Admin Dashboard, Grade Entry, Student Journey
- Fix any critical/serious axe violations

I18N COMPLETENESS:
- Ensure every t() key in the codebase has a corresponding entry in both ar.json and en.json
- Add a script (scripts/check-i18n.ts) that lints missing keys and reports them

Run full test suite (backend: ./vendor/bin/pest; frontend: pnpm run test). All must pass.

Commit: "feat: reports, accessibility polish, i18n completeness"
```

---

## Prompt 10 — E2E tests & production hardening

```
Read docs/07_PHASE_5_ADMIN_ANALYTICS_DEPLOYMENT.md §3 and §5 before starting.

E2E TESTS (Playwright):
Write Playwright tests covering these 4 critical flows:
1. Admin flow: login as admin → create area → create department → create school → create teacher → create student → assign student to teacher → verify assignment appears
2. Grading flow: login as teacher → navigate to assigned student → submit grade for 3 activities → verify grades saved → login as student → verify grades visible in journey view
3. Manager flow: login as manager → view area stats → create a school → create a teacher
4. Auth flow: forgot password → reset password → login with new password

PRODUCTION HARDENING:
1. Add throttle middleware to auth routes (60 req/min) and API routes (300 req/min)
2. Add Sentry error capturing: install sentry/sentry-laravel (backend) and @sentry/react (frontend)
3. Add response caching for manager/teacher reports (60s Redis cache, key: report:{role}:{user_id}:{type})
4. Add database index review: run EXPLAIN on the top 5 most frequent queries; add any missing indexes
5. Create .github/workflows/ci.yml matching Phase 5 §4:
   - backend job: MySQL 8 + Redis services, run pest --parallel --coverage --min=80
   - frontend job: type-check + lint + vitest
   - e2e job: depends on both, runs Playwright

DEPLOYMENT VALIDATION:
1. Run docker-compose up and verify:
   - Backend: GET http://localhost:8000/api/public/stats returns JSON
   - Frontend: http://localhost:5173 loads landing page with GE SS Two font
   - Login works for all 4 roles
   - Language toggle switches RTL/LTR
2. Verify 13 areas seeded: GET /api/admin/areas (as admin) returns 13 records
3. Verify 12 activities seeded: GET /api/admin/activities (as admin) returns 12 records

FINAL CHECKLIST before tagging v1.0.0-rc1:
- [ ] All backend tests pass (pest --parallel)
- [ ] All frontend tests pass (vitest)
- [ ] All 4 E2E Playwright flows pass
- [ ] CI pipeline green
- [ ] No TypeScript errors (tsc --noEmit)
- [ ] No ESLint warnings
- [ ] Lighthouse score > 85 on landing page (both AR and EN)
- [ ] 13 areas seeded
- [ ] 12 activities seeded
- [ ] All 4 roles can login and reach their dashboard
- [ ] Teacher capacity enforcement verified (reject at 101 students)
- [ ] Grade score range enforcement verified (reject out-of-range score)

Tag: git tag v1.0.0-rc1

Commit: "chore: e2e tests, production hardening, CI pipeline"
```

---

## Per-prompt protocol (follow for every prompt)

### Branch naming convention

Each phase runs on its own branch. Never commit phase work to `main` directly.

| Prompt | Branch name |
| --- | --- |
| 0 — Scaffold | `phase/0-scaffold` |
| 1 — Database | `phase/1-database` |
| 2 — Auth API | `phase/2-auth` |
| 3 — Admin CRUD | `phase/3-admin-crud` |
| 4 — Manager/Teacher/Student APIs | `phase/4-api-roles` |
| 5 — Landing page | `phase/5-landing` |
| 6 — Admin dashboard | `phase/6-admin-ui` |
| 7 — Manager & teacher UI | `phase/7-manager-teacher-ui` |
| 8 — Student dashboard | `phase/8-student-ui` |
| 9 — Reports & polish | `phase/9-reports-polish` |
| 10 — E2E & hardening | `phase/10-hardening` |

### Before starting each prompt

1. Create and check out the phase branch from `main` (or the previous phase branch if it hasn't been merged yet):
   ```bash
   git checkout main && git pull
   git checkout -b phase/N-name
   ```
2. Read the referenced docs sections.
3. List assumptions if anything is ambiguous — ask before proceeding if unclear.
4. Run existing tests — don't start on new code if existing tests are red.

### After completing each prompt

1. Run `./vendor/bin/pest --parallel` (backend) and `pnpm run test` (frontend).
2. Fix any failures before committing.
3. Review the diff — confirm no unintended changes.
4. Commit all changes on the phase branch:
   ```bash
   git add .
   git commit -m "feat: <phase description>"
   ```
5. Push and open a PR into `main`:
   ```bash
   git push -u origin phase/N-name
   gh pr create --title "Phase N: <name>" --base main
   ```
6. After PR is merged to `main`, check out `main` and pull before starting the next phase:
   ```bash
   git checkout main && git pull
   ```
7. Use `/clear` in Claude Code before starting the next prompt.

---

## Appendix — useful commands

```bash
# Backend
cd backend && php artisan migrate:fresh --seed    # reset + reseed
php artisan tinker                                  # interactive REPL
./vendor/bin/pest --parallel --coverage            # test with coverage
php artisan horizon                                  # start queue worker

# Frontend
cd frontend && pnpm run dev                        # dev server (port 5173)
pnpm run build && pnpm run preview                 # production preview
pnpm run type-check                                # tsc --noEmit
pnpm run test                                      # vitest
pnpm run test:e2e                                  # playwright

# Docker
docker-compose up -d                               # start all services
docker-compose exec backend php artisan migrate:fresh --seed
docker-compose logs -f backend                     # backend logs

# DemoDataSeeder (local only)
cd backend && php artisan db:seed --class=DemoDataSeeder
```
