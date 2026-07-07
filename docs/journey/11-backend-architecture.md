# 11 — Backend Architecture

> Previous: [10-frontend-architecture](10-frontend-architecture.md) | Next: [12-open-questions](12-open-questions.md)

---

## 1. Models to Create (new tables)

| Model | Table | Key relationships |
|-------|-------|-----------------|
| `Journey` | `journeys` | hasMany Phase |
| `Phase` | `journey_phases` | belongsTo Journey; hasMany Station |
| `Station` | `journey_stations` | belongsTo Phase; hasMany Activity (Step) |
| `StepSubmission` | `step_submissions` | belongsTo Activity, User(student), User(teacher); hasOne PassportRecord |
| `GroupPost` | `group_posts` | belongsTo Activity, Category, User; hasMany GroupReaction, GroupComment |
| `GroupReaction` | `group_reactions` | belongsTo GroupPost, User |
| `GroupComment` | `group_comments` | belongsTo GroupPost; belongsTo self (parent); hasMany self (replies) |
| `PassportRecord` | `passport_records` | belongsTo StepSubmission, User, Category |

---

## 2. Models to Extend (existing tables altered)

**Decision:** The `Activity` model is **extended in-place** — new journey FK columns and step-type fields are added to the existing `activities` table. The model is not dropped or replaced.

| Model | Table | Changes |
|-------|-------|---------|
| `Activity` | `activities` | Add `journey_id`, `phase_id`, `station_id` FKs; add `is_primary`, `grade_upper`, `grade_lower`, `config_json`, `approval_indicator`, `criterion_lower_ar`, `criterion_upper_ar` columns |
| `StudentGrade` | `student_grades` | Retained as-is; `StepSubmission` is the new journey-grade record alongside it |

### Column mapping — Activity (activities)

| Old column | Status | Journey purpose |
|------------|--------|----------------|
| `station` (string) | Keep (nullable) | Legacy label; new rows use `station_id` FK instead |
| `type` | Extend ENUM | Add new step-type values to existing enum |
| `min_score` | Keep | Existing rubric use |
| `max_score` | Keep | Existing rubric use |
| `rubric_json` | Keep | Existing rubric use |
| `order` | Keep | Used for drag-and-drop within station |
| `journey_id` | **NEW** FK → journeys | |
| `phase_id` | **NEW** FK → journey_phases | |
| `station_id` | **NEW** FK → journey_stations | |
| `is_primary` | **NEW** boolean | نشاط رئيسي |
| `grade_upper` | **NEW** tinyint | الأعلى (separate from max_score) |
| `grade_lower` | **NEW** tinyint nullable | الأقل |
| `config_json` | **NEW** json | Type-specific admin config |
| `approval_indicator` | **NEW** enum | `facilitator_dropdown` / `automated` |
| `criterion_lower_ar` | **NEW** text | عادي criterion |
| `criterion_upper_ar` | **NEW** text | مؤثر criterion |

`StepSubmission.step_id` → `activities.id`. The Activity model gains a `hasMany(StepSubmission)` relation alongside its existing `hasMany(StudentGrade)`.

---

## 3. Migrations Outline

```
2026_xx_xx_000001_create_journeys_table.php
2026_xx_xx_000002_create_journey_phases_table.php
2026_xx_xx_000003_create_journey_stations_table.php
2026_xx_xx_000004_extend_activities_for_journey.php        ← ALTER TABLE
2026_xx_xx_000005_create_step_submissions_table.php
2026_xx_xx_000006_create_group_posts_table.php
2026_xx_xx_000007_create_group_reactions_table.php
2026_xx_xx_000008_create_group_comments_table.php
2026_xx_xx_000009_create_passport_records_table.php
```

Key `extend_activities_for_journey` migration (ALTER TABLE):
```php
Schema::table('activities', function (Blueprint $table) {
    $table->foreignId('journey_id')->nullable()->constrained('journeys')->nullOnDelete();
    $table->foreignId('phase_id')->nullable()->constrained('journey_phases')->nullOnDelete();
    $table->foreignId('station_id')->nullable()->constrained('journey_stations')->nullOnDelete();
    $table->boolean('is_primary')->default(false)->after('order');
    $table->unsignedTinyInteger('grade_upper')->nullable()->after('is_primary');
    $table->unsignedTinyInteger('grade_lower')->nullable()->after('grade_upper');
    $table->json('config_json')->nullable()->after('grade_lower');
    $table->enum('approval_indicator', ['facilitator_dropdown', 'automated'])->nullable();
    $table->text('criterion_lower_ar')->nullable();
    $table->text('criterion_upper_ar')->nullable();
});
```

Key **`step_submissions`** columns (new table):
```
step_id       BIGINT UNSIGNED FK → activities.id
student_id    BIGINT UNSIGNED FK → users.id
status        ENUM('not_started','in_progress','submitted','approved') DEFAULT 'not_started'
content_json  JSON NULL
grade_awarded TINYINT UNSIGNED NULL
approved_by   BIGINT UNSIGNED NULL FK → users.id
approved_at   TIMESTAMP NULL
teacher_note_ar TEXT NULL
UNIQUE KEY (step_id, student_id)
```

**`passport_records`** adds a `uuid CHAR(36) UNIQUE` column for the public share URL.

