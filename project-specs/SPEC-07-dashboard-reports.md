# SPEC-07: Dashboard & Reports Module

## المرحلة: التقارير والتكامل (Phase 4)
## الدور المسؤول: All Roles (مع اختلاف البيانات حسب الصلاحيات)
## المدة المتوقعة: 2 أسابيع

---

## Task 07-01: Dashboard Backend

**Prompt:**
```
Create the Dashboard API backend for Rigid ERP:

1. DashboardController:
   - GET /api/dashboard/overview - returns:
     * total_employees (active)
     * total_clients (active)
     * total_projects (active)
     * total_hours_this_month
     * total_overtime_this_month
     * pending_timesheets_count
     * pending_payroll_count
     * projects_by_status: {submitted: X, in_progress: X, under_review: X, completed: X}
     
   - GET /api/dashboard/client-hours?year= - returns:
     * Array of {client_name, total_hours} sorted descending
     * For bar chart (matching their Client vs No. of Hours)
     
   - GET /api/dashboard/monthly-trends?year= - returns:
     * Array of {month, total_hours, total_overtime, total_projects, total_employees_active}
     * For line/area chart showing monthly trends
     
   - GET /api/dashboard/service-distribution?month=&year= - returns:
     * Array of {service_name, total_hours, project_count}
     * For pie/donut chart
     
   - GET /api/dashboard/top-engineers?month=&year=&limit=10 - returns:
     * Array of {employee_name, total_hours, total_overtime, projects_count}
     * Sorted by total hours
     
   - GET /api/dashboard/project-status-timeline?months=6 - returns:
     * Array of {month, submitted, in_progress, under_review, completed}
     * For stacked bar chart showing project flow
     
   - GET /api/dashboard/recent-activity?limit=20 - returns:
     * Recent actions: new projects, status changes, timesheet submissions, approvals
     * Each with: type, description, user, timestamp

2. For engineers: dashboard shows only their own data (my projects, my hours, my timesheets)
3. Cache dashboard queries for 5 minutes (using Laravel Cache)
4. All queries should be optimized with proper indexes and aggregations
```

**Expected Output:** Dashboard API with all chart/widget data endpoints.

---

## Task 07-02: Main Dashboard Page (Frontend)

**Prompt:**
```
Create the main Dashboard page for Rigid ERP:

1. Page at /dashboard (home page after login):

   Row 1 - Quick Stats (4-6 cards):
   - Active Projects (icon: folder, color: blue)
   - Active Employees (icon: users, color: green)
   - Hours This Month (icon: clock, color: purple)
   - Overtime This Month (icon: alert-clock, color: orange)
   - Pending Approvals (icon: check-circle, color: yellow) - managers only
   - Active Clients (icon: building, color: teal)

   Row 2 - Charts (2 columns):
   Left: "ساعات العمل حسب العميل / Client Hours" 
   - Horizontal bar chart (matching their Excel Client tab chart)
   - Show top 10 clients by hours
   - Year filter dropdown
   
   Right: "توزيع الخدمات / Service Distribution"
   - Donut/Pie chart showing hours per service type
   - Month/Year filter
   - Legend with percentages

   Row 3 - Charts (2 columns):
   Left: "الاتجاه الشهري / Monthly Trend"
   - Line chart: total hours and overtime per month for the year
   - Dual Y-axis if needed
   
   Right: "حالة المشاريع / Project Status"
   - Stacked bar chart showing project status distribution per month
   - Color coded by status

   Row 4 (full width):
   Left (60%): "أحدث النشاطات / Recent Activity"
   - Activity feed showing latest actions with icons, descriptions, timestamps
   - "View All" link
   
   Right (40%): "أعلى المهندسين / Top Engineers"
   - Mini leaderboard: engineer name, hours, projects
   - This month

2. All charts using Recharts library
3. Each chart card has: title, filter dropdowns, full-screen expand button
4. Responsive: stack charts on mobile
5. Loading skeletons for each section independently
6. Auto-refresh every 5 minutes
7. For engineers: show personalized dashboard with their own stats
```

**Expected Output:** Rich dashboard page with multiple charts and widgets.

---

## Task 07-03: Reports Page (Frontend)

**Prompt:**
```
Create a Reports page for Rigid ERP:

1. Page at /reports:

   Report Types (cards/tiles):
   
   a) "تقرير ساعات العمل الشهري / Monthly Hours Report":
   - Select: Month, Year
   - Output: Summary matching their Excel Time Sheet Summary
   - Export: Excel, PDF
   
   b) "تقرير المشاريع / Projects Report":
   - Select: Date range, Client (optional), Service (optional), Status (optional)
   - Output: Table of projects with hours, engineers, status
   - Export: Excel, PDF
   
   c) "تقرير العملاء / Clients Report":
   - Select: Year
   - Output: Client hours summary with charts
   - Export: Excel, PDF
   
   d) "تقرير الموظفين / Employees Report":
   - Select: Month/Year range, Employee (optional)
   - Output: Employee hours, projects, overtime summary
   - Export: Excel, PDF
   
   e) "تقرير المرتبات / Payroll Report":
   - Select: Month, Year
   - Output: Payroll summary for all employees
   - Export: Excel, PDF
   
   f) "تقرير مقارنة شهري / Monthly Comparison":
   - Select: Two months/years to compare
   - Output: Side-by-side comparison of hours, projects, engineers
   - Visual: comparison bar charts

2. Each report card shows:
   - Report name (AR + EN)
   - Brief description
   - Icon
   - "Generate" button → opens report with filters
   
3. Report viewer:
   - Shows generated report in a table
   - Export buttons (Excel, PDF)
   - Print button
   - Filter controls at top
   
4. Saved reports: ability to bookmark frequently used filter combinations
```

**Expected Output:** Reports hub page with multiple report types.
