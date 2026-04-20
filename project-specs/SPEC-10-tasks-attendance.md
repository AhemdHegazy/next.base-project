# SPEC-10: Task Management & Attendance Modules (من Part-2)

## المرحلة: الوحدات المتقدمة (Phase 3 - إضافة)
## المدة المتوقعة: 2 أسبوع

> **ملاحظة**: هذه الوحدات تم استخلاصها من Part-2 من الاجتماع حيث عرض العميل نظام مرجعي
> موجود على optimize-design.net/timetest/ يريد وظائف مشابهة له.

---

## Task 10-01: Task Management Backend

**Prompt:**
```
Create a Task Management module backend for Rigid ERP. This is based on a reference system the client showed (optimize-design.net work hours tracking).

1. Database Migrations:

   tasks table:
   - id, project_id (FK), task_code (unique, format: A-PC06-0010), title, description
   - task_type (enum: FD, BD, MEP, SD, other) — FD=Foundation Design, BD=Building Design, MEP=Mechanical/Electrical/Plumbing, SD=Steel Design
   - status (enum: pipeline, pending, in_progress, under_review, completed, rejected)
   - created_by (FK users), assigned_to (FK employees nullable), assigned_by (FK users nullable)
   - priority (integer 1-5), due_date, completed_at
   - rejection_reason (text nullable), review_comment (text nullable)
   - timestamps, soft_deletes

   task_comments table:
   - id, task_id (FK), user_id (FK), comment (text), timestamps

2. TaskController:
   - GET /api/tasks - list tasks with filters: project_id, status, task_type, assigned_to, created_by, date_range. Paginated. Include project name, assignee name.
   - POST /api/tasks - create task (auto-generate task_code based on project code)
   - GET /api/tasks/{id} - show task with project, assignee, comments, time entries
   - PUT /api/tasks/{id} - update task
   - DELETE /api/tasks/{id} - soft delete
   - PUT /api/tasks/{id}/assign - assign to engineer {assigned_to, assigned_by}
   - PUT /api/tasks/{id}/status - change status (with validation of allowed transitions)
   - POST /api/tasks/{id}/comments - add comment
   - GET /api/tasks/stats - returns: {pipeline_count, pending_count, rejected_count, completed_count, total_entries, total_hours}

3. Task Status Workflow:
   pipeline → pending → in_progress → under_review → completed
                                    → under_review → rejected → in_progress (re-work)

4. Task code auto-generation:
   - Format: {ProjectCode}-{Sequential4digits}
   - Example: If project code is "A-PC06", tasks are A-PC06-0001, A-PC06-0002, etc.

5. Link tasks to time_sheet_entries:
   - Add task_id (FK nullable) to time_sheet_entries table migration
   - When logging hours, optionally link to a specific task

6. Notifications:
   - TaskAssigned → notify assigned engineer
   - TaskStatusChanged → notify creator and assignee
   - TaskRejected → notify creator with reason

7. StoreTaskRequest validation:
   - project_id: required, exists
   - title: required, string, max:255
   - task_type: required, in:FD,BD,MEP,SD,other
   - assigned_to: nullable, exists:employees,id
   - priority: nullable, integer, min:1, max:5
   - due_date: nullable, date, after:today
```

**Expected Output:** Complete task management backend with workflow.

---

## Task 10-02: Tasks Dashboard Page (Frontend)

**Prompt:**
```
Create the Tasks Dashboard page for Rigid ERP (based on the reference system at optimize-design.net):

1. Page at /tasks with:

   Header:
   - "لوحة المهام / Tasks Dashboard"
   - "Create Task" button
   - "Export to Excel" button

   Stats Cards Row (5 cards, matching reference system):
   - Tasks in Pipeline (blue)
   - Pending (orange)
   - Rejected (red)
   - Recorded Entries (gray)
   - Total Hours (green)

   Task Checker Section:
   - Title: "Task Checker (Tasks under review)"
   - Filters: Project dropdown, Status dropdown
   - Table: #, Project, Task Name/Code, Status (badge), Created By, Assigned To, Assigned By, Actions
   - Status badges: pipeline (gray), pending (yellow), in_progress (blue), under_review (orange), completed (green), rejected (red)
   - Click row → task detail
   - Quick action: Approve (→ completed) or Reject (→ rejected with reason modal)

   Below - All Tasks Table:
   - Full table with all tasks, paginated
   - Filters: Project, Status, Task Type, Assigned Engineer, Date range
   - Sortable columns
   - Bulk actions: assign, change status

2. Kanban view option:
   - Columns: Pipeline | Pending | In Progress | Under Review | Completed
   - Drag and drop cards between columns
   - Each card: Task code, title, project, assignee, priority indicator

3. Use React Query for data fetching
4. Real-time stats update on actions
```

**Expected Output:** Tasks dashboard matching reference system layout.

---

## Task 10-03: Task Create/Detail Pages (Frontend)

