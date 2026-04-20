# SPEC-05: Time Sheet Management Module

## المرحلة: الوحدات المتقدمة (Phase 3)
## الدور المسؤول: Engineer (إدخال) / Project Manager (موافقة) / Admin (إدارة)
## المدة المتوقعة: 2 أسابيع

---

## Task 05-01: Time Sheet Backend

**Prompt:**
```
Create the Time Sheet Management backend for Rigid ERP:

1. TimeSheetController:
   - GET /api/timesheets - list timesheets with filters: employee_id, month, year, status. Include employee name, total_hours, total_overtime.
   - POST /api/timesheets - create new timesheet for employee+month+year (unique constraint)
   - GET /api/timesheets/{id} - show timesheet with all entries, grouped by project
   - PUT /api/timesheets/{id} - update timesheet status/notes
   - DELETE /api/timesheets/{id} - delete only if draft status

2. TimeSheetEntryController:
   - POST /api/timesheets/{id}/entries - add entry {project_id, date, hours, overtime_hours, notes}
   - PUT /api/timesheets/{timesheet}/entries/{entry} - update entry
   - DELETE /api/timesheets/{timesheet}/entries/{entry} - delete entry
   - POST /api/timesheets/{id}/entries/bulk - bulk create/update entries (for grid input)

3. TimeSheet workflow endpoints:
   - POST /api/timesheets/{id}/submit - change status to submitted (by engineer)
   - POST /api/timesheets/{id}/approve - approve timesheet (by manager/admin)
   - POST /api/timesheets/{id}/reject - reject with reason (by manager/admin)

4. Summary & Report endpoints:
   - GET /api/timesheets/summary - monthly summary matching their Excel "Time Sheet Summary" tab:
     Returns: [{year, month, client, service_description, project_name, project_code, total_hours, num_weeks, num_engineers, overtime, ...per employee hours}]
     Filters: month, year
   - GET /api/timesheets/employee-summary?employee_id=&year= - yearly summary for one employee
   - GET /api/timesheets/project-summary?project_id= - total hours per employee on a project
   - GET /api/timesheets/export?month=&year=&format=excel - export monthly summary to Excel matching their current format

5. Create TimeSheetService:
   - createOrGetTimeSheet(employee_id, month, year)
   - addEntry() - validate: no duplicate date+project, hours <= 24, date within month/year
   - bulkSaveEntries() - save grid data in one transaction
   - submitTimeSheet() - validate has entries, change status
   - approveTimeSheet() - recalculate totals, change status
   - rejectTimeSheet() - add reason, change status
   - generateMonthlySummary() - aggregate data matching Excel format
   - exportToExcel() - using Maatwebsite\Excel matching the "25-08-Time Sheets Summary" format

6. Validation rules:
   - Cannot add entries to approved/submitted timesheet
   - Date must be within the timesheet's month/year
   - Hours must be between 0 and 24
   - Project must exist and be active
   - One entry per employee per project per date

7. Events/Notifications:
   - TimeSheetSubmitted → notify managers
   - TimeSheetApproved → notify employee
   - TimeSheetRejected → notify employee with reason
```

**Expected Output:** Complete time sheet backend with workflow and export.

---

## Task 05-02: Time Sheet List Page (Frontend)

**Prompt:**
```
Create the Time Sheets List page for Rigid ERP:

1. Page at /timesheets with two views based on role:

   For Managers/Admin (overview):
   - Header: "ساعات العمل / Time Sheets"
   - Month/Year picker (default: current month)
   - Table: Employee Name, Month, Year, Total Hours, Overtime, Status (badge), Actions
   - Filter by status: All, Draft, Submitted (pending approval), Approved, Rejected
   - Quick action buttons: Approve, Reject (for submitted ones)
   - "Export Monthly Summary" button → downloads Excel
   - Stats cards: Total Employees, Submitted Count, Pending Approval, Approved

   For Engineers (personal):
   - Show only their own timesheets
   - List of months with status
   - "Create New Time Sheet" button (for current month if not exists)
   - Click to open timesheet entry page

2. Color coding for status:
   - Draft: gray
   - Submitted: blue
   - Approved: green
   - Rejected: red

3. Batch approve functionality: select multiple → approve all
```

