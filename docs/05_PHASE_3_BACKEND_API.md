# Phase 3 — Backend (Laravel) API

> **Purpose:** every route, controller, action, policy, and middleware. The engineer can scaffold the backend from this file alone.

---

## 1. Route map

All routes are in `backend/routes/api.php`. Prefix: `/api`.

### 1.1 Public routes (no auth)

```
POST   /api/auth/login               AuthController@login
POST   /api/auth/forgot-password     AuthController@forgotPassword
POST   /api/auth/reset-password      AuthController@resetPassword
GET    /api/public/stats             PublicController@stats  ← landing page stats
```

### 1.2 Authenticated routes (all roles)

```
POST   /api/auth/logout              AuthController@logout
GET    /api/auth/me                  AuthController@me
PUT    /api/auth/profile             AuthController@updateProfile   ← name, phone, password
```

### 1.3 Admin routes (`middleware: auth, role:admin`)

**Geography**
```
GET    /api/admin/areas              AreaController@index
POST   /api/admin/areas              AreaController@store
GET    /api/admin/areas/{area}       AreaController@show
PUT    /api/admin/areas/{area}       AreaController@update
DELETE /api/admin/areas/{area}       AreaController@destroy

GET    /api/admin/departments        DepartmentController@index
POST   /api/admin/departments        DepartmentController@store
GET    /api/admin/departments/{dept} DepartmentController@show
PUT    /api/admin/departments/{dept} DepartmentController@update
DELETE /api/admin/departments/{dept} DepartmentController@destroy

GET    /api/admin/schools            SchoolController@index
POST   /api/admin/schools            SchoolController@store
GET    /api/admin/schools/{school}   SchoolController@show
PUT    /api/admin/schools/{school}   SchoolController@update
DELETE /api/admin/schools/{school}   SchoolController@destroy
```

**Users**
```
GET    /api/admin/users              UserController@index    ← ?role=&area_id=&search=
POST   /api/admin/users              UserController@store
GET    /api/admin/users/{user}       UserController@show
PUT    /api/admin/users/{user}       UserController@update
DELETE /api/admin/users/{user}       UserController@destroy
POST   /api/admin/users/{user}/activate    UserController@activate
POST   /api/admin/users/{user}/deactivate  UserController@deactivate
```

**Assignments**
```
GET    /api/admin/assignments        AssignmentController@index   ← teacher list with student counts
POST   /api/admin/assignments        AssignmentController@assign  ← { teacher_id, student_id }
DELETE /api/admin/assignments/{student} AssignmentController@unassign
```

**Activities (grading config)**
```
GET    /api/admin/activities         ActivityController@index
GET    /api/admin/activities/{act}   ActivityController@show
PUT    /api/admin/activities/{act}   ActivityController@update   ← min_score, max_score, rubric_json
```

**Reports**
```
GET    /api/admin/reports/overview          ReportController@overview
GET    /api/admin/reports/by-area           ReportController@byArea
GET    /api/admin/reports/by-teacher        ReportController@byTeacher
GET    /api/admin/reports/export            ReportController@export   ← Excel download
```

### 1.4 Manager routes (`middleware: auth, role:manager`)

```
GET    /api/manager/departments        DepartmentController@index   ← scoped to area
POST   /api/manager/departments        DepartmentController@store
PUT    /api/manager/departments/{dept} DepartmentController@update
DELETE /api/manager/departments/{dept} DepartmentController@destroy

GET    /api/manager/schools            SchoolController@index       ← scoped to area
POST   /api/manager/schools            SchoolController@store
PUT    /api/manager/schools/{school}   SchoolController@update
DELETE /api/manager/schools/{school}   SchoolController@destroy

GET    /api/manager/teachers           UserController@index         ← ?department_id=&school_id=
POST   /api/manager/teachers           UserController@store
PUT    /api/manager/teachers/{user}    UserController@update
DELETE /api/manager/teachers/{user}    UserController@destroy
POST   /api/manager/teachers/{user}/activate    UserController@activate
POST   /api/manager/teachers/{user}/deactivate  UserController@deactivate

GET    /api/manager/students           UserController@index
POST   /api/manager/students           UserController@store
PUT    /api/manager/students/{user}    UserController@update
DELETE /api/manager/students/{user}    UserController@destroy
POST   /api/manager/students/{user}/activate    UserController@activate
POST   /api/manager/students/{user}/deactivate  UserController@deactivate

GET    /api/manager/reports/overview   ReportController@overview    ← area-scoped
GET    /api/manager/reports/export     ReportController@export
```

