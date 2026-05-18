# Phase 4 — Frontend (React SPA, RTL-first)

> **Purpose:** define every screen, every shared component, the state model, the i18n model, and the styling baseline.

---

## 1. Tooling baseline

- **React 18** + TypeScript (strict).
- **Vite 5** with `@vitejs/plugin-react`.
- **React Router v6** for client-side routing (no Inertia).
- **Tailwind CSS 3** with RTL logical-properties plugin and custom `tailwind.config.ts`.
- **shadcn/ui** (Radix-based) copied into `src/components/ui/`. All wrapped with RTL-safe logical utilities.
- **react-hook-form + Zod** for forms.
- **i18next** with `react-i18next`; two locale bundles: `ar` (default), `en`.
- **Zustand** for auth state and locale preference.
- **TanStack Query (React Query v5)** for server state (lists, grades, activities).
- **TanStack Table** headless for data grids.
- **axios** for all API calls; client configured in `src/api/client.ts`.
- **dayjs** with Arabic locale and Riyadh timezone preset.
- **Lucide-react** icons.
- **Sonner** for toasts.

---

## 2. Directory layout

```
frontend/
├── public/
│   ├── branding/          ← logo.png, logo-w.png, bg*.jpg, banners, icons/, shapes/
│   └── fonts/
│       └── gess-two/      ← GE-SS-Two.otf, GE-SS-Two-Light.otf
├── src/
│   ├── api/
│   │   ├── client.ts      ← axios instance, interceptors, token from Zustand
│   │   ├── auth.ts        ← login, logout, me, forgotPassword, resetPassword
│   │   ├── areas.ts
│   │   ├── departments.ts
│   │   ├── schools.ts
│   │   ├── users.ts
│   │   ├── assignments.ts
│   │   ├── activities.ts
│   │   ├── grades.ts
│   │   └── reports.ts
│   ├── components/
│   │   ├── ui/            ← shadcn primitives (Button, Input, Select, Table, Dialog…)
│   │   ├── layout/
│   │   │   ├── AppShell.tsx       ← sidebar + topbar (authenticated)
│   │   │   ├── AuthLayout.tsx     ← centered card (login/reset)
│   │   │   └── PublicLayout.tsx   ← landing page wrapper
│   │   └── shared/
│   │       ├── DataTable.tsx      ← TanStack Table + pagination + search
│   │       ├── FormField.tsx      ← label + input + error wrapper
│   │       ├── ConfirmDialog.tsx
│   │       ├── StatusBadge.tsx    ← active/inactive
│   │       ├── RoleGuard.tsx      ← redirect if wrong role
│   │       ├── LangToggle.tsx     ← AR ↔ EN toggle button
│   │       └── LoadingSpinner.tsx
│   ├── hooks/
│   │   ├── useAuth.ts        ← Zustand auth store accessor
│   │   ├── useDirection.ts   ← returns 'rtl' | 'ltr', sets html dir+lang
│   │   └── useToast.ts       ← Sonner wrapper
│   ├── i18n/
│   │   ├── index.ts          ← i18next setup
│   │   ├── ar.json           ← Arabic (source of truth)
│   │   └── en.json           ← English fallback
│   ├── pages/
│   │   ├── public/
│   │   │   └── Landing.tsx
│   │   ├── auth/
│   │   │   ├── Login.tsx
│   │   │   ├── ForgotPassword.tsx
│   │   │   └── ResetPassword.tsx
│   │   ├── admin/
│   │   │   ├── Dashboard.tsx
│   │   │   ├── Areas.tsx
│   │   │   ├── AreaForm.tsx
│   │   │   ├── Departments.tsx
│   │   │   ├── DepartmentForm.tsx
│   │   │   ├── Schools.tsx
│   │   │   ├── SchoolForm.tsx
│   │   │   ├── Managers.tsx
│   │   │   ├── Teachers.tsx
│   │   │   ├── Students.tsx
│   │   │   ├── UserForm.tsx      ← shared create/edit form (role passed as prop)
│   │   │   ├── Assignments.tsx
│   │   │   ├── Activities.tsx    ← grading config
│   │   │   ├── ActivityForm.tsx
│   │   │   └── Reports.tsx
│   │   ├── manager/
│   │   │   ├── Dashboard.tsx
│   │   │   ├── Departments.tsx
│   │   │   ├── Schools.tsx
│   │   │   ├── Teachers.tsx
│   │   │   ├── Students.tsx
│   │   │   └── Reports.tsx
│   │   ├── teacher/
│   │   │   ├── Dashboard.tsx
│   │   │   ├── Students.tsx      ← list with journey progress bars
│   │   │   ├── GradeEntry.tsx    ← grade form per student × activity
│   │   │   └── Journey.tsx       ← activity catalogue with rubric view
│   │   └── student/
│   │       ├── Dashboard.tsx
│   │       ├── Journey.tsx       ← 3 stations, activity cards, own grades
│   │       ├── Grades.tsx
│   │       └── Teacher.tsx       ← view assigned teacher info
│   ├── stores/
│   │   ├── auth.ts       ← { user, token, setAuth, clearAuth }
│   │   └── locale.ts     ← { locale, setLocale }
│   ├── theme/
│   │   └── index.css     ← @font-face GE SS Two, CSS vars, Tailwind directives
│   ├── types/
│   │   ├── api.ts        ← API response types (User, Area, Activity, Grade…)
│   │   └── router.ts
│   ├── router.tsx        ← React Router routes tree
│   └── main.tsx          ← ReactDOM.createRoot, i18n init, QueryClient
├── index.html
├── vite.config.ts
├── tailwind.config.ts
└── tsconfig.json
```

