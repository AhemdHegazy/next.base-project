# Phase 2 — Database Schema

> **Purpose:** canonical data model — all tables, columns, relationships, migrations, models, and seeders.

---

## 1. ER diagram (logical)

```
areas
  └─< departments
        └─< schools
              └─< users (role=teacher/student, via area_id + department_id + school_id)

users (role=manager) ──── area_id
users (role=teacher) ──── area_id + department_id + school_id
users (role=student) ──── area_id + department_id + school_id

teacher_student (pivot)
  teacher_id ──> users (role=teacher)
  student_id ──> users (role=student)
  [max 100 students per teacher enforced]

activities (catalogue, seeded)
  └─< student_grades
        student_id ──> users (role=student)
        teacher_id ──> users (role=teacher)
        activity_id ──> activities
  └─< grade_history (audit)

password_reset_tokens ──── email
```

---

## 2. Tables

### 2.1 `areas`

```sql
CREATE TABLE areas (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name_ar     VARCHAR(100) NOT NULL COMMENT 'Arabic region name',
  name_en     VARCHAR(100) NOT NULL COMMENT 'English region name',
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_by  BIGINT UNSIGNED NULL,
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  deleted_at  TIMESTAMP NULL,
  INDEX idx_areas_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_520_ci;
```

**Seed data (13 official KSA administrative regions):**

| name_ar | name_en |
| --- | --- |
| منطقة الرياض | Riyadh Region |
| منطقة مكة المكرمة | Makkah Region |
| منطقة المدينة المنورة | Madinah Region |
| منطقة القصيم | Qassim Region |
| المنطقة الشرقية | Eastern Region |
| منطقة عسير | Asir Region |
| منطقة تبوك | Tabuk Region |
| منطقة حائل | Hail Region |
| منطقة الحدود الشمالية | Northern Borders Region |
| منطقة جازان | Jazan Region |
| منطقة نجران | Najran Region |
| منطقة الباحة | Bahah Region |
| منطقة الجوف | Jouf Region |

---

### 2.2 `departments`

```sql
CREATE TABLE departments (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  area_id     BIGINT UNSIGNED NOT NULL,
  name_ar     VARCHAR(150) NOT NULL,
  name_en     VARCHAR(150) NOT NULL,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_by  BIGINT UNSIGNED NULL,
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  deleted_at  TIMESTAMP NULL,
  CONSTRAINT fk_dept_area FOREIGN KEY (area_id) REFERENCES areas(id),
  INDEX idx_dept_area (area_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_520_ci;
```

---

### 2.3 `schools`

```sql
CREATE TABLE schools (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  department_id   BIGINT UNSIGNED NOT NULL,
  area_id         BIGINT UNSIGNED NOT NULL,
  name_ar         VARCHAR(200) NOT NULL,
  name_en         VARCHAR(200) NOT NULL,
  address         TEXT NULL,
  is_active       TINYINT(1) NOT NULL DEFAULT 1,
  created_by      BIGINT UNSIGNED NULL,
  created_at      TIMESTAMP NULL,
  updated_at      TIMESTAMP NULL,
  deleted_at      TIMESTAMP NULL,
  CONSTRAINT fk_school_dept FOREIGN KEY (department_id) REFERENCES departments(id),
  CONSTRAINT fk_school_area FOREIGN KEY (area_id) REFERENCES areas(id),
  INDEX idx_school_dept (department_id),
  INDEX idx_school_area (area_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_520_ci;
```

---

### 2.4 `users`

```sql
CREATE TABLE users (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name            VARCHAR(200) NOT NULL,
  email           VARCHAR(191) NOT NULL UNIQUE,
  email_verified_at TIMESTAMP NULL,
  password        VARCHAR(255) NOT NULL,
  role            ENUM('admin','manager','teacher','student') NOT NULL,
  phone           VARCHAR(20) NULL,
  address         TEXT NULL,
  area_id         BIGINT UNSIGNED NULL,
  department_id   BIGINT UNSIGNED NULL,
  school_id       BIGINT UNSIGNED NULL,
  is_active       TINYINT(1) NOT NULL DEFAULT 1,
  remember_token  VARCHAR(100) NULL,
  created_by      BIGINT UNSIGNED NULL,
  created_at      TIMESTAMP NULL,
  updated_at      TIMESTAMP NULL,
  deleted_at      TIMESTAMP NULL,
  CONSTRAINT fk_user_area   FOREIGN KEY (area_id)       REFERENCES areas(id),
  CONSTRAINT fk_user_dept   FOREIGN KEY (department_id) REFERENCES departments(id),
  CONSTRAINT fk_user_school FOREIGN KEY (school_id)     REFERENCES schools(id),
  INDEX idx_user_role   (role),
  INDEX idx_user_area   (area_id),
  INDEX idx_user_dept   (department_id),
  INDEX idx_user_school (school_id),
  INDEX idx_user_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_520_ci;
```