**`step_submissions`**
```
status ENUM('not_started','in_progress','submitted','approved') DEFAULT 'not_started'
content_json JSON NULL
grade_awarded TINYINT UNSIGNED NULL
approved_by  BIGINT UNSIGNED NULL FK users
UNIQUE KEY (step_id, student_id)
```

**`group_reactions`**
```
type ENUM('like','helpful','inspired')
UNIQUE KEY (post_id, user_id, type)
```

**`passport_records`**
```
uuid        CHAR(36) UNIQUE    -- shareable link token
pdf_path    VARCHAR(500) NULL
badge_path  VARCHAR(500) NULL
fields_json JSON
```

---

## 4. Controllers

### Student-facing
```
Api\Student\JourneyController
    index()           GET /student/journey        — full structure + student progress
    progress()        GET /student/progress       — summary totals (points, pct)
    teacher()         GET /student/teacher        — existing (unchanged)

Api\Student\StepController
    show(step)        GET /student/journey/steps/:id
    getSubmission()   GET /student/journey/steps/:id/submission
    submit(step)      POST /student/journey/steps/:id/submit

Api\Student\GroupBoardController
    index(step)       GET /student/journey/steps/:id/board
    store(board)      POST /student/journey/boards/:board_id/posts
    update(post)      PUT /student/journey/posts/:post_id

Api\Student\GroupReactionController
    toggle(post)      POST /student/journey/posts/:post_id/reactions

Api\Student\GroupCommentController
    index(post)       GET /student/journey/posts/:post_id/comments
    store(post)       POST /student/journey/posts/:post_id/comments
    storeReply(comment) POST /student/journey/comments/:comment_id/replies

Api\Student\PassportController
    show()            GET /student/journey/passport
    download()        GET /student/journey/passport/pdf
```

### Teacher-facing
```
Api\Teacher\JourneyController
    dashboard()       GET /teacher/journey
    queue()           GET /teacher/journey/queue
    studentDetail(student) GET /teacher/journey/students/:id

Api\Teacher\SubmissionController
    approve(submission)     POST /teacher/journey/submissions/:id/approve
    requestRevision(sub)    POST /teacher/journey/submissions/:id/revise

Api\Teacher\AttendanceController
    store(step)       POST /teacher/journey/steps/:id/attendance

Api\Teacher\CommunityController
    overview(step)    GET /teacher/journey/steps/:id/engagement
    postGuidance()    POST /teacher/journey/boards/:id/guidance
    notifyInactive()  POST /teacher/journey/steps/:id/notify-inactive

Api\Teacher\BulkApprovalController
    bulkApprove(step) POST /teacher/journey/steps/:id/bulk-approve
```

### Admin-facing
```
Api\Admin\JourneyController      (CRUD + activate)
Api\Admin\PhaseController        (CRUD + reorder)
Api\Admin\StationController      (CRUD + reorder)
Api\Admin\StepController         (CRUD + reorder)
```

### Public
```
Api\Public\PassportController
    view(uuid)        GET /passport/:uuid      — public shareable passport page
```

---

## 5. Event Listeners & Hooks

```
Event: AssessmentAttempt\Submitted
Listener: Journey\AutoApproveAssessmentStep
  → Finds StepSubmission by config_json.attempt_id
  → Sets status=approved, grade_awarded=grade_upper
  → If assessment_type='post': dispatches CheckPassportEligibility job

Job: CheckPassportEligibility(student_id)
  → Calculates Phase 2 score_pct
  → If >= 75: creates PassportRecord, dispatches PassportGenerationJob
  → Notifies student either way

Job: PassportGenerationJob(passport_record_id)
  → Generates PDF and badge PNG
  → Updates passport_records
  → Notifies student
```

---

## 6. Authorization (Policies)

```
StepPolicy
    view(student, step)     → student is enrolled in journey AND step is unlocked
    submit(student, step)   → step is unlocked AND student's submission is not approved

SubmissionPolicy
    approve(teacher, submission)  → teacher is assigned to submission.student

GroupPostPolicy
    create(user, board)     → user is enrolled student OR teacher
    update(user, post)      → post.author_id == user.id AND within edit window
```

---

## 7. Seeder

```
JourneySeeder
  → Creates the رحلة المؤثر المهاري journey
  → Creates Phase 1 (is_external=true), Phase 2, Phase 3, Phase 4
  → Creates Stations 1–3 under Phase 2
  → Creates all 12 steps with correct type, grade_upper, grade_lower, is_primary, criteria
    using exact values from the spec table (see 03-grading-rules §3)
  → Requires an existing Assessment record (linked by config_json.assessment_id)
    for القياس القبلي and البعدي steps
```

---

## 8. Key Middleware

- `role:student` — existing; guards all `/student/*` routes.
- `role:teacher` — existing; guards all `/teacher/*` routes.
- `journey.enrolled` — new middleware; verifies the student has an active journey enrollment before accessing any journey route.
- `step.unlocked` — new middleware (or policy); verifies the requested step is accessible.

---

## 9. Queue Configuration

PassportGenerationJob should use a dedicated `passport` queue to avoid blocking other jobs during PDF rendering (Browsershot is heavy).

```php
// config/queue.php — add passport queue
// supervisord or Horizon: dedicated worker for 'passport' queue
```