---

## 3. Pages specification

### 3.1 Landing page (`/`)

**Purpose:** public marketing page, no auth required.

**Sections (RTL Arabic default):**

| # | Section | Content |
| --- | --- | --- |
| 1 | **Navbar** | Logo (`public/branding/logo.png`), language toggle, "تسجيل الدخول" CTA button |
| 2 | **Hero** | Full-width banner (`public/branding/banner.png`), large Arabic headline, sub-headline, CTA button → `/login` |
| 3 | **About the Program** | Two-column: text description + `docs/images/journy image.png` |
| 4 | **The Journey** | 3 station cards (icons from `public/branding/icons/`, title, duration, short description). Station colors: primary / secondary / accent |
| 5 | **Program Stats** | 4 stat cards (Students / Schools / Areas / Activities). Data from `/api/public/stats` |
| 6 | **How It Works** | 4-step numbered steps with icons |
| 7 | **FAQ** | Accordion, 5 questions (AR/EN) |
| 8 | **Footer** | Logo, quick links, social icons, copyright, language toggle |

**Assets:**
- Background: `public/branding/bg3.jpg` (hero), `public/branding/bg4.jpg` (stats section)
- Logo light: `public/branding/logo.png` | Logo white: `public/branding/logo-w.png`
- Station icons: `public/branding/icons/mental-skills.png`, `digital-skills.png`, `personal-skills.png`
- Journey image: must be copied to `frontend/public/images/journy-image.png`

**i18n keys** (examples):
```json
{
  "landing.hero.title": "رحلة المؤثر المهاري",
  "landing.hero.subtitle": "برنامج 35 ساعة للطلاب الموهوبين في المملكة العربية السعودية",
  "landing.hero.cta": "ابدأ الآن",
  "landing.station1.title": "الاكتشاف والحافزية",
  "landing.station1.desc": "اكتشف إمكانياتك وطور دافعيتك للتعلم",
  ...
}
```

---

### 3.2 Auth pages

**Login (`/login`):**
- Email + password fields
- Submit → `POST /api/auth/login`
- On success: store token + user in Zustand, redirect to role dashboard
- "نسيت كلمة المرور؟" link → `/forgot-password`
- Arabic RTL layout with logo above form card
- Branding: `public/branding/bg-assessment.png` as background

**Forgot Password (`/forgot-password`):**
- Email field
- Submit → `POST /api/auth/forgot-password`
- Success: show confirmation message (check email)

**Reset Password (`/reset-password?token=...&email=...`):**
- New password + confirm fields
- Submit → `POST /api/auth/reset-password`
- Success: redirect to `/login` with toast

---

### 3.3 Admin pages

All inside `AppShell` with admin sidebar navigation.

**Dashboard (`/admin`):**
- Stats: total users by role, areas, departments, schools
- Recent assignments, ungraded students count
- Quick-action cards

**Areas (`/admin/areas`):**
- `DataTable` with: name_ar, name_en, departments count, active badge, actions
- Create/Edit modal with `AreaForm` (name_ar, name_en, is_active)
- Soft delete with confirmation

**Departments (`/admin/departments`):**
- `DataTable` with: name_ar, area name, schools count, active, actions
- Create/Edit form: name_ar, name_en, area_id (select), is_active

**Schools (`/admin/schools`):**
- `DataTable` with: name_ar, department, area, address, teacher count, student count, active, actions
- Form: name_ar, name_en, department_id (select with area filter), address, is_active

