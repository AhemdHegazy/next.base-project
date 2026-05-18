# Phase 1 — Architecture & Tech Stack

> **Purpose:** lock the technical decisions that everything else hangs from. Hand this to the team on day 1.

---

## 1. Stack at a glance

| Layer | Choice | Why |
| --- | --- | --- |
| Backend framework | **Laravel 11** (PHP 8.3) | Mature, batteries-included (auth, queues, scheduler), strong Arabic community, easy KSA hosting. |
| Frontend framework | **React 18** + TypeScript | SPA with Vite; fully separated from backend. |
| API bridge | **REST (JSON)** — no Inertia.js | Frontend and backend are decoupled; React calls Laravel via axios. Clean separation for future mobile app. |
| Auth | **Laravel Sanctum** (API tokens) | SPA token auth; simple, no JWT complexity. |
| Database | **MySQL 8.0** InnoDB, `utf8mb4_unicode_520_ci` | Best Arabic collation for KSA; prevents `?`-replacement on Arabic strings. |
| Cache | **Redis 7** | Session store, API response cache, queue driver. |
| Job queue | **Laravel Horizon** on Redis | Email notifications, report exports. |
| Email | **AWS SES** (SMTP fallback) | KSA-region-friendly. |
| Object storage | **S3-compatible** | For future file uploads (evidence, exports). |
| CI / CD | **GitHub Actions** → **Docker Compose** / **AWS ECS** | Consistent local + cloud environments. |
| Monitoring | **Sentry** (errors) + Laravel **Telescope** (local dev) | Lightweight for v1. |

---

## 2. Repository layout

Single monorepo — backend and frontend ship together but run on separate ports:

```
bis-futureskill/
├── backend/                    ← Laravel 11 REST API (port 8000)
│   ├── app/
│   │   ├── Domain/             ← business logic (not framework code)
│   │   │   ├── Auth/
│   │   │   ├── Geography/      ← areas, departments, schools
│   │   │   ├── Users/          ← admin, manager, teacher, student
│   │   │   ├── Journey/        ← activities, grading
│   │   │   └── Reports/
│   │   ├── Http/
│   │   │   ├── Controllers/
│   │   │   ├── Requests/       ← FormRequests (validation)
│   │   │   ├── Resources/      ← API resources (JSON serializers)
│   │   │   └── Middleware/
│   │   ├── Jobs/               ← email jobs, report export jobs
│   │   ├── Mail/
│   │   ├── Models/
│   │   ├── Policies/
│   │   └── Providers/
│   ├── config/
│   │   └── cors.php            ← allow frontend origin (localhost:5173 + prod URL)
│   ├── database/
│   │   ├── migrations/
│   │   ├── factories/
│   │   └── seeders/
│   ├── lang/
│   │   ├── ar/                 ← Arabic source of truth for validation messages
│   │   └── en/
│   ├── routes/
│   │   └── api.php             ← all routes (no web.php routes for app)
│   └── tests/
│       ├── Feature/
│       └── Unit/
│
├── frontend/                   ← React 18 SPA (port 5173)
│   ├── public/
│   │   ├── branding/           ← copy of root public/branding/
│   │   └── fonts/
│   │       └── gess-two/       ← GE SS Two font files
│   ├── src/
│   │   ├── api/                ← axios client + per-resource API modules
│   │   │   ├── client.ts       ← axios instance with base URL, interceptors, token attach
│   │   │   ├── auth.ts
│   │   │   ├── areas.ts
│   │   │   ├── departments.ts
│   │   │   ├── schools.ts
│   │   │   ├── users.ts
│   │   │   ├── assignments.ts
│   │   │   ├── activities.ts
│   │   │   └── grades.ts
│   │   ├── components/
│   │   │   ├── ui/             ← shadcn/ui primitives (RTL-fixed)
│   │   │   ├── layout/         ← AppShell, Sidebar, Topbar, AuthLayout
│   │   │   └── shared/         ← DataTable, FormField, ConfirmDialog, etc.
│   │   ├── hooks/
│   │   │   ├── useAuth.ts
│   │   │   ├── useDirection.ts ← RTL / LTR toggle
│   │   │   └── useTranslation.ts
│   │   ├── i18n/
│   │   │   ├── ar.json         ← Arabic source of truth
│   │   │   └── en.json
│   │   ├── pages/
│   │   │   ├── public/         ← Landing.tsx
│   │   │   ├── auth/           ← Login.tsx, ForgotPassword.tsx, ResetPassword.tsx
│   │   │   ├── admin/
│   │   │   ├── manager/
│   │   │   ├── teacher/
│   │   │   └── student/
│   │   ├── stores/             ← Zustand stores (auth, locale)
│   │   ├── theme/
│   │   │   └── index.css       ← CSS variables, GE SS Two font-face, Tailwind base
│   │   ├── types/
│   │   └── main.tsx
│   ├── index.html
│   ├── vite.config.ts
│   ├── tailwind.config.ts
│   └── tsconfig.json
│
├── docs/                       ← this documentation
├── public/                     ← branding assets (source)
│   ├── branding/
│   └── fonts/
│       └── gess-two/
├── docker-compose.yml
├── Makefile
└── .env.example
```

---

## 3. Environments