### 1.5 Teacher routes (`middleware: auth, role:teacher`)

```
GET    /api/teacher/students                    StudentController@index     ← own 100
GET    /api/teacher/students/{student}          StudentController@show
GET    /api/teacher/students/{student}/grades   GradeController@studentGrades

GET    /api/teacher/activities                  ActivityController@index    ← with rubric

POST   /api/teacher/grades                      GradeController@store
       body: { student_id, activity_id, score, notes }
PUT    /api/teacher/grades/{grade}              GradeController@update
       body: { score, notes }

GET    /api/teacher/reports                     ReportController@teacherReport
```

### 1.6 Student routes (`middleware: auth, role:student`)

```
GET    /api/student/journey     JourneyController@index
       response: activities grouped by station, with own grade for each (null if not graded)

GET    /api/student/grades      GradeController@myGrades
GET    /api/student/teacher     StudentController@myTeacher
GET    /api/student/progress    StudentController@progress
       response: { total_activities, graded, passed, completion_percent }
```

---

## 2. Controllers & Actions

### Auth (`app/Http/Controllers/AuthController.php`)

| Method | Action class | Notes |
| --- | --- | --- |
| `login` | `Domain\Auth\Actions\LoginUser` | Check is_active; return Sanctum token + user |
| `forgotPassword` | `Domain\Auth\Actions\SendPasswordResetLink` | Queue email job |
| `resetPassword` | `Domain\Auth\Actions\ResetPassword` | Validate token, update password |
| `logout` | — | `$request->user()->currentAccessToken()->delete()` |
| `me` | — | Return `UserResource` for authenticated user |
| `updateProfile` | `Domain\Auth\Actions\UpdateProfile` | Name, phone, password change |

### Area (`app/Http/Controllers/AreaController.php`)

| Method | Action |
| --- | --- |
| `index` | Return paginated `AreaResource` collection (search, filter by active) |
| `store` | `Domain\Geography\Actions\CreateArea` |
| `update` | `Domain\Geography\Actions\UpdateArea` |
| `destroy` | `Domain\Geography\Actions\DeleteArea` (soft delete; reject if departments exist) |

Same pattern for `DepartmentController` and `SchoolController`.

### User (`app/Http/Controllers\UserController.php`)

| Method | Action |
| --- | --- |
| `index` | Paginated users, filtered by role/area/department/school/search |
| `store` | `Domain\Users\Actions\CreateUser` |
| `update` | `Domain\Users\Actions\UpdateUser` |
| `destroy` | `Domain\Users\Actions\DeleteUser` (soft delete) |
| `activate` | `Domain\Users\Actions\SetUserActive` (true) |
| `deactivate` | `Domain\Users\Actions\SetUserActive` (false) |

### Assignment (`app/Http/Controllers\AssignmentController.php`)

| Method | Action |
| --- | --- |
| `index` | List teachers with their student counts |
| `assign` | `Domain\Users\Actions\AssignStudentToTeacher` |
| `unassign` | `Domain\Users\Actions\UnassignStudent` |

### Grade (`app/Http/Controllers\GradeController.php`)

| Method | Action |
| --- | --- |
| `store` | `Domain\Journey\Actions\SubmitGrade` — creates grade, writes grade_history row |
| `update` | `Domain\Journey\Actions\UpdateGrade` — updates grade, writes grade_history row |
| `studentGrades` | Return all grades for a student (teacher scope) |
| `myGrades` | Return own grades (student scope) |