**Prompt:**
```
Create Task create and detail pages for Rigid ERP:

1. Create Task Modal/Page:
   - Project dropdown (required)
   - Task Code (auto-generated, shown as readonly preview)
   - Title (required)
   - Description (textarea)
   - Task Type dropdown: FD, BD, MEP, SD, Other
   - Priority (1-5 stars or number)
   - Assign To (engineer dropdown, optional)
   - Due Date (date picker, optional)
   - Create button

2. Task Detail Page (/tasks/:id):
   
   Header:
   - Task Code + Title
   - Project name (linked)
   - Status badge with dropdown to change
   - Priority indicator
   - Action buttons: Edit, Assign, Approve, Reject
   
   Info Section:
   - Task type, Created by, Created at
   - Assigned to, Assigned by, Assigned at
   - Due date, Completed at
   - Description
   
   If rejected: Show rejection reason in red banner
   
   Time Entries Section:
   - Table: Date, Engineer, Hours, Notes
   - Total hours on this task
   
   Comments Section:
   - Timeline of comments
   - Add comment form (textarea + submit)
   - Each comment: user avatar, name, timestamp, text
   
   Activity Log:
   - Timeline: status changes, assignments, comments

3. Assign Modal:
   - Engineer dropdown (searchable)
   - Note/message field
   - Assign button → sends notification

4. Reject Modal:
   - Rejection reason textarea (required)
   - Reject button → status to rejected, notify creator
```

**Expected Output:** Task creation and detail pages.

---

## Task 10-04: Attendance Module Backend

**Prompt:**
```
Create an Attendance tracking module backend for Rigid ERP:

1. Database Migration:

   attendances table:
   - id, employee_id (FK), date (date), 
   - check_in (time nullable), check_out (time nullable)
   - status (enum: present, absent, late, half_day, leave, holiday)
   - total_hours (decimal 4,2, computed)
   - notes, approved_by (FK users nullable)
   - timestamps

   leaves table:
   - id, employee_id (FK), leave_type (enum: annual, sick, personal, unpaid)
   - start_date, end_date, days_count
   - reason, status (enum: pending, approved, rejected)
   - approved_by (FK users nullable), approved_at
   - timestamps

2. AttendanceController:
   - GET /api/attendance - list with filters: employee_id, date_range, status. Paginated.
   - POST /api/attendance - record attendance (check_in/check_out)
   - PUT /api/attendance/{id} - update record
   - GET /api/attendance/today - today's attendance for all employees
   - GET /api/attendance/summary?employee_id=&month=&year= - monthly summary: present days, absent, late, leaves, total hours
   - POST /api/attendance/bulk - bulk record for multiple employees
   - GET /api/attendance/report?month=&year= - full attendance report for all employees

3. LeaveController:
   - GET /api/leaves - list leave requests
   - POST /api/leaves - submit leave request (by employee)
   - PUT /api/leaves/{id}/approve - approve leave
   - PUT /api/leaves/{id}/reject - reject leave

4. AttendanceService:
   - recordCheckIn(employee_id)
   - recordCheckOut(employee_id) → auto-calculate total_hours
   - getMonthlyReport(month, year) → per-employee stats
   - linkAttendanceToTimesheet() → cross-reference attendance with time sheet entries

5. Business Rules:
   - Standard work hours: 8.5 per day (configurable in settings)
   - Late if check_in after 9:00 AM (configurable)
   - Cannot check out before check in
   - Auto-mark absent if no check_in by end of day (via scheduled command)
```

**Expected Output:** Attendance and leave management backend.

---

## Task 10-05: Attendance Pages (Frontend)

**Prompt:**
```
Create the Attendance pages for Rigid ERP:

1. Today's Attendance Page (/attendance):
   - Header: "الحضور والانصراف / Attendance" with date
   - For HR/Admin: table of all employees today
     * Name, Check In, Check Out, Hours, Status (badge), Actions
     * Mark absent/present/late buttons
     * Bulk check-in for all present employees
   - For Engineers: personal check-in/check-out buttons
     * Big "Check In" button (green) → switches to "Check Out" (red) after check in
     * Today's status display
     * This week summary

2. Monthly Attendance Report (/attendance/report):
   - Month/Year picker
   - Calendar grid view: rows = employees, columns = days
     * Each cell: color coded (green=present, red=absent, yellow=late, blue=leave, gray=holiday)
     * Click cell to view/edit
   - Summary column: Present days, Absent, Late, Leaves, Total Hours
   - Export to Excel

3. Leave Management (/attendance/leaves):
   - For Engineers: 
     * "Request Leave" form: type, dates, reason
     * My leave history table
     * Leave balance display
   - For Managers/HR:
     * Pending leave requests table with Approve/Reject buttons
     * All leaves list with filters

4. Integration with TimeSheet:
   - Show warning if hours logged but no attendance record
   - Show warning if attendance present but no hours logged
```

**Expected Output:** Attendance pages with calendar view and leave management.

---

## Task 10-06: Digital Signature Component (Frontend)

**Prompt:**
```
Create a Digital Signature component for Rigid ERP (seen in the reference system's reports):

1. SignaturePad Component:
   - Canvas-based signature drawing area
   - "Clear" button to reset
   - "Save" button to capture as image
   - Touch support for mobile/tablet
   - Save as base64 PNG

2. Integration points:
   - Time sheet entry signature: engineer signs when submitting daily hours
   - Add signature_image column to time_sheet_entries (base64 text, nullable)
   - Show signature in reports (small image next to each entry row)

3. API update:
   - PUT /api/timesheets/{id}/entries/{entryId} - accept signature_image field
   - Include signature in report exports (Excel/PDF)

4. Use a library like react-signature-canvas
5. Keep signatures small (max 200x80 pixels) to save storage
```

**Expected Output:** Reusable signature component integrated with time sheets.
