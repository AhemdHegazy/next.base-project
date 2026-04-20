# SPEC-09: Settings, Data Migration & Deployment

## المرحلة: الاختبار والنشر (Phase 5)
## الدور المسؤول: Super Admin / DevOps
## المدة المتوقعة: 2 أسابيع

---

## Task 09-01: Settings & User Management Backend

**Prompt:**
```
Create the Settings module backend for Rigid ERP:

1. UserManagementController (Super Admin only):
   - GET /api/users - list all users with employee relation, role, status
   - POST /api/users - create user with role assignment
   - PUT /api/users/{id} - update user (email, role, status)
   - PUT /api/users/{id}/change-password - admin force password change
   - DELETE /api/users/{id} - deactivate user (not delete)
   - GET /api/users/roles - list available roles with permissions

2. SettingsController:
   - GET /api/settings - get all app settings (company name, logo, fiscal year start, overtime rate, etc.)
   - PUT /api/settings - update settings (super admin only)
   - POST /api/settings/logo - upload company logo

3. AuditLogController:
   - GET /api/audit-logs - list audit logs with filters: user, action, model, date range
   - Uses spatie/laravel-activitylog

4. ProfileController (all users):
   - GET /api/profile - get current user profile
   - PUT /api/profile - update own profile (name, email)
   - PUT /api/profile/password - change own password
   - PUT /api/profile/preferences - update preferences (language, notifications settings)

5. App Settings model (key-value store):
   - company_name: "Rigid Engineering Consultants"
   - company_name_ar: "ريجيد للاستشارات الهندسية"
   - company_logo: path
   - fiscal_year_start: 1 (January)
   - overtime_rate: 1.5
   - working_days_per_month: 22
   - working_hours_per_day: 8
   - default_currency: "EGP"
   - timezone: "Africa/Cairo"
```

**Expected Output:** Settings, user management, and audit log backend.

---

## Task 09-02: Settings Pages (Frontend)

**Prompt:**
```
Create the Settings pages for Rigid ERP:

1. Settings Layout (/settings) with sidebar navigation:

   a) General Settings (/settings/general) - Super Admin:
   - Company Name (EN + AR)
   - Company Logo upload with preview
   - Fiscal Year Start Month
   - Default Currency
   - Timezone
   - Working Days per Month
   - Working Hours per Day
   - Overtime Rate multiplier
   - Save button

   b) User Management (/settings/users) - Super Admin:
   - Users table: Name, Email, Role, Employee (linked), Status, Last Login, Actions
   - Create User modal: Name, Email, Password, Role, Link to Employee (optional)
   - Edit User modal: Name, Email, Role, Status toggle
   - Reset password action
   - Cannot delete/deactivate own account

   c) Services Management (/settings/services) - from SPEC-03

   d) My Profile (/settings/profile) - All users:
   - Name (editable)
   - Email (editable)
   - Change Password form (current + new + confirm)
   - Language preference (Arabic/English)
   - Notification preferences: toggle for each notification type (email + in-app)

   e) Audit Log (/settings/audit-log) - Super Admin:
   - Table: Timestamp, User, Action (created/updated/deleted), Model, Description, IP
   - Filters: User dropdown, Action type, Date range, Model type
   - Expandable row to see old/new values
   - Export to Excel

2. Settings pages should have proper breadcrumbs
3. Success/error toasts on save
```

**Expected Output:** All settings pages.

---

## Task 09-03: Data Migration Tool

**Prompt:**
```
Create a data migration tool for Rigid ERP to import existing Excel data:

1. Backend:
   Create artisan commands:
   
   a) php artisan import:clients
   - Read from a provided Excel file
   - Map columns to clients table
   - Skip duplicates
   - Report: created, skipped, errors
   
   b) php artisan import:employees
   - Read from employee Excel
   - Create employee records
   - Optionally create user accounts
   
   c) php artisan import:projects
   - Read from project Excel (like their Time Sheet Summary)
   - Create projects with client and service linking
   - Handle: Year, Month, Client, Service Description, Project Name, Project Code
   
   d) php artisan import:timesheets --file=path --month=8 --year=2025
   - Read from their monthly time sheet summary Excel
   - Create timesheets and entries for each employee
   - Map employee names to employee_id
   - Map project names to project_id
   - Create missing projects/clients if needed
   - Status: auto-approve imported data
   
   e) php artisan import:salaries --directory=path
   - Read individual salary Excel files (AUGUST-AHMED ESSAM.xls format)
   - Create salary slip records

2. Frontend Import Page (/settings/import) - Super Admin only:
   - Upload Excel files for each import type
   - Preview data before import (show first 10 rows)
   - Column mapping UI (match Excel columns to system fields)
   - Import progress bar
   - Results summary: X created, X updated, X errors
   - Download error log

3. Use Maatwebsite\Excel with ChunkReading for large files
4. All imports wrapped in database transactions
5. Validation and error handling for each row
```

**Expected Output:** Data migration commands and import UI.

---

## Task 09-04: Testing & QA

**Prompt:**
```
Create comprehensive tests for Rigid ERP:

1. Backend Tests (PHPUnit):
   
   Feature Tests:
   - AuthTest: login, logout, unauthorized access, role-based access
   - EmployeeTest: CRUD operations, validation, authorization
   - ClientTest: CRUD, prevent delete with projects
   - ProjectTest: CRUD, assign engineers, status workflow
   - TimeSheetTest: create, add entries, submit, approve, reject workflow
   - PayrollTest: generate, adjust, approve, export
   - DocumentTest: upload, download, delete
   - DashboardTest: all endpoints return correct structure
   
   Unit Tests:
   - TimeSheetService: entry validation, total calculations
   - PayrollService: salary calculations, overtime formula
   - ProjectService: status transitions
   
   Each test should cover:
   - Happy path
   - Validation errors
   - Authorization (correct role required)
   - Edge cases (empty data, boundary values)

2. Create test factories for all models using Faker
3. Create test seeders with realistic data
4. API test helper trait with auth token management

Run: php artisan test --parallel
```

**Expected Output:** Comprehensive test suite.

---

## Task 09-05: Deployment Configuration

**Prompt:**
```
Create deployment configuration for Rigid ERP:

1. Docker setup (docker-compose.yml):
   - PHP 8.2 + Apache/Nginx container for Laravel
   - MySQL 8.0 container
   - Node.js container for React build
   - Redis container (for cache and queues)
   
2. Nginx configuration:
   - Laravel API at /api/*
   - React SPA at /*
   - File uploads with proper size limits
   - SSL/HTTPS configuration template

3. Laravel production configuration:
   - .env.production template
   - Optimize commands: config:cache, route:cache, view:cache
   - Queue worker setup (supervisor config)
   - Cron job for scheduler (deadline notifications)
   - Storage link setup
   - Migration and seeder commands

4. React build configuration:
   - Production build with Vite
   - Environment variables for API URL
   - Gzip compression

5. Backup script:
   - Daily database backup (mysqldump)
   - Files backup (storage directory)
   - Rotation: keep 30 days
   - Using spatie/laravel-backup

6. Create README.md with:
   - System requirements
   - Installation steps (dev + production)
   - Environment variables documentation
   - Common commands
   - Troubleshooting guide

7. Create deploy.sh script for automated deployment:
   - Pull latest code
   - Install dependencies
   - Run migrations
   - Build frontend
   - Clear caches
   - Restart workers
```

**Expected Output:** Complete deployment configuration and scripts.