**Geo field rules by role:**
- `admin`: all three geo fields null.
- `manager`: `area_id` set; `department_id` and `school_id` null.
- `teacher`: all three fields set; `address` required.
- `student`: all three fields set; `address` required.

---

### 2.5 `teacher_student`

```sql
CREATE TABLE teacher_student (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  teacher_id  BIGINT UNSIGNED NOT NULL,
  student_id  BIGINT UNSIGNED NOT NULL UNIQUE,
  assigned_by BIGINT UNSIGNED NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at  TIMESTAMP NULL,
  updated_at  TIMESTAMP NULL,
  CONSTRAINT fk_ts_teacher FOREIGN KEY (teacher_id) REFERENCES users(id),
  CONSTRAINT fk_ts_student FOREIGN KEY (student_id) REFERENCES users(id),
  CONSTRAINT fk_ts_admin   FOREIGN KEY (assigned_by) REFERENCES users(id),
  INDEX idx_ts_teacher (teacher_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_520_ci;
```

Teacher capacity enforced in `AssignStudentToTeacher` action:
```php
abort_if($teacher->assignedStudents()->count() >= 100, 422, 'Teacher is at capacity (100 students).');
```

---

### 2.6 `activities`

```sql
CREATE TABLE activities (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  station          TINYINT UNSIGNED NOT NULL COMMENT '1, 2, or 3',
  title_ar         VARCHAR(200) NOT NULL,
  title_en         VARCHAR(200) NOT NULL,
  type             VARCHAR(50) NOT NULL,
  modality         VARCHAR(50) NOT NULL,
  duration_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  min_score        TINYINT UNSIGNED NOT NULL DEFAULT 8,
  max_score        TINYINT UNSIGNED NOT NULL DEFAULT 10,
  rubric_json      JSON NOT NULL,
  sort_order       TINYINT UNSIGNED NOT NULL DEFAULT 0,
  is_active        TINYINT(1) NOT NULL DEFAULT 1,
  created_at       TIMESTAMP NULL,
  updated_at       TIMESTAMP NULL,
  INDEX idx_activity_station (station),
  INDEX idx_activity_order   (sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_520_ci;
```

**Seed data (12 activities):**

| station | order | title_ar | title_en | type | modality | minutes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | لقاء تعريفي | Introductory Meeting | live | in-person | 90 |
| 1 | 2 | مجلس سفراء | Ambassadors Council | live | virtual | 60 |
| 1 | 3 | قياس مهاري قبلي | Pre-skill Assessment | assessment | self-paced | 30 |
| 1 | 4 | مساحة تأمل | Reflection Space | live | in-person | 60 |
| 2 | 5 | قراءة موجهة | Guided Reading | content | self-paced | 240 |
| 2 | 6 | ورش تأهيلية تفاعلية | Interactive Workshops | workshop | in-person | 480 |
| 2 | 7 | خطة مهارية | Skill Plan | plan | self-paced | 60 |
| 2 | 8 | قياس وسيط | Mid-assessment | assessment | self-paced | 60 |
| 3 | 9 | مجتمع تطبيق مهاري | Application Community | community | live | 240 |
| 3 | 10 | منتج معرفي / بودكاست | Knowledge Product | podcast | self-paced | 360 |
| 3 | 11 | قياس مهاري بعدي | Post-skill Assessment | assessment | self-paced | 30 |
| 3 | 12 | إرشاد وتيسير | Mentoring & Facilitation | mentoring | hybrid | 0 |

**Default rubric JSON:**
```json
{
  "8":  { "label_ar": "جيد",      "label_en": "Good",          "desc_ar": "يستوفي الحد الأدنى من معايير القبول", "desc_en": "Meets minimum acceptance criteria" },
  "9":  { "label_ar": "جيد جداً", "label_en": "Above Average", "desc_ar": "يتجاوز التوقعات بتميز",              "desc_en": "Exceeds expectations with distinction" },
  "10": { "label_ar": "ممتاز",    "label_en": "Excellent",      "desc_ar": "جودة مثالية في جميع المعايير",       "desc_en": "Perfect quality across all criteria" }
}
```

---

### 2.7 `student_grades`

