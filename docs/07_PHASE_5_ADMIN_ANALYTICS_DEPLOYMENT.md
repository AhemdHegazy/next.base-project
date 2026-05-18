# Phase 5 — Admin, Reporting, Testing & Deployment

> **Purpose:** admin panel surface, reporting model, test coverage, CI/CD, and production deployment runbook.

---

## 1. Admin panel modules

All modules are in the `/admin/*` React pages, backed by `/api/admin/*` endpoints.

| Module | Description |
| --- | --- |
| **Areas** | CRUD the 13 KSA regions (and any extras). Soft delete blocked if departments exist. |
| **Departments** | CRUD education departments within areas. Cascading select: area → departments. |
| **Schools** | CRUD schools within departments. Shows teacher + student counts. |
| **Users — Managers** | CRUD managers; each scoped to one area. |
| **Users — Teachers** | CRUD teachers; each has area + department + school + address. |
| **Users — Students** | CRUD students; same geo fields as teachers. |
| **Assignments** | Assign/unassign students to teachers. Shows capacity (n/100). Area-scoped filter. |
| **Activities** | View journey catalogue; edit min_score, max_score, and rubric per activity. |
| **Reports** | See §2. |
| **System Settings** | App name (AR/EN), default password policy, NOTIFICATIONS_ENABLED toggle, SMTP config. |

---

## 2. Reports

### 2.1 Admin reports

**Overview report (`/api/admin/reports/overview`):**
```json
{
  "totals": { "students": 1200, "teachers": 60, "managers": 13, "schools": 80, "areas": 13 },
  "journey": { "total_grades_submitted": 8400, "students_completed": 320, "completion_rate": 26.7 },
  "by_area": [
    { "area": "Riyadh Region", "students": 400, "completed": 120, "rate": 30.0 },
    ...
  ]
}
```

**By-teacher report (`/api/admin/reports/by-teacher`):**
```
Teacher | Area | Students | Graded Activities | Avg Score | Completion %
```

**Export:** Excel download via PhpSpreadsheet. RTL sheet for Arabic. Columns auto-sized.

---

### 2.2 Manager report

Scoped to `manager.area_id`:
- Students per school, per department
- Grade distribution per activity in their area
- Teachers with low grading rate (< 50% activities submitted)

---

### 2.3 Teacher report

- Own student list with activity-by-activity grade status
- Color-coded cells: green (graded ≥ min), yellow (graded < min), gray (not graded)
- Summary row: average score per activity across all students

---

### 2.4 Student report

- Own grades per activity, score, rubric label, teacher notes
- Overall completion percentage
- Journey progress timeline

---

### 2.5 Report caching

- Reports cached for 60 seconds in Redis for non-admin roles (manager, teacher).
- Admin reports are not cached (real-time accuracy needed).
- Cache key: `report:{role}:{user_id}:{report_type}`.

---

## 3. Testing strategy

### 3.1 Backend (Laravel Pest)

| Test type | What is tested | Gate |
| --- | --- | --- |
| Feature (HTTP) | Each controller endpoint: auth, CRUD, scoping, errors | Required |
| Unit | `AssignStudentToTeacher` capacity, `SubmitGrade` score validation, `DeleteArea` blocking | Required |
| Policy | `UserPolicy`, `GradePolicy` for all role combinations | Required |
| Seeder | `AreasSeeder` produces 13 rows; `ActivitiesSeeder` produces 12 rows | Required |

**Coverage gate:** ≥ 80% on `app/Domain/**`.

**Example feature test:**
```php
it('prevents assigning a student to a teacher at capacity', function () {
    $teacher = User::factory()->teacher()->create();
    $students = User::factory()->student()->count(100)->create(['area_id' => $teacher->area_id]);
    foreach ($students as $student) {
        DB::table('teacher_student')->insert(['teacher_id' => $teacher->id, 'student_id' => $student->id, 'assigned_by' => $this->admin->id, 'assigned_at' => now()]);
    }
    $extraStudent = User::factory()->student()->create(['area_id' => $teacher->area_id]);

    $this->actingAs($this->admin)->postJson('/api/admin/assignments', [
        'teacher_id' => $teacher->id,
        'student_id' => $extraStudent->id,
    ])->assertStatus(422)->assertJsonFragment(['Teacher has reached the 100-student limit.']);
});
```

### 3.2 Frontend (Vitest + Playwright)

| Test type | Coverage |
| --- | --- |
| Component (Vitest + RTL) | `DataTable`, `UserForm`, `GradeEntry`, `LangToggle`, `ActivityRubric` |
| E2E smoke (Playwright) | Login (all 4 roles), create user, assign student, submit grade, view journey |
| i18n lint | Verify all `t('key')` calls have matching keys in `ar.json` and `en.json` |
| Axe a11y | Run on Landing, Login, Admin Dashboard, Teacher Grade Entry |

---

## 4. CI/CD pipeline (GitHub Actions)