**Expected Output:** Time sheet list page with role-based views.

---

## Task 05-03: Time Sheet Entry Page - Grid Input (Frontend)

**Prompt:**
```
Create the Time Sheet Entry page for Rigid ERP - this is the MOST CRITICAL page:

1. Page at /timesheets/:id/edit:

   Header:
   - Employee name
   - Month/Year
   - Status badge
   - Total Hours / Total Overtime display (auto-calculated)
   - Action buttons: Save Draft, Submit for Approval

   Grid Layout (matching their Excel format):
   - Rows: Each row is a project (from employee's assigned projects)
   - Columns: Project Name | Client | Service | Day 1 | Day 2 | ... | Day 30/31 | Total | OT Total
   - Each day cell is an editable number input (0-24)
   - Overtime row below each project row (or toggle to show OT)
   - Auto-sum per row (total hours for that project)
   - Auto-sum per column (total hours for that day)
   - Grand total at bottom right
   
   Features:
   - Tab navigation between cells
   - Auto-save draft every 30 seconds
   - Add project row: dropdown to select additional project
   - Remove empty project rows
   - Day headers show: day number + day name (Sat, Sun, Mon...)
   - Weekend days (Friday, Saturday) highlighted in different color
   - Cell validation: red border if > 24 hours in a day (across all projects)
   - Keyboard shortcuts: Enter = move down, Tab = move right
   
   Summary Section (below grid):
   - Per-project summary: Project Name, Total Hours, Total Overtime
   - Per-service summary: Service Type, Total Hours
   - Grand Total: XX hours + XX overtime
   
   Submit Flow:
   - "Save Draft" → saves without status change
   - "Submit" → confirmation dialog → changes status to submitted → disables editing
   
2. If timesheet is approved: show read-only view with all data
3. If timesheet is rejected: show rejection reason banner, allow editing and resubmit
4. Loading state: show grid skeleton
5. This grid should handle 30-40 project rows smoothly (virtualization if needed)

IMPORTANT: This page replaces their individual Excel files (like AUGUST-AHMED ESSAM.xls).
The grid input must feel as fast and natural as Excel.
```

**Expected Output:** Excel-like time sheet grid entry page.

---

## Task 05-04: Monthly Summary Report Page (Frontend)

**Prompt:**
```
Create the Time Sheet Monthly Summary page for Rigid ERP:

This page replicates their "25-08-Time Sheets Summary" Excel with its multiple tabs.

1. Page at /timesheets/summary:

   Header:
   - "التقرير الشهري / Monthly Summary"
   - Month/Year picker
   - Export to Excel button
   - Export to PDF button

   Tab 1 - "ملخص ساعات العمل / Time Sheet Summary" (matching their Excel tab):
   - Table columns: Year, Month, Client, Service Description, Project Name, Project Code, Total Hours, No. of Weeks, No. of Engineers, Overtime, [Employee Name columns with their hours]
   - Each row is a project for that month
   - Employee columns show hours each employee logged on that project
   - Grand total row at bottom
   - Sortable by any column

   Tab 2 - "الملخص / Summary" (matching their Summary tab):
   - Condensed view grouped by client and service
   - Shows: Client, Service, Project Name, Project Code, Hours, Weeks, Engineers, Overtime
   - Side panel: Service types list with monthly breakdown
   - Side panel: Clients list with counts

   Tab 3 - "المشاريع / Project" (matching their Project tab):
   - One row per project with total hours from all employees
   - Columns: Project, Client, Service, Hours, Engineers

   Tab 4 - "العملاء / Client" (matching their Client tab):
   - Bar chart: Client vs Total Hours (like their existing chart)
   - Table: Client, Sum of Hours, sorted descending
   - Grand total at bottom

2. All data from GET /api/timesheets/summary?month=&year=
3. Print-friendly layout
4. Loading states for each tab
```

**Expected Output:** Monthly summary report page matching Excel format.