```sql
CREATE TABLE student_grades (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_id   BIGINT UNSIGNED NOT NULL,
  teacher_id   BIGINT UNSIGNED NOT NULL,
  activity_id  BIGINT UNSIGNED NOT NULL,
  score        TINYINT UNSIGNED NOT NULL,
  notes        TEXT NULL,
  submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP NULL,
  created_at   TIMESTAMP NULL,
  CONSTRAINT fk_grade_student  FOREIGN KEY (student_id)  REFERENCES users(id),
  CONSTRAINT fk_grade_teacher  FOREIGN KEY (teacher_id)  REFERENCES users(id),
  CONSTRAINT fk_grade_activity FOREIGN KEY (activity_id) REFERENCES activities(id),
  UNIQUE KEY uq_grade (student_id, activity_id),
  INDEX idx_grade_teacher  (teacher_id),
  INDEX idx_grade_activity (activity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_520_ci;
```

---

### 2.8 `grade_history`

```sql
CREATE TABLE grade_history (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  grade_id   BIGINT UNSIGNED NOT NULL,
  old_score  TINYINT UNSIGNED NULL,
  new_score  TINYINT UNSIGNED NOT NULL,
  old_notes  TEXT NULL,
  new_notes  TEXT NULL,
  changed_by BIGINT UNSIGNED NOT NULL,
  changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_gh_grade FOREIGN KEY (grade_id)   REFERENCES student_grades(id),
  CONSTRAINT fk_gh_user  FOREIGN KEY (changed_by) REFERENCES users(id),
  INDEX idx_gh_grade (grade_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_520_ci;
```

---

### 2.9 `password_reset_tokens`

```sql
CREATE TABLE password_reset_tokens (
  email      VARCHAR(191) NOT NULL,
  token      VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NULL,
  PRIMARY KEY (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_520_ci;
```

---

## 3. Eloquent models

| Model | Table | Key relationships |
| --- | --- | --- |
| `Area` | `areas` | `hasMany(Department)`, `hasMany(User)` |
| `Department` | `departments` | `belongsTo(Area)`, `hasMany(School)`, `hasMany(User)` |
| `School` | `schools` | `belongsTo(Department)`, `belongsTo(Area)`, `hasMany(User)` |
| `User` | `users` | `belongsTo(Area/Department/School)`, `hasMany(StudentGrade)`, `belongsToMany(User, 'teacher_student')` |
| `Activity` | `activities` | `hasMany(StudentGrade)` |
| `StudentGrade` | `student_grades` | `belongsTo(User×2)`, `belongsTo(Activity)`, `hasMany(GradeHistory)` |
| `GradeHistory` | `grade_history` | `belongsTo(StudentGrade)` |

**Key User scopes:**
```php
public function scopeManagers(Builder $q) { return $q->where('role', 'manager'); }
public function scopeTeachers(Builder $q) { return $q->where('role', 'teacher'); }
public function scopeStudents(Builder $q) { return $q->where('role', 'student'); }
public function scopeInArea(Builder $q, int $areaId) { return $q->where('area_id', $areaId); }
public function scopeActive(Builder $q) { return $q->where('is_active', true); }

public function assignedStudents(): BelongsToMany {
    return $this->belongsToMany(User::class, 'teacher_student', 'teacher_id', 'student_id');
}
public function isAtCapacity(): bool { return $this->assignedStudents()->count() >= 100; }

public function assignedTeacher(): BelongsToMany {
    return $this->belongsToMany(User::class, 'teacher_student', 'student_id', 'teacher_id');
}
```

---

## 4. Migration order

```
2026_06_01_000001_create_areas_table.php
2026_06_01_000002_create_departments_table.php
2026_06_01_000003_create_schools_table.php
2026_06_01_000004_create_users_table.php
2026_06_01_000005_create_personal_access_tokens_table.php
2026_06_01_000006_create_password_reset_tokens_table.php
2026_06_01_000007_create_teacher_student_table.php
2026_06_01_000008_create_activities_table.php
2026_06_01_000009_create_student_grades_table.php
2026_06_01_000010_create_grade_history_table.php
```

---

## 5. Seeder order

```
DatabaseSeeder
  ├── AreasSeeder         ← 13 KSA regions
  ├── ActivitiesSeeder    ← 12 journey activities with default rubric
  ├── AdminUserSeeder     ← one default admin (credentials from .env)
  └── DemoDataSeeder      ← (local only) sample departments, schools, users, grades
```

---

## 6. Business invariants

| # | Invariant | Enforced by |
| --- | --- | --- |
| 1 | One teacher per student | UNIQUE on `teacher_student.student_id` |
| 2 | Max 100 students per teacher | `AssignStudentToTeacher` action + count check |
| 3 | One grade per student × activity | UNIQUE on `student_grades(student_id, activity_id)` |
| 4 | Score within `[min_score, max_score]` | `SubmitGradeRequest` FormRequest |
| 5 | Teacher and student must share same `area_id` | `AssignStudentToTeacher` action |
| 6 | Soft-deleted geo entities cannot be assigned to new users | Application-layer check in `CreateUserRequest` |