---

## 3. Middleware stack

```php
// RouteServiceProvider or bootstrap/app.php
$middleware->alias([
    'role' => \App\Http\Middleware\CheckRole::class,
    'active' => \App\Http\Middleware\EnsureUserIsActive::class,
]);
```

**`CheckRole` middleware:**
```php
public function handle(Request $request, Closure $next, string ...$roles): Response {
    if (!in_array($request->user()?->role, $roles)) {
        abort(403, 'Unauthorized.');
    }
    return $next($request);
}
```

**`EnsureUserIsActive`:** reject with 403 if `$user->is_active === false`.

All authenticated routes use `auth:sanctum` + `active` middleware. Role middleware is applied per route group.

---

## 4. Policies

```php
// app/Policies/UserPolicy.php
public function update(User $auth, User $target): bool {
    if ($auth->role === 'admin') return true;
    if ($auth->role === 'manager') return $target->area_id === $auth->area_id;
    return $auth->id === $target->id;  // own profile only
}

// app/Policies/GradePolicy.php
public function create(User $auth, User $student): bool {
    // teacher must own the student assignment
    return $auth->role === 'teacher' &&
           $auth->assignedStudents()->where('id', $student->id)->exists();
}
```

---

## 5. Form requests (key examples)

**`StoreUserRequest`:**
```php
public function rules(): array {
    return [
        'name'          => 'required|string|max:200',
        'email'         => 'required|email|unique:users,email',
        'password'      => 'required|min:8|confirmed',
        'role'          => 'required|in:manager,teacher,student',
        'phone'         => 'nullable|string|max:20',
        'address'       => 'required_if:role,teacher|required_if:role,student|nullable|string',
        'area_id'       => 'required_unless:role,admin|exists:areas,id',
        'department_id' => 'required_if:role,teacher|required_if:role,student|exists:departments,id',
        'school_id'     => 'required_if:role,teacher|required_if:role,student|exists:schools,id',
    ];
}
```

**`SubmitGradeRequest`:**
```php
public function rules(): array {
    $activity = Activity::find($this->activity_id);
    return [
        'student_id'  => 'required|exists:users,id',
        'activity_id' => 'required|exists:activities,id',
        'score'       => [
            'required', 'integer',
            'min:' . ($activity?->min_score ?? 8),
            'max:' . ($activity?->max_score ?? 10),
        ],
        'notes' => 'nullable|string|max:1000',
    ];
}
```

---

## 6. API resources (response shape)

**`UserResource`:**
```json
{
  "id": 1,
  "name": "Ahmed Hegazy",
  "email": "ahmed@example.com",
  "role": "teacher",
  "phone": "+966501234567",
  "address": "Riyadh, Al Malaz",
  "area": { "id": 1, "name_ar": "منطقة الرياض", "name_en": "Riyadh Region" },
  "department": { "id": 2, "name_ar": "إدارة تعليم الرياض", "name_en": "Riyadh Education" },
  "school": { "id": 5, "name_ar": "مدرسة الأمل", "name_en": "Al Amal School" },
  "is_active": true,
  "created_at": "2026-06-01T10:00:00Z"
}
```

**`ActivityResource`:**
```json
{
  "id": 3,
  "station": 1,
  "title_ar": "قياس مهاري قبلي",
  "title_en": "Pre-skill Assessment",
  "type": "assessment",
  "modality": "self-paced",
  "duration_minutes": 30,
  "min_score": 8,
  "max_score": 10,
  "rubric": {
    "8":  { "label_ar": "جيد",      "label_en": "Good",          "desc_ar": "...", "desc_en": "..." },
    "9":  { "label_ar": "جيد جداً", "label_en": "Above Average", "desc_ar": "...", "desc_en": "..." },
    "10": { "label_ar": "ممتاز",    "label_en": "Excellent",      "desc_ar": "...", "desc_en": "..." }
  },
  "sort_order": 3
}
```

