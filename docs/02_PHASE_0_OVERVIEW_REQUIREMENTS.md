# Phase 0 — Product Overview & Requirements

> **Purpose:** the definitive product spec. Every later phase doc resolves to this one.

---

## 1. Vision

A bilingual, RTL-first learning platform that runs the **35-hour Skill Influencer Journey** (رحلة المؤثر المهاري) end-to-end — from admin enrollment of gifted Saudi students, through three stations of blended learning, to a graded completion record. The platform is operated by education departments across all regions of Saudi Arabia.

**Elevator pitch:** "A focused learning management platform for KSA gifted-student programs — with geographic hierarchy, teacher-student assignment, activity grading, and role-scoped dashboards, in Arabic and English."

---

## 2. Goals & non-goals

### Goals
1. Run the Skill Influencer Journey for students across multiple Saudi education departments.
2. Replace spreadsheet-based operations with a single source of truth for users, assignments, grades, and progress.
3. Produce role-scoped reports automatically (student → teacher → manager → admin).
4. Support both Arabic (RTL, default) and English (LTR) throughout the UI.

### Non-goals (v1)
- Not a real-time video-conferencing platform.
- Not a content-authoring tool.
- Not a generic LMS — the journey shape is fixed (3 stations, defined activities).
- No mobile app in v1.

---

## 3. User roles

Four roles, accessed via a single login page with role detection:

```
Admin (مدير النظام)
│  Full system control
│  CRUD: areas, departments, schools
│  CRUD: all users (managers, teachers, students)
│  Assign students to teachers
│  Configure activity grading (min/max, rubric)
│  View all reports
│
├── Manager (منسق الإدارة التعليمية)
│     Scoped to their assigned area
│     CRUD: departments, schools, teachers, students within area
│     View area-level reports
│
├── Teacher (الميسير)
│     Assigned up to 100 students (by admin, area-based)
│     View assigned students and their journey progress
│     Submit and update grades for each activity
│     View grading rubric per activity
│
└── Student (الطالب)
      Takes the 35-hour journey (3 stations)
      Views own grades and progress per activity
      Views assigned teacher info
```

### Role-permission matrix

