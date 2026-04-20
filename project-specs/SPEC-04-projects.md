# SPEC-04: Project Management Module

## المرحلة: الوحدات الأساسية + المتقدمة (Phase 2 & 3)
## الدور المسؤول: Project Manager / Super Admin / Admin
## المدة المتوقعة: 2.5 أسابيع

---

## Task 04-01: Project CRUD Backend

**Prompt:**
```
Create the Project Management backend for Rigid ERP:

1. ProjectController with full CRUD:
   - GET /api/projects - list projects with pagination, search (by name, code), filters:
     * client_id - filter by client
     * service_id - filter by service type
     * status - filter by status (submitted, in_progress, under_review, completed, on_hold)
     * priority - filter by priority level
     * engineer_id - filter projects assigned to specific engineer
     * year - filter by year
     * month - filter by month
     Include: client name, service name, assigned engineers count, total hours logged
   - POST /api/projects - create project
   - GET /api/projects/{id} - show project with client, service, engineers, timesheet entries summary
   - PUT /api/projects/{id} - update project
   - DELETE /api/projects/{id} - soft delete (only if no timesheet entries)

2. Additional endpoints:
   - POST /api/projects/{id}/assign-engineers - assign engineers with roles {engineers: [{employee_id, role}]}
   - DELETE /api/projects/{id}/remove-engineer/{employeeId} - remove engineer from project
   - PUT /api/projects/{id}/status - update status only (quick status change)
   - GET /api/projects/{id}/timeline - get project timeline data for Gantt chart
   - GET /api/projects/gantt - get all active projects with dates for Gantt chart view
   - GET /api/projects/summary - summary stats: by status count, by service count, by client count
   - GET /api/projects/export - export projects list to Excel with filters

3. Create StoreProjectRequest:
   - client_id: required, exists:clients,id
   - service_id: required, exists:services,id
   - project_name: required, string, max:255
   - project_code: nullable, string, unique
   - status: required, in:submitted,in_progress,under_review,completed,on_hold
   - priority: nullable, integer, min:1, max:10
   - revision_number: nullable, string
   - submission_date: nullable, date
   - start_date: nullable, date
   - end_date: nullable, date, after_or_equal:start_date
   - estimated_hours: nullable, integer
   - num_weeks: nullable, integer
   - num_engineers: nullable, integer
   - notes: nullable, text

4. Create ProjectResource with:
   - Conditional loading of relationships
   - Computed: total_logged_hours, completion_percentage, is_overdue
   - Nested client and service info

5. Create ProjectService:
   - createProject()
   - assignEngineers()
   - updateStatus() - with notification to assigned engineers
   - getGanttData()
   - exportToExcel()

6. ProjectPolicy: 
   - super_admin, admin, project_manager: full CRUD
   - engineer: view assigned projects only
   - accountant: view only
```

**Expected Output:** Complete Project CRUD with assignment and export.

---

## Task 04-02: Project List Page (Frontend)

**Prompt:**
```
Create the Projects List page for Rigid ERP frontend:

1. Page at /projects with:
   - Header: "المشاريع / Projects" with "New Project" button
   - Stats bar showing: Total Projects, Active, Completed, On Hold (colored cards)
   - Advanced filters row:
     * Client dropdown (searchable)
     * Service Type dropdown
     * Status dropdown (multi-select)
     * Priority range
     * Date range (start date)
   - View toggle: Table View / Kanban View / Gantt View
   
   Table View:
   - Columns: Project Code, Project Name, Client, Service, Status (colored badge), Priority, Engineers, Hours Logged, Submission Date, Actions
   - Sortable columns
   - Row click → navigate to detail
   - Bulk actions: change status, export selected
   
   Kanban View:
   - Columns by status: Submitted → In Progress → Under Review → Completed
   - Project cards showing: name, client, priority badge, engineers avatars
   - Drag-and-drop between columns to change status (with confirmation)
   
2. Pagination for table view
3. Search by project name or code
4. Export button (downloads Excel)
```