**`StudentGradeResource`:**
```json
{
  "id": 42,
  "student": { "id": 10, "name": "Sara Al-Otaibi" },
  "activity": { "id": 3, "title_ar": "قياس مهاري قبلي", "title_en": "Pre-skill Assessment" },
  "score": 9,
  "notes": "Excellent participation",
  "submitted_at": "2026-06-15T14:30:00Z",
  "updated_at": null
}
```

---

## 7. Domain actions (key implementations)

**`AssignStudentToTeacher`:**
```php
public function execute(User $teacher, User $student, User $admin): void {
    abort_if($teacher->role !== 'teacher', 422, 'Target must be a teacher.');
    abort_if($student->role !== 'student', 422, 'Target must be a student.');
    abort_if($teacher->area_id !== $student->area_id, 422, 'Teacher and student must share the same area.');
    abort_if($teacher->isAtCapacity(), 422, 'Teacher has reached the 100-student limit.');

    DB::transaction(function () use ($teacher, $student, $admin) {
        // Remove existing assignment if any
        DB::table('teacher_student')->where('student_id', $student->id)->delete();
        // Create new assignment
        DB::table('teacher_student')->insert([
            'teacher_id'  => $teacher->id,
            'student_id'  => $student->id,
            'assigned_by' => $admin->id,
            'assigned_at' => now(),
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);
    });
}
```

**`SubmitGrade`:**
```php
public function execute(User $teacher, User $student, Activity $activity, int $score, ?string $notes): StudentGrade {
    abort_if(!$teacher->assignedStudents()->where('id', $student->id)->exists(), 403, 'Not your student.');

    return DB::transaction(function () use ($teacher, $student, $activity, $score, $notes) {
        $existing = StudentGrade::where('student_id', $student->id)
                                 ->where('activity_id', $activity->id)
                                 ->first();
        if ($existing) {
            GradeHistory::create([
                'grade_id'   => $existing->id,
                'old_score'  => $existing->score,
                'new_score'  => $score,
                'old_notes'  => $existing->notes,
                'new_notes'  => $notes,
                'changed_by' => $teacher->id,
            ]);
            $existing->update(['score' => $score, 'notes' => $notes]);
            return $existing->fresh();
        }

        return StudentGrade::create([
            'student_id'  => $student->id,
            'teacher_id'  => $teacher->id,
            'activity_id' => $activity->id,
            'score'       => $score,
            'notes'       => $notes,
        ]);
    });
}
```

---

## 8. Email jobs

| Job | Trigger | Template |
| --- | --- | --- |
| `SendWelcomeEmail` | `CreateUser` action | Welcome + temp password (AR/EN) |
| `SendPasswordResetEmail` | `SendPasswordResetLink` action | Reset link, expires 60 min |
| `SendAssignmentEmail` | `AssignStudentToTeacher` action | Notify student of their teacher |

All jobs dispatched to `notifications` queue in Horizon. Behind `NOTIFICATIONS_ENABLED` .env flag.

---

## 9. Authorization summary

| Route group | Middleware |
| --- | --- |
| `POST /api/auth/login` | none |
| `POST /api/auth/forgot-password` | none |
| `POST /api/auth/reset-password` | none |
| `GET /api/public/*` | none |
| `GET /api/auth/me` | `auth:sanctum`, `active` |
| `/api/admin/*` | `auth:sanctum`, `active`, `role:admin` |
| `/api/manager/*` | `auth:sanctum`, `active`, `role:manager` |
| `/api/teacher/*` | `auth:sanctum`, `active`, `role:teacher` |
| `/api/student/*` | `auth:sanctum`, `active`, `role:student` |

---

## 10. Testing strategy

- **Feature tests (Pest):** one test file per controller group. Test happy path + auth/scope failures.
- **Unit tests:** test `AssignStudentToTeacher` capacity rule, `SubmitGrade` score validation, `DeleteArea` block when departments exist.
- **Coverage gate:** ≥ 80% on `app/Domain/**`.
- **CI:** `php artisan test --parallel` in GitHub Actions against a real MySQL 8 container.
