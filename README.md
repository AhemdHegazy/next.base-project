# Rigid ERP

The in-house ERP system for **RIGID Engineering Consultants** (Prof. Ahmed Ragab & Co.) — a structural and steel design consultancy. Replaces the company's existing Excel-based workflows for timesheets, payroll, project tracking, attendance, and leave management with a single web application.

> **New here?** Read [CLAUDE.md](CLAUDE.md) before writing any code — it's the project guide. Then open [specs/README.md](specs/README.md) for the phase + task breakdown.

---

## What it does

| Module | Replaces | Status |
| ------ | -------- | :----: |
| Employee Management | HR spreadsheets — profiles, departments, reporting lines | 🚧 Phase 1 |
| Time Tracking       | The weekly per-engineer timesheet Excel files | 🟡 Phase 2 |
| Attendance          | Manual sign-in book, with WFO / WFH / flexible-hours support | 🟡 Phase 3 |
| Leave Management    | Email-based leave requests | 🟡 Phase 4 |
| Payroll             | Monthly salary calculation Excel files (basic + overtime) | 🟡 Phase 5 |
| Project Management  | Wrike / scattered project tracking docs | 🟡 Phase 6 |
| Reports & Dashboard | Hand-built monthly summary spreadsheets | 🟡 Phase 7 |

Legend: 🟢 done · 🚧 in progress · 🟡 planned

---

## Tech stack

| Layer        | Choice |
| ------------ | ------ |
| Backend API  | Laravel 12 · PHP 8.2+ |
| Auth         | JWT (`tymon/jwt-auth`) |
| Database     | MySQL 8.0+ |
| Frontend     | React 18 · TypeScript · Vite |
| UI           | Tailwind CSS · shadcn/ui · Radix |
| Data fetch   | TanStack Query |
| Forms        | react-hook-form + zod |
| Tables       | TanStack Table |
| Charts       | Recharts |
| i18n         | react-i18next (Arabic + English, RTL aware) |
| Excel export | maatwebsite/laravel-excel |
| PDF export   | barryvdh/laravel-dompdf |

The repo is a monorepo: backend lives in [`backend/`](backend/), frontend in [`src/`](src/). They are independent deployables but share the JSON API contract.

---

## Roles

The ERP has **exactly three** roles:

| Role      | Who          | Sees |
| --------- | ------------ | ---- |
| `admin`   | Owner / HR   | Everything in every module |
| `manager` | Project lead | Own data + direct reports + projects they manage; approves timesheets and leave |
| `user`    | Engineer     | Own data only — own timesheets, leave, attendance, profile, assigned projects |

The full role-vs-module matrix is in [specs/README.md](specs/README.md).

---

## Quick start

### Prerequisites
- **Node 18+** or **Bun** (the lockfile is `bun.lockb` — Bun is the day-to-day driver)
- **PHP 8.2+** with `php-mysql`, `php-mbstring`, `php-bcmath`, `php-xml`
- **Composer 2+**
- **MySQL 8.0+**

### 1. Frontend

```bash
bun install                  # or: npm install
cp .env.example .env         # set VITE_LARAVEL_API_BASE_URL=http://localhost:8000/api/v1
bun run dev                  # http://localhost:5173
```

### 2. Backend

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan jwt:secret

