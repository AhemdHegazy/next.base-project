# SPEC-00: Project Setup & Foundation

## المرحلة: التأسيس (Phase 0)
## المدة المتوقعة: أسبوع واحد

---

## Task 00-01: Laravel Backend Setup

**Prompt:**
```
Create a new Laravel 11 project for Rigid ERP system. Set up the following:
1. Install Laravel with Sanctum for API authentication
2. Install and configure: spatie/laravel-permission, maatwebsite/excel, barryvdh/laravel-dompdf, spatie/laravel-activitylog
3. Configure CORS for React frontend (localhost:3000 in dev)
4. Set up MySQL database configuration
5. Create base API response trait with methods: success(), error(), paginated()
6. Create a base Controller that uses the response trait
7. Set up exception handler to return JSON for API routes
8. Configure rate limiting on api routes (60 requests/min)
```

**Expected Output:** Working Laravel project with all packages installed and configured.

---

## Task 00-02: Database Schema Design & Migrations

**Prompt:**
```
Create all database migrations for the Rigid ERP system in this order:

1. users - id, name, email, password, role (enum: super_admin, admin, project_manager, engineer, accountant, viewer), is_active, last_login_at, timestamps
2. employees - id, user_id (nullable FK), employee_code, full_name_ar, full_name_en, department, position, hire_date, basic_salary (integer, in piasters), phone, address, national_id, contract_type (enum: full_time, part_time, contract), status (enum: active, inactive, terminated), timestamps, soft_deletes
3. clients - id, name, name_ar, type, contact_person, phone, email, address, notes, status (enum: active, inactive), timestamps, soft_deletes
4. services - id, name, name_ar, description, is_active, sort_order, timestamps
5. projects - id, client_id (FK), service_id (FK), project_name, project_code, status (enum: submitted, in_progress, under_review, completed, on_hold), priority (integer), revision_number (string), submission_date, start_date, end_date, estimated_hours, num_weeks, num_engineers, notes, created_by (FK users), timestamps, soft_deletes
6. project_engineer (pivot) - id, project_id (FK), employee_id (FK), role (enum: lead, member), assigned_date, timestamps
7. time_sheets - id, employee_id (FK), month (tinyInteger), year (smallInteger), status (enum: draft, submitted, approved, rejected), total_hours, total_overtime, submitted_at, approved_by (FK users nullable), approved_at, rejection_reason, timestamps
8. time_sheet_entries - id, time_sheet_id (FK), project_id (FK), date, hours (decimal 5,2), overtime_hours (decimal 5,2), notes, timestamps
9. salary_slips - id, employee_id (FK), month, year, basic_salary, overtime_hours, overtime_amount, allowances (json), deductions (json), total_allowances, total_deductions, net_salary, status (enum: draft, approved, paid), generated_by, approved_by, timestamps
10. documents - id, documentable_type, documentable_id, title, file_path, file_name, file_size, file_type, category (enum: contract, report, drawing, correspondence, invoice, other), uploaded_by (FK users), timestamps, soft_deletes
11. notifications - id, user_id (FK), title, body, type, data (json), read_at, timestamps

Also create index on: (employee_id, month, year) for time_sheets, (time_sheet_id, date) for entries, (client_id) for projects.

Seed the services table with: Concrete Design, Steel Design, Technical Report, Site Inspection, Site Supervision, Shop Drawings, Meetings & Coordination, Mogamaa Requirement, Other, Concrete Review & Validation, Invoice Revision, Tender Preparation.
```

**Expected Output:** All migration files + ServiceSeeder.

---

## Task 00-03: Eloquent Models & Relationships