| Environment | Backend URL | Frontend URL | Notes |
| --- | --- | --- | --- |
| Local (Docker) | `http://localhost:8000` | `http://localhost:5173` | `docker-compose up` |
| CI | `http://backend:8000` | — | GitHub Actions services |
| Staging | `https://api.staging.bis-futureskill.sa` | `https://staging.bis-futureskill.sa` | AWS me-south-1 |
| Production | `https://api.bis-futureskill.sa` | `https://bis-futureskill.sa` | AWS me-south-1 |

---

## 4. API communication

- All API calls go through the axios client at `frontend/src/api/client.ts`.
- **Auth:** Sanctum API token in `Authorization: Bearer <token>` header.
- **CORS:** Laravel `config/cors.php` allows the frontend origin. Credentials not used (token auth).
- **Error handling:** axios response interceptor; 401 → redirect to `/login`; 403 → show "unauthorized" toast; 422 → map errors to form fields; 500 → Sentry capture + show generic toast.
- **Language header:** every request sends `Accept-Language: ar` or `en`, so the backend returns validation messages in the correct language.

---

## 5. Domain-oriented code conventions (backend)

- **Actions over services:** business operations live in `app/Domain/<Area>/Actions/<Verb><Noun>.php` (e.g., `AssignStudentToTeacher.php`, `SubmitGrade.php`). Controllers instantiate and call Actions.
- **Thin controllers:** controllers validate (via FormRequest), call an Action, return an API Resource. No business logic in controllers.
- **Policies for auth:** gate checks via Policies (`TeacherPolicy`, `UserPolicy`, etc.). Controllers call `$this->authorize(...)` before every write.
- **Global Eloquent scopes:** `Manager`, `Teacher`, `Student` models use a `BelongsToArea` scope that filters by the authenticated user's `area_id`. This prevents cross-area data leaks.
- **FormRequests:** all write endpoints have a FormRequest with `rules()` and `messages()` in both AR and EN (via `app()->getLocale()`).

---

## 6. Frontend conventions

- **TypeScript strict:** all source files use TypeScript with strict mode. No `any`.
- **Tailwind logical properties:** use `ps-` / `pe-` / `ms-` / `me-` instead of `pl-` / `pr-` / `ml-` / `mr-` so RTL flip is automatic.
- **No hardcoded Arabic:** all user-facing strings go through `i18next` (`t('key')`). The `ar.json` file is the source of truth.
- **RTL/LTR by default:** `<html dir="rtl" lang="ar">` is the default. Language toggle updates `dir` and `lang` on the root element and persists to localStorage.
- **shadcn/ui:** copy components into `src/components/ui/` and apply RTL fixes (icon direction, padding) once rather than per-use.
- **React Query:** for server state (user lists, grades, activities). No manual loading/error state management.
- **Zustand:** for auth state (user object, token) and locale preference.

---

## 7. Typography & design system

**Font:** GE SS Two (Arabic + Latin) — the *only* font in the project.

```css
/* theme/index.css */
@font-face {
  font-family: 'GE SS Two';
  src: url('/fonts/gess-two/GE-SS-Two.otf') format('opentype');
  font-weight: 400;
  font-display: swap;
}
@font-face {
  font-family: 'GE SS Two';
  src: url('/fonts/gess-two/GE-SS-Two-Light.otf') format('opentype');
  font-weight: 300;
  font-display: swap;
}

:root {
  font-family: 'GE SS Two', sans-serif;
}
```

**Color tokens (CSS variables from branding):**

```css
:root {
  --color-primary:    /* extract from logo/branding during Phase 4 */;
  --color-secondary:  /* accent color from banners */;
  --color-surface:    #ffffff;
  --color-on-surface: #1a1a2e;
  --color-muted:      #6b7280;
  --color-danger:     #ef4444;
  --color-success:    #22c55e;
  --color-warning:    #f59e0b;
  --radius:           0.5rem;
}
```

> Extract exact hex values from `public/branding/logo.png` and `public/branding/banner.png` during Phase 4 implementation.

**Tailwind config:** map CSS variables to Tailwind color names (`primary`, `secondary`, `surface`, `muted`, etc.) so classes like `bg-primary`, `text-muted` work.

---

## 8. Security baseline

- **Rate limiting:** `throttle:60,1` on auth routes; `throttle:300,1` on authenticated routes.
- **Password policy:** min 8 characters. Bcrypt hashing via Laravel default.
- **Input validation:** all write endpoints have FormRequest. No raw `$request->all()` in actions.
- **SQL injection:** Eloquent ORM only — no raw query strings with user input.
- **XSS:** React escapes by default. Avoid rendering raw HTML from user data.
- **CORS:** allow only the configured frontend origin.

---

## 9. Performance targets

| Metric | Target |
| --- | --- |
| LCP P95 (KSA 4G, landing page) | < 3 s |
| API list endpoints P95 | < 400 ms |
| API write endpoints P95 | < 1 s |
| Bundle size (initial JS) | < 200 KB gzipped |

---

## 10. i18n & RTL

- **Default locale:** Arabic (`ar`), RTL direction.
- **Toggle:** user can switch to English (`en`), LTR.
- **Persistence:** localStorage key `locale` (`ar` | `en`).
- **Backend locale:** set per-request via `Accept-Language` header. Validation messages use `lang/ar/*.php` or `lang/en/*.php`.
- **Date formatting:** `dayjs` with Arabic locale and Riyadh timezone (`Asia/Riyadh`).