# Edit backend/.env — set DB_DATABASE / DB_USERNAME / DB_PASSWORD
php artisan migrate:fresh --seed
php artisan serve            # http://localhost:8000
```

After `migrate:fresh --seed` you have three local accounts (password is `password` for all three):

| Email                 | Role     |
| --------------------- | -------- |
| `admin@regd.local`    | admin    |
| `manager@regd.local`  | manager  |
| `engineer@regd.local` | user     |

### 3. Combined dev (one terminal)

From `backend/`:
```bash
composer dev
```
Runs `php artisan serve`, the queue worker, `pail` for live logs, and `vite` concurrently.

---

## Repository layout

```
bis.rigderp/
├── CLAUDE.md                  # ← project guide (read first)
├── BRAND_IDENTITY.md          # RIGID brand colours, fonts, voice
├── README.md                  # ← you are here
│
├── specs/                     # Engineering plan (phases + tasks)
│   ├── README.md
│   └── phases/
│       ├── 00-foundation.md
│       ├── 01-employee-management.md
│       ├── 02-time-tracking.md
│       ├── 03-attendance.md
│       ├── 04-leave-management.md
│       ├── 05-payroll.md
│       ├── 06-project-management.md
│       └── 07-reports-dashboard.md
│
├── project-specs/             # Background research, customer Excel samples,
│                              # original Arabic SRS, proposal docs
│
├── backend/                   # Laravel 12 API
│   ├── app/
│   │   ├── Enums/             # Typed PHP enums (EmployeeStatus, ...)
│   │   ├── Http/Controllers/Api/V1/
│   │   ├── Http/Requests/<Module>/   # FormRequests grouped by module
│   │   ├── Http/Resources/    # API resources
│   │   ├── Http/Traits/ApiResponse.php
│   │   ├── Models/            # Eloquent models
│   │   ├── Policies/          # Authorization
│   │   └── Services/          # Business logic
│   ├── database/migrations/
│   ├── database/seeders/
│   ├── routes/api.php
│   └── tests/Feature/
│
└── src/                       # React frontend
    ├── pages/
    ├── components/
    │   ├── ui/                # shadcn primitives — do not edit
    │   ├── layout/
    │   └── <module>/
    ├── services/              # API gateways
    ├── hooks/                 # TanStack Query hooks
    ├── contexts/              # AuthContext
    ├── integrations/laravel/  # JWT-aware API client
    ├── store/
    ├── types/
    ├── i18n/
    └── utils/
```

---

## API contract

Every endpoint lives under `/api/v1/`. Every JSON response uses the same envelope:

**Success**
```json
{ "success": true, "data": { ... }, "error": null, "meta": { "page": 1, "per_page": 25, "total": 100 } }
```

**Error**
```json
{
  "success": false,
  "data": null,
  "error": { "code": "VALIDATION_FAILED", "message": "...", "details": { "field": ["..."] } }
}
```

The base controller pulls in `App\Http\Traits\ApiResponse` which provides `success()`, `created()`, `noContent()`, `error()`, and `paginated()`. New controllers should never `return response()->json(...)` directly.

Money is **always** stored and exchanged as integer **piasters** (1 EGP = 100 piasters). The frontend formats EGP for display.

---

## Module checklist

When shipping a new module:

### Backend
- [ ] Migration runs forward and backward (`migrate:fresh`)
- [ ] FormRequest covers every input
- [ ] Policy enforces the role matrix
- [ ] API Resource shapes the response
- [ ] Service owns the business logic; controller stays under ~50 lines
- [ ] Feature tests for happy path + role denial + validation failure

### Frontend
- [ ] No `any`; types live in `src/types/<module>.ts`
- [ ] Gateway in `src/services/<module>Gateway.ts`
- [ ] TanStack Query hooks in `src/hooks/use<Module>.ts`
- [ ] Loading + empty + error states are designed, not afterthoughts
- [ ] Mobile breakpoint works at 375 px
- [ ] AR + EN labels via i18n keys, RTL flips correctly
- [ ] Toast feedback on every mutation

Full standards are in [CLAUDE.md](CLAUDE.md).

---

## Useful commands

### Backend
```bash
cd backend
composer install
php artisan migrate:fresh --seed
php artisan serve
composer test            # phpunit
composer lint:fix        # pint
composer analyze         # phpstan
```

### Frontend
```bash
bun install
bun run dev
bun run build
bun run lint
```

---

## Where things live

| If you're looking for…                          | Open                                  |
| ----------------------------------------------- | ------------------------------------- |
| The plan                                        | [specs/README.md](specs/README.md)    |
| Coding standards                                | [CLAUDE.md](CLAUDE.md)                |
| Brand colours / typography                      | [BRAND_IDENTITY.md](BRAND_IDENTITY.md) |
| The customer's existing Excel files             | [project-specs/](project-specs/)      |
| The original Arabic SRS                         | [project-specs/SRS.md](project-specs/SRS.md) |
| Time-tracking grid spec (the flagship screen)   | [specs/phases/02-time-tracking.md](specs/phases/02-time-tracking.md) |
| Backend response envelope trait                 | [backend/app/Http/Traits/ApiResponse.php](backend/app/Http/Traits/ApiResponse.php) |
| Frontend API client                             | [src/integrations/laravel/client.ts](src/integrations/laravel/client.ts) |
