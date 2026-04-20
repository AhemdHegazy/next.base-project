# SPEC-01: Employee Management Module

## المرحلة: الوحدات الأساسية (Phase 2)
## الدور المسؤول: Admin (HR) / Super Admin
## المدة المتوقعة: أسبوع ونصف

---

## Task 01-01: Employee CRUD Backend

**Prompt:**
```
Create the Employee Management backend for Rigid ERP:

1. EmployeeController with full CRUD:
   - GET /api/employees - list all employees with pagination, search (by name, code), filter (by department, status, contract_type), sort (by name, hire_date, department)
   - POST /api/employees - create employee, optionally create associated user account
   - GET /api/employees/{id} - show employee with user, projects, latest timesheet
   - PUT /api/employees/{id} - update employee data
   - DELETE /api/employees/{id} - soft delete employee

2. Additional endpoints:
   - GET /api/employees/{id}/projects - list employee's current and past projects
   - GET /api/employees/{id}/timesheets - list employee's timesheets with pagination
   - GET /api/employees/{id}/salary-history - list salary slips
   - POST /api/employees/{id}/create-account - create user account for employee
   - PUT /api/employees/{id}/toggle-status - activate/deactivate

3. Create StoreEmployeeRequest with validation:
   - employee_code: required, unique
   - full_name_en: required, string, max:255
   - full_name_ar: required, string, max:255
   - department: required, string
   - position: required, string
   - hire_date: required, date
   - basic_salary: required, integer, min:0
   - phone: nullable, string
   - national_id: nullable, unique
   - contract_type: required, in:full_time,part_time,contract

4. Create UpdateEmployeeRequest (similar, unique rules exclude current)

5. Create EmployeeResource and EmployeeCollection for API responses

6. Create EmployeeService class with business logic:
   - createEmployee()
   - updateEmployee()
   - createUserAccount() - creates user with 'engineer' role by default
   - getEmployeeProjects()
   - getEmployeeHoursSummary(month, year)

7. Add EmployeePolicy: only admin and super_admin can create/update/delete. Engineers can view their own profile.
```

**Expected Output:** Complete Employee CRUD backend with service layer and authorization.

---

## Task 01-02: Employee List Page (Frontend)

**Prompt:**
```
Create the Employees List page for Rigid ERP frontend:

1. Page at /employees with the following features:
   - Header: "الموظفين / Employees" with "Add Employee" button (visible to admin/super_admin only)
   - Search bar: search by name or employee code
   - Filters row: Department dropdown, Status dropdown (Active/Inactive), Contract Type dropdown
   - Data table using @tanstack/react-table with columns:
     * Employee Code
     * Full Name (Arabic + English)
     * Department
     * Position
     * Hire Date (formatted)
     * Status (badge: green for active, red for inactive)
     * Actions (View, Edit, Delete) - based on permissions
   - Pagination controls
   - Loading skeleton while fetching
   - Empty state when no employees found

2. Use React Query for data fetching with the endpoint GET /api/employees
3. Support sorting by clicking column headers
4. Responsive: on mobile, show cards instead of table
5. Delete confirmation modal with employee name

Style: Clean table with hover effects, consistent with the app theme.
```

**Expected Output:** Employees list page with filtering, sorting, pagination.

---

## Task 01-03: Employee Form Page (Frontend)

**Prompt:**
```
Create the Employee Create/Edit form page for Rigid ERP frontend:

1. Page at /employees/new and /employees/:id/edit
2. Form sections:
   
   Section 1 - "البيانات الأساسية / Basic Information":
   - Employee Code (auto-generated suggestion, editable)
   - Full Name (English) - required
   - Full Name (Arabic) - required
   - Department - dropdown (Engineering, Administration, Accounting, Management)
   - Position - text input
   - Contract Type - radio buttons (Full Time, Part Time, Contract)
   
   Section 2 - "بيانات التوظيف / Employment Details":
   - Hire Date - date picker
   - Basic Salary - number input (formatted with commas, in EGP)
   - Status - toggle (Active/Inactive)
   
   Section 3 - "بيانات الاتصال / Contact Information":
   - Phone - text input
   - Address - textarea
   - National ID - text input
   
   Section 4 - "حساب المستخدم / User Account" (optional):
   - Checkbox: "Create user account for this employee"
   - If checked: Email input, Role dropdown (engineer, project_manager, accountant, viewer)
   
3. Form validation with react-hook-form + zod
4. Submit button: "Save Employee" with loading state
5. Cancel button: navigate back to list
6. In edit mode: pre-fill all fields, show "Update Employee" button
7. Success toast notification on save
8. Error handling with field-level error messages

Style: Two-column layout on desktop, single column on mobile. Card-based sections.
```

**Expected Output:** Employee create/edit form with validation.

---

## Task 01-04: Employee Profile/Detail Page (Frontend)

**Prompt:**
```
Create the Employee Detail/Profile page for Rigid ERP frontend:

1. Page at /employees/:id with the following sections:

   Header Card:
   - Employee avatar placeholder (initials)
   - Full Name (AR + EN)
   - Position & Department
   - Status badge
   - Action buttons: Edit, Create Account (if no user), Deactivate
   
   Tab 1 - "المعلومات / Information":
   - Two-column grid showing all employee details
   - Employment info, contact info, salary info
   
   Tab 2 - "المشاريع / Projects":
   - Table of assigned projects with: Project Name, Client, Service, Role, Status
   - Link to project detail page
   
   Tab 3 - "ساعات العمل / Time Sheets":
   - Table of monthly timesheets: Month/Year, Total Hours, Overtime, Status
   - Link to timesheet detail
   - Mini chart showing hours trend over last 6 months
   
   Tab 4 - "المرتبات / Salary History":
   - Table of salary slips: Month/Year, Basic, Overtime, Deductions, Net
   - Download button for each slip
   
   Tab 5 - "المستندات / Documents":
   - List of uploaded documents with download links
   - Upload button for new documents

2. Use React Query to fetch employee data with relationships
3. Loading skeleton for the entire page
4. 404 handling if employee not found
5. Breadcrumb: Dashboard > Employees > [Employee Name]
```

**Expected Output:** Detailed employee profile page with tabs.