**Managers / Teachers / Students (separate pages, same `DataTable` + `UserForm` pattern):**
- Columns: name, email, area, department/school, phone, active, actions
- `UserForm` props: `role`, pre-fills geo selects (area → department → school cascade)
- Activate/Deactivate toggle in actions column
- Search by name/email, filter by area/department/school/active

**Assignments (`/admin/assignments`):**
- Left panel: teacher list with student count (`n / 100`)
- Right panel: click a teacher → shows assigned students, ability to add/remove students
- Unassigned students filter (area-scoped)
- Drag-to-assign or select-and-assign button

**Activities (`/admin/activities`):**
- List all 12 activities (read-only station/type/modality/duration)
- Editable: `min_score`, `max_score`, rubric JSON (each score level AR/EN label + description)
- Inline edit with save button per row, or expand-row form

**Reports (`/admin/reports`):** — covered in Phase 5 doc.

---

### 3.4 Manager pages

Same layout as admin but scoped to the manager's area. No access to areas CRUD. Sidebar shows only: Dashboard, Departments, Schools, Teachers, Students, Reports.

---

### 3.5 Teacher pages

**Dashboard (`/teacher`):**
- Student count (n/100), graded this week, pending grades count
- Journey completion overview chart (activity rows + completion %)

**Students (`/teacher/students`):**
- List of assigned students with: name, school, area, progress bar (graded activities / total)
- Click student → show grade entry for that student's activities

**Grade Entry (`/teacher/grade/:studentId`):**
- Student info card (name, school)
- Activity list (grouped by station), each row shows:
  - Activity title (AR default, EN toggle)
  - Score input (min–max range from activity config)
  - Rubric tooltip (shows descriptions for each score level)
  - Notes textarea
  - Save button per row
- Grade history link (show old scores)

**Journey (`/teacher/journey`):**
- View-only catalogue of all activities with rubric details

---

### 3.6 Student pages

**Dashboard (`/student`):**
- Progress ring: journey completion % 
- Teacher info card
- Station completion summary (3 station cards)

**Journey (`/student/journey`):**
- 3 station sections, each with activity cards
- Activity card: title (AR), type badge, duration, grade badge (جيد/جيد جداً/ممتاز or "لم يُقيَّم بعد")
- Overall progress bar at top

**Grades (`/student/grades`):**
- Table: activity, station, score, grade label, notes, graded by, graded at

**Teacher (`/student/teacher`):**
- Assigned teacher card: name, school, department, phone

---

## 4. Shared components

| Component | Description |
| --- | --- |
| `AppShell` | Sidebar (role-specific nav links), topbar (user menu, lang toggle, logout) |
| `DataTable` | TanStack Table + pagination (5/10/25/50 per page) + search input + column filters |
| `UserForm` | Create/Edit form for any user role; cascading area → department → school selects |
| `FormField` | `<label>` + input/select/textarea + error message; RTL-safe |
| `ConfirmDialog` | Modal with confirm/cancel; used for deletes and deactivation |
| `StatusBadge` | Green "نشط / Active" or red "غير نشط / Inactive" pill |
| `LangToggle` | Switch between `ar` (RTL) and `en` (LTR); updates html dir+lang, persists to localStorage |
| `RoleGuard` | Wraps protected routes; redirects to `/login` if not authenticated or to correct dashboard if wrong role |
| `GradeBadge` | Color-coded: 10=green, 9=blue, 8=yellow, ungraded=gray; shows AR/EN label |
| `ActivityRubric` | Tooltip/popover showing all score levels with their AR/EN descriptions |
| `StationCard` | Landing page: station icon, number, title, duration, short description |
| `ProgressBar` | Thin bar with percentage; used in teacher student list and student dashboard |

---

## 5. State model

| State | Store | Notes |
| --- | --- | --- |
| Authenticated user + token | Zustand `auth` store | Persisted to localStorage |
| Locale preference (ar/en) | Zustand `locale` store | Persisted to localStorage |
| Server data (lists, grades) | TanStack Query | Cache invalidated on mutations |
| Form state | react-hook-form | Local to each form component |

**Axios interceptor (token injection):**
```typescript
// src/api/client.ts
import axios from 'axios';
import { useAuthStore } from '../stores/auth';

const client = axios.create({ baseURL: import.meta.env.VITE_API_URL });

client.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  const locale = localStorage.getItem('locale') ?? 'ar';
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.headers['Accept-Language'] = locale;
  return config;
});

client.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      useAuthStore.getState().clearAuth();
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);
```