**Prompt:**
```
Create all Eloquent models for the Rigid ERP system with proper relationships, fillable, casts, and scopes:

1. User - hasOne Employee, hasMany Notification. Casts: is_active as boolean. Scope: active().
2. Employee - belongsTo User, belongsToMany Project (via project_engineer), hasMany TimeSheet, hasMany SalarySlip. Casts: basic_salary as integer, hire_date as date. Accessor: getFullNameAttribute(). Scope: active().
3. Client - hasMany Project. Scope: active(), withProjectCount(), withTotalHours().
4. Service - hasMany Project. Scope: active().
5. Project - belongsTo Client, belongsTo Service, belongsToMany Employee (via project_engineer with pivot: role, assigned_date), hasMany TimeSheetEntry, belongsTo User (createdBy). Casts: submission_date as date, start_date as date, end_date as date. Scopes: active(), byStatus(), byClient(), byService().
6. TimeSheet - belongsTo Employee, hasMany TimeSheetEntry, belongsTo User (approvedBy). Scopes: forMonth(), approved(), pending().
7. TimeSheetEntry - belongsTo TimeSheet, belongsTo Project. Casts: date as date, hours as decimal, overtime_hours as decimal.
8. SalarySlip - belongsTo Employee. Casts: allowances as array, deductions as array, all money fields as integer.
9. Document - morphTo documentable, belongsTo User (uploadedBy).
10. Notification - belongsTo User. Scope: unread().

Use SoftDeletes where specified in migrations. Add proper $with eager loading defaults where appropriate.
```

**Expected Output:** All model files with complete relationships.

---

## Task 00-04: React Frontend Setup

**Prompt:**
```
Create a React 18 project with TypeScript for Rigid ERP frontend. Set up:

1. Vite as build tool
2. Install and configure: react-router-dom v6, @tanstack/react-query, zustand, tailwindcss, react-hook-form, zod, @hookform/resolvers, recharts, react-i18next, axios, dayjs, lucide-react, @tanstack/react-table
3. Create the folder structure:
   - src/components/common/ (Button, Input, Select, Modal, Table, Card, Badge, Loading)
   - src/components/layout/ (Sidebar, Header, MainLayout, AuthLayout)
   - src/pages/ (folders for each module)
   - src/hooks/ (useAuth, useApi)
   - src/services/ (apiClient.ts with axios interceptors, auth.service.ts)
   - src/store/ (authStore.ts using zustand)
   - src/types/ (index.ts with all TypeScript interfaces)
   - src/utils/ (formatters.ts, validators.ts, constants.ts)
   - src/i18n/ (ar.json, en.json)
4. Create apiClient with:
   - Base URL from env
   - Auth token interceptor
   - Error response interceptor (401 → redirect to login)
   - Response unwrapping
5. Create TypeScript interfaces for all entities matching the database schema
6. Set up React Router with lazy loading and route guards
7. Create a responsive sidebar layout with navigation for all modules
8. Support RTL for Arabic

The sidebar should have navigation items:
- Dashboard (لوحة التحكم)
- Employees (الموظفين)
- Clients (العملاء)
- Projects (المشاريع)
- Time Sheets (ساعات العمل)
- Payroll (المرتبات)
- Services (الخدمات)
- Documents (المستندات)
- Settings (الإعدادات)
```

**Expected Output:** Complete React project scaffold with routing and layout.

---

## Task 00-05: Authentication Module (Backend)

**Prompt:**
```
Implement the Authentication module for Rigid ERP backend:

1. LoginController:
   - POST /api/auth/login - validate email+password, return user with token (Sanctum)
   - POST /api/auth/logout - revoke current token
   - GET /api/auth/me - return authenticated user with employee relation
   - POST /api/auth/forgot-password - send reset link
   - POST /api/auth/reset-password - reset with token

2. Create LoginRequest with validation rules
3. Create UserResource for API response formatting
4. Create auth middleware group for protected routes
5. Create RoleMiddleware to check user roles
6. Seed a Super Admin user (admin@rigid.com / password)

All routes should be in routes/api.php under appropriate groups.
```

**Expected Output:** Complete auth backend with login, logout, token management.

---

## Task 00-06: Authentication Module (Frontend)

**Prompt:**
```
Implement the Authentication UI for Rigid ERP frontend:

1. Login Page:
   - Clean, professional login form with email and password
   - Company logo placeholder at top
   - "Rigid Engineering Consultants - ERP System" title
   - Form validation with react-hook-form + zod
   - Loading state during login
   - Error message display
   - Remember me checkbox
   - Forgot password link

2. Auth Store (Zustand):
   - user state
   - token state (persisted in localStorage)
   - login() action
   - logout() action
   - isAuthenticated computed

3. ProtectedRoute component:
   - Check if authenticated
   - Check role-based access
   - Redirect to login if not authenticated

4. Update MainLayout to show current user name and logout button in header

Style: Professional, clean design. Primary color: #1e3a5f (dark blue). Accent: #2563eb.
```

**Expected Output:** Login page, auth store, route protection.