| Capability | Admin | Manager | Teacher | Student |
| --- | :-: | :-: | :-: | :-: |
| CRUD areas | ✓ | | | |
| CRUD departments | ✓ | ✓ (own area) | | |
| CRUD schools | ✓ | ✓ (own area) | | |
| Create managers | ✓ | | | |
| Create teachers | ✓ | ✓ (own area) | | |
| Create students | ✓ | ✓ (own area) | | |
| Activate / deactivate users | ✓ | ✓ (own area) | | |
| Assign student to teacher | ✓ | | | |
| Configure activity grading | ✓ | | | |
| Submit student grades | | | ✓ (own students) | |
| Update grades | ✓ | | ✓ (own students) | |
| View all reports | ✓ | | | |
| View area reports | ✓ | ✓ (own area) | | |
| View teacher reports | ✓ | ✓ (own area) | ✓ (own students) | |
| View own grades | | | | ✓ |
| View journey progress | | | ✓ (students') | ✓ (own) |

---

## 4. Domain model

**Geographic hierarchy:**
```
Area (منطقة)
  └── Department (إدارة تعليمية)
        └── School (مدرسة)
```

**User scoping:**
- Admin: global scope
- Manager: scoped to one area (area_id)
- Teacher: scoped to one school + department + area; has a physical address
- Student: scoped to one school + department + area; has a physical address

**Assignment:**
```
Teacher ──(has many, max 100)── Student
Assignment is area-based and created by admin.
```

**Journey:**
```
Activity (catalogue, 12 activities across 3 stations)
  └── StudentGrade (per student × activity, scored 8–10)
```

---

## 5. Functional requirements

### F.AUTH — Authentication

- **F.AUTH.1** Email + password login for all 4 roles via a single `/login` page.
- **F.AUTH.2** After login, redirect to role-appropriate dashboard (`/admin`, `/manager`, `/teacher`, `/student`).
- **F.AUTH.3** Forgot password: user enters email → receives a time-limited reset link → sets new password.
- **F.AUTH.4** Password reset token expires after 60 minutes.
- **F.AUTH.5** Admin can deactivate any account; deactivated accounts cannot log in (HTTP 403 with clear Arabic/English error).

### F.GEO — Geographic hierarchy

- **F.GEO.1** Areas: seeded at migration with the 13 official KSA administrative regions. Admin can add/edit/delete areas (soft delete if departments exist).
- **F.GEO.2** Departments: belong to one area. Admin/manager can CRUD departments.
- **F.GEO.3** Schools: belong to one department (and inherit the area). Admin/manager can CRUD schools; each school has a name (AR/EN) and address.

### F.USERS — User management

- **F.USR.1** Admin can create users in any role (manager, teacher, student). Manager can create teachers and students within their area.
- **F.USR.2** Every user has: name, email (unique), password, phone (optional), role, area_id, department_id, school_id, address (text), is_active flag.
- **F.USR.3** Admin can activate/deactivate any user. Manager can activate/deactivate teachers and students within their area.
- **F.USR.4** User listing pages support search (by name/email) and filter (by area, department, school, role, active status).
- **F.USR.5** Admin can edit any user. Manager can edit teachers/students in their area. Users can update their own profile (name, phone, password).

### F.ASSIGN — Student-teacher assignment

- **F.ASSIGN.1** Admin assigns a student to a teacher. The student and teacher must share the same area.
- **F.ASSIGN.2** A teacher may have at most **100 students**. The system must reject assignment if the teacher is at capacity (HTTP 422 with message).
- **F.ASSIGN.3** A student may have only one teacher at a time. Reassignment (by admin) unlinks the previous teacher.
- **F.ASSIGN.4** Assignment UI shows: teacher name, current student count (n/100), list of assigned students.

### F.JOURNEY — Activities & journey structure

- **F.JRN.1** The journey is composed of **12 activities** across 3 stations (as defined in `01_MEETING_ANALYSIS.md`). The catalogue is seeded at migration and editable by admin.
- **F.JRN.2** Each activity has: `station` (1/2/3), `title_ar`, `title_en`, `type` (live/assessment/content/workshop/plan/community/podcast/mentoring), `modality`, `duration_minutes`, `min_score`, `max_score`, `rubric_json`, `order`.
- **F.JRN.3** The student journey page shows all 12 activities grouped by station, with their grade status (not graded / graded / completed).
- **F.JRN.4** A student's journey is considered **complete** when all activities in the catalogue have a submitted grade ≥ `min_score`.

### F.GRADE — Grading

- **F.GRD.1** Teacher submits a grade for a student × activity. Grade must be an integer within `[activity.min_score, activity.max_score]`.
- **F.GRD.2** Default score range: 8 (min) – 10 (max). Admin can change min/max per activity.
- **F.GRD.3** The rubric JSON for each activity stores three entries (one per score level: 8, 9, 10) with a label and description in AR and EN. Admin can edit rubric text.
- **F.GRD.4** Teacher can update a grade after submission (keep full audit: original score, updated score, timestamp, teacher_id).
- **F.GRD.5** Grade is visible to: the student (own only), the teacher (own students), manager (own area), admin (all).

### F.REPORT — Reporting

- **F.RPT.1** **Admin report:** all students, all grades, completion rate by area/department/school/teacher. Filterable and exportable to Excel.
- **F.RPT.2** **Manager report:** students and completion rates within their area. Exportable.
- **F.RPT.3** **Teacher report:** all assigned students with activity-by-activity grade status. Shows students below minimum score.
- **F.RPT.4** **Student report:** own grades per activity, overall score, journey completion percentage.

### F.LANDING — Landing page

- **F.LND.1** A public page at `/` (no auth required). Shows the program in both Arabic and English.
- **F.LND.2** Language toggle: Arabic (RTL, default) ↔ English (LTR). Persisted in localStorage.
- **F.LND.3** Sections: Hero, About the Program, The Journey (3 stations), Program Stats (students/schools/areas), How It Works, FAQ, Footer.
- **F.LND.4** Uses GE SS Two font, branding assets from `public/branding/`, and the journey image from `docs/images/journy image.png`.
- **F.LND.5** CTA button links to `/login`.

### F.NOTIFY — Notifications (v1 minimal)

- **F.NOT.1** Email notifications via SMTP/SES for: new account created (welcome + temp password), password reset link, student assigned to teacher.
- **F.NOT.2** All email templates bilingual (AR subject + body, EN fallback).
- **F.NOT.3** Notification sending is behind a config flag (`NOTIFICATIONS_ENABLED=true`) so it can be disabled in local/CI environments.

---

## 6. Non-functional requirements

| Concern | Target |
| --- | --- |
| Concurrent users (peak) | 500 |
| Page-load P95 | < 3 s on mid-range Android over 4G in KSA |
| API response P95 | < 400 ms reads / < 1 s writes |
| Uptime | 99.5% monthly |
| Languages | Arabic RTL (default), English LTR (toggle) |
| Accessibility | WCAG 2.1 AA |
| Data residency | Saudi Arabia (AWS me-south-1 or equivalent) |
| Encryption | TLS 1.2+ in transit, AES-256 at rest |
| Browsers | Latest 2 × Chrome / Edge / Safari / Firefox; iOS Safari 15+; Android Chrome 110+ |

---

## 7. Explicit defaults (override in Phase 1 architecture doc)

- **D1** Auth: Sanctum API tokens (SPA + Bearer). No OTP, no SSO in v1.
- **D2** Frontend: React 18 SPA in `frontend/`, calling `backend/` Laravel REST API via axios.
- **D3** Database: MySQL 8, `utf8mb4_unicode_520_ci` collation.
- **D4** Cache/Queue: Redis 7 + Laravel Horizon (for email jobs, report exports).
- **D5** Storage: S3-compatible for any future file uploads.
- **D6** Email: AWS SES (SMTP fallback for local dev).
- **D7** Hosting: AWS me-south-1 (Bahrain) / Docker Compose for local.
- **D8** Font: GE SS Two only — loaded from `public/fonts/gess-two/`.

---

## 8. Risk register

| # | Risk | Mitigation |
| - | --- | --- |
| 1 | Arabic encoding issues in CSV/DB | UTF-8 enforced everywhere; `utf8mb4_unicode_520_ci` collation; CSV import validates encoding |
| 2 | Teacher capacity enforcement bypassed | Enforced at both DB level (trigger/check) and application layer (FormRequest) |
| 3 | Grade manipulation by teacher | Full audit log on every grade write; admin can view history |
| 4 | Manager/teacher scoping bypass | Global Eloquent scopes on all queries; policies tested in CI |
| 5 | RTL layout breaks on long Arabic strings | Logical Tailwind properties (ps-/pe-/ms-/me-); tested with real Arabic content in CI |

<!-- TRANSCRIPT-INSERT: phase0-meeting-derived-requirements -->