```yaml
# .github/workflows/ci.yml

jobs:
  backend:
    runs-on: ubuntu-latest
    services:
      mysql:
        image: mysql:8.0
        env: { MYSQL_DATABASE: testing, MYSQL_ROOT_PASSWORD: secret }
        options: --health-cmd="mysqladmin ping" --health-interval=5s
      redis:
        image: redis:7
    steps:
      - checkout
      - setup PHP 8.3 + composer
      - cd backend && composer install
      - cp .env.ci .env && php artisan key:generate
      - php artisan migrate --seed
      - ./vendor/bin/pest --parallel --coverage --min=80

  frontend:
    runs-on: ubuntu-latest
    steps:
      - checkout
      - setup Node 20 + pnpm
      - cd frontend && pnpm install
      - pnpm run type-check
      - pnpm run lint
      - pnpm run test       ← Vitest
      - pnpm run build

  e2e:
    needs: [backend, frontend]
    runs-on: ubuntu-latest
    steps:
      - start backend + frontend Docker services
      - pnpm run test:e2e   ← Playwright
```

**Branch strategy:**
- `main` → staging auto-deploy on merge
- `release/v*` → production deploy (manual dispatch)
- Feature branches: short-lived, squash merge

---

## 5. Production deployment

### 5.1 Infrastructure (Docker Compose / AWS ECS)

**`docker-compose.yml` services:**
```yaml
services:
  backend:
    build: ./backend
    environment: [DB_HOST=db, REDIS_HOST=redis, ...]
    depends_on: [db, redis]

  frontend:
    build: ./frontend
    environment: [VITE_API_URL=https://api.bis-futureskill.sa]

  db:
    image: mysql:8.0
    volumes: [mysql_data:/var/lib/mysql]

  redis:
    image: redis:7

  horizon:
    command: php artisan horizon
    depends_on: [backend, redis]
```

**AWS ECS Fargate (production):**
- 2× backend tasks (1 vCPU, 2 GB)
- 1× horizon task (0.5 vCPU, 1 GB)
- 1× frontend task (Nginx serving built SPA)
- RDS MySQL Multi-AZ
- ElastiCache Redis
- CloudFront CDN for frontend assets
- ALB with HTTPS redirect

### 5.2 First-time provisioning checklist

- [ ] Create RDS MySQL 8 Multi-AZ instance (`utf8mb4_unicode_520_ci` default charset/collation)
- [ ] Create ElastiCache Redis cluster
- [ ] Create S3 bucket for exports
- [ ] Configure SES with verified domain, DKIM
- [ ] Set all secrets in AWS SSM Parameter Store
- [ ] Run `php artisan migrate --seed` against production DB
- [ ] Verify all 13 areas seeded
- [ ] Verify all 12 activities seeded
- [ ] Smoke test: create admin user, log in, create one area, create one department

### 5.3 Day-to-day operations

- Sentry for error tracking (backend + frontend separate DSNs)
- Laravel Telescope available on staging only (not production)
- Horizon dashboard at `/horizon` (admin auth required)
- RDS automated backups: daily, retained 30 days
- Restore drill every 90 days

### 5.4 Go-live checklist

- [ ] Admin user created and password changed from default
- [ ] All 13 areas seeded
- [ ] At least one department and school created
- [ ] Manager accounts created for each area
- [ ] Teacher accounts created and assigned to schools
- [ ] Student accounts created (via bulk import or individual)
- [ ] Students assigned to teachers (area-based)
- [ ] Activity grading config reviewed (min/max scores confirm correct)
- [ ] Email notifications tested end-to-end (welcome email, password reset)
- [ ] SSL cert verified, HTTPS enforced
- [ ] CORS config allows only production frontend origin

---

## 6. Environment variables (`.env.example`)

```env
APP_NAME="BIS FutureSkill"
APP_ENV=production
APP_KEY=
APP_DEBUG=false
APP_URL=https://api.bis-futureskill.sa

FRONTEND_URL=https://bis-futureskill.sa

DB_CONNECTION=mysql
DB_HOST=
DB_PORT=3306
DB_DATABASE=bis_futureskill
DB_USERNAME=
DB_PASSWORD=
DB_CHARSET=utf8mb4
DB_COLLATION=utf8mb4_unicode_520_ci

REDIS_HOST=
REDIS_PASSWORD=
REDIS_PORT=6379

QUEUE_CONNECTION=redis

MAIL_MAILER=ses
MAIL_FROM_ADDRESS=no-reply@bis-futureskill.sa
MAIL_FROM_NAME="منصة رحلة المؤثر المهاري"

AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_DEFAULT_REGION=me-south-1
AWS_BUCKET=

SANCTUM_STATEFUL_DOMAINS=bis-futureskill.sa

NOTIFICATIONS_ENABLED=true

ADMIN_EMAIL=admin@bis-futureskill.sa
ADMIN_PASSWORD=                     ← set on first deploy, change immediately

SENTRY_DSN=
```

---

## 7. Phase exit criteria

- [ ] GitHub Actions CI green (backend tests, frontend type-check + tests, E2E)
- [ ] Coverage ≥ 80% on `app/Domain/**`
- [ ] Staging environment healthy (both services up, all 4 roles can log in)
- [ ] Production SSL/WAF/backups verified
- [ ] All 4 E2E smoke flows passing on staging: login, CRUD, assign, grade
- [ ] Reports returning correct data for all 3 report types
- [ ] Go-live checklist signed off by project owner