**Expected Output:** Projects list with table and kanban views.

---

## Task 04-03: Project Gantt Chart View (Frontend)

**Prompt:**
```
Create a Gantt Chart view for projects in Rigid ERP:

1. Component at /projects?view=gantt:
   - Timeline header showing months/weeks
   - Each row is a project with:
     * Project name (left side, fixed)
     * Horizontal bar from start_date to end_date
     * Bar colored by status (blue=in_progress, yellow=under_review, green=completed, gray=on_hold)
     * Priority indicator
   - Scrollable timeline
   - Today marker (vertical red line)
   - Group by: Client or Service Type (toggle)
   - Zoom: Month view / Week view
   - Click on bar → navigate to project detail
   
2. Use a library like @nivo/gantt or build custom with SVG/div
3. Filter by client, service, status (same filters as list)
4. This replaces their need for Wrike dashboards

Fetch data from GET /api/projects/gantt endpoint.
```

**Expected Output:** Interactive Gantt chart component for projects.

---

## Task 04-04: Project Form Page (Frontend)

**Prompt:**
```
Create the Project Create/Edit form for Rigid ERP:

1. Page at /projects/new and /projects/:id/edit:
   
   Section 1 - "بيانات المشروع / Project Details":
   - Project Name - required text
   - Project Code - text (auto-suggest format: YY-CODE-XX)
   - Client - searchable dropdown (from /api/clients)
   - Service Type - dropdown (from /api/services)
   - Status - dropdown
   - Priority - number input (1-10) with visual indicator
   - Revision Number - text
   
   Section 2 - "المواعيد / Dates":
   - Submission Date - date picker
   - Start Date - date picker
   - End Date - date picker (must be after start)
   - Estimated Hours - number
   - Number of Weeks - number (auto-calculate from dates)
   
   Section 3 - "المهندسين / Engineers" (edit mode only):
   - Multi-select to add engineers
   - Each selected engineer shows: name, role dropdown (Lead/Member)
   - Remove button for each
   - Number of Engineers auto-updates
   
   Section 4 - "ملاحظات / Notes":
   - Rich text area for notes

2. Validation with zod
3. On create: navigate to project detail after save
4. On edit: stay on page with success message
```

**Expected Output:** Project create/edit form with engineer assignment.

---

## Task 04-05: Project Detail Page (Frontend)

**Prompt:**
```
Create the Project Detail page for Rigid ERP:

1. Page at /projects/:id:

   Header Card:
   - Project name + code
   - Client name (linked)
   - Service type badge
   - Status badge (with dropdown to change status quickly)
   - Priority indicator
   - Action buttons: Edit, Assign Engineers, Delete
   
   Stats Row (4 cards):
   - Total Hours Logged
   - Overtime Hours
   - Number of Engineers
   - Days Remaining (if end_date set)
   
   Tab 1 - "التفاصيل / Details":
   - All project info in organized grid
   - Revision history if applicable
   - Dates timeline visualization
   
   Tab 2 - "المهندسين / Engineers":
   - Table: Engineer Name, Role (Lead/Member), Assigned Date, Hours Logged on this project
   - Add/Remove engineer buttons
   
   Tab 3 - "ساعات العمل / Time Entries":
   - Table of all time entries on this project: Date, Engineer, Hours, Overtime, Notes
   - Filter by engineer, date range
   - Total hours summary at bottom
   - Chart: hours per engineer (pie chart), hours per week (bar chart)
   
   Tab 4 - "المستندات / Documents":
   - Upload/view project documents
   - Categorized list
   
   Tab 5 - "النشاط / Activity Log":
   - Timeline of status changes, engineer assignments, updates

2. Breadcrumb: Dashboard > Projects > [Project Name]
3. Loading states for each tab
```

**Expected Output:** Comprehensive project detail page.