---

## 6. RTL & i18n rules

- **Default:** `<html dir="rtl" lang="ar">` — set in `index.html` and updated dynamically on toggle.
- **Tailwind:** use only logical properties (`ps-`, `pe-`, `ms-`, `me-`, `text-start`, `text-end`). Never `pl-`, `pr-`, `ml-`, `mr-`, `text-left`, `text-right`.
- **Icons:** use `scale-x-[-1]` on directional icons (arrows, chevrons) when `dir=ltr`.
- **Strings:** all user-facing text via `t('key')`. No hardcoded Arabic or English strings in JSX.
- **Numbers:** standard Western Arabic (0-9) in both locales.
- **Dates:** formatted with `dayjs` using locale from Zustand (`ar` → Arabic month names).

---

## 7. Routing

```typescript
// src/router.tsx
<Routes>
  <Route path="/" element={<Landing />} />
  <Route path="/login" element={<Login />} />
  <Route path="/forgot-password" element={<ForgotPassword />} />
  <Route path="/reset-password" element={<ResetPassword />} />

  <Route element={<RoleGuard role="admin" />}>
    <Route path="/admin" element={<AppShell />}>
      <Route index element={<AdminDashboard />} />
      <Route path="areas" element={<Areas />} />
      <Route path="departments" element={<Departments />} />
      <Route path="schools" element={<Schools />} />
      <Route path="managers" element={<Managers />} />
      <Route path="teachers" element={<Teachers />} />
      <Route path="students" element={<Students />} />
      <Route path="assignments" element={<Assignments />} />
      <Route path="activities" element={<Activities />} />
      <Route path="reports" element={<AdminReports />} />
    </Route>
  </Route>

  <Route element={<RoleGuard role="manager" />}>
    <Route path="/manager" element={<AppShell />}>
      <Route index element={<ManagerDashboard />} />
      <Route path="departments" element={<Departments />} />
      <Route path="schools" element={<Schools />} />
      <Route path="teachers" element={<Teachers />} />
      <Route path="students" element={<Students />} />
      <Route path="reports" element={<ManagerReports />} />
    </Route>
  </Route>

  <Route element={<RoleGuard role="teacher" />}>
    <Route path="/teacher" element={<AppShell />}>
      <Route index element={<TeacherDashboard />} />
      <Route path="students" element={<TeacherStudents />} />
      <Route path="grade/:studentId" element={<GradeEntry />} />
      <Route path="journey" element={<TeacherJourney />} />
    </Route>
  </Route>

  <Route element={<RoleGuard role="student" />}>
    <Route path="/student" element={<AppShell />}>
      <Route index element={<StudentDashboard />} />
      <Route path="journey" element={<StudentJourney />} />
      <Route path="grades" element={<StudentGrades />} />
      <Route path="teacher" element={<StudentTeacher />} />
    </Route>
  </Route>
</Routes>
```

---

## 8. Accessibility

- All form inputs have associated `<label>`.
- Focus-visible rings on all interactive elements.
- Color contrast ≥ 4.5:1 (WCAG 2.1 AA).
- ARIA live regions for toast notifications.
- Modal (Dialog) focus trap via Radix primitives.
- Skip-to-content link at top of authenticated shell.

---

## 9. Testing strategy

- **Vitest + React Testing Library:** component tests for `DataTable`, `UserForm`, `GradeEntry`, `LangToggle`.
- **Playwright E2E:** smoke flows — login as each role, CRUD one entity, submit a grade.
- **i18n lint:** verify every `t()` key exists in both `ar.json` and `en.json`.
- **Accessibility:** axe-core integrated in Vitest component tests.

---

## 10. Acceptance criteria (Phase 4 complete)

- [ ] Landing page renders correctly in Arabic (RTL) and English (LTR)
- [ ] Language toggle persists across page refresh
- [ ] Login works for all 4 roles; redirects to correct dashboard
- [ ] Admin can create an area, department, school, teacher, student in one session
- [ ] Admin can assign a student to a teacher; capacity error shown at 100
- [ ] Teacher can submit and update a grade; rubric tooltip visible
- [ ] Student can view their journey with grades grouped by station
- [ ] All strings load from i18n bundles (no hardcoded AR/EN text in components)
- [ ] Lighthouse RTL audit passes (no overflow, no cut-off text)
- [ ] Tailwind uses only logical properties — no `pl-`, `pr-`, `ml-`, `mr-` in source
