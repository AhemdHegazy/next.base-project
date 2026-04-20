# SPEC-06: Payroll / Salary Management Module

## المرحلة: الوحدات المتقدمة (Phase 3)
## الدور المسؤول: Admin (HR) / Accountant / Super Admin
## المدة المتوقعة: 1.5 أسبوع

---

## Task 06-01: Payroll Backend

**Prompt:**
```
Create the Payroll Management backend for Rigid ERP:

1. PayrollController:
   - GET /api/payroll - list salary slips with filters: employee_id, month, year, status. Include employee name.
   - POST /api/payroll/generate - generate salary slips for all active employees for a given month/year:
     * Pull basic_salary from employee
     * Calculate overtime from approved timesheets
     * Apply allowances and deductions
     * Create SalarySlip records
     * Return list of generated slips
   - GET /api/payroll/{id} - show salary slip detail
   - PUT /api/payroll/{id} - update allowances/deductions (before approval only)
   - POST /api/payroll/{id}/approve - approve salary slip
   - POST /api/payroll/approve-all - approve all slips for a month

2. Export endpoints:
   - GET /api/payroll/{id}/export - export single salary slip to PDF (matching their individual Excel format like AUGUST-AHMED ESSAM.xls)
   - GET /api/payroll/export-all?month=&year= - export all slips as zip of PDFs
   - GET /api/payroll/bulk-transfer?month=&year= - generate bank bulk transfer file (matching their "Bulk transfers Template -Rigid -AlBaraka" format)
   - GET /api/payroll/summary?month=&year= - export monthly payroll summary Excel

3. Create PayrollService:
   - generateMonthlyPayroll(month, year):
     * Check if approved timesheets exist for the month
     * For each active employee:
       - Get basic_salary
       - Get total overtime hours from approved timesheet
       - Calculate overtime_amount (overtime_hours * hourly_rate * 1.5)
       - hourly_rate = basic_salary / (22 days * 8 hours)
       - Create SalarySlip with draft status
     * Return summary
   - updateSlipAdjustments(id, allowances, deductions)
   - approveSlip(id)
   - generatePDF(id) - formatted salary slip PDF
   - generateBulkTransfer(month, year) - Excel with columns: Employee Name, Bank Account, Amount

4. Validation:
   - Cannot generate if already generated for that month (show warning, allow regenerate)
   - Cannot approve if timesheet not approved
   - Cannot modify approved slips

5. SalarySlip allowances/deductions JSON structure:
   {
     "allowances": [
       {"name": "Transportation", "amount": 500},
       {"name": "Housing", "amount": 1000}
     ],
     "deductions": [
       {"name": "Insurance", "amount": 200},
       {"name": "Tax", "amount": 300}
     ]
   }
```

**Expected Output:** Complete payroll backend with generation and export.

---

## Task 06-02: Payroll List Page (Frontend)

**Prompt:**
```
Create the Payroll management page for Rigid ERP:

1. Page at /payroll:
   
   Header:
   - "المرتبات / Payroll"
   - Month/Year picker
   - "Generate Payroll" button (creates slips for selected month)
   - "Export" dropdown: Summary Excel, Bulk Transfer, All PDFs

   Stats Cards:
   - Total Employees
   - Total Basic Salaries
   - Total Overtime
   - Total Net Salaries
   - Pending Approval Count

   Table:
   - Columns: Employee Name, Employee Code, Basic Salary, Overtime Hours, Overtime Amount, Allowances Total, Deductions Total, Net Salary, Status, Actions
   - Status badges: Draft (gray), Approved (green), Paid (blue)
   - Actions: View Details, Edit Adjustments (if draft), Approve, Download PDF
   - Select all checkbox for bulk approve
   - Grand total row at bottom

   Workflow:
   1. Select month → Click "Generate Payroll"
   2. Review generated slips
   3. Edit adjustments for individual employees if needed
   4. Approve individually or bulk approve
   5. Export for payment

2. Generate Payroll confirmation dialog:
   - Show: Month, Year, Number of active employees, Warning if already generated
   - "Generate" and "Cancel" buttons
   - Progress indicator during generation

3. Toast notifications for each action
```

**Expected Output:** Payroll list page with generation workflow.

---

## Task 06-03: Salary Slip Detail & Edit (Frontend)

**Prompt:**
```
Create the Salary Slip detail and edit page for Rigid ERP:

1. Page at /payroll/:id:

   Header:
   - Employee name + code
   - Month/Year
   - Status badge
   - Actions: Approve, Download PDF, Edit (if draft)

   Salary Breakdown Card:
   - Basic Salary: EGP XXX
   - Overtime: XX hours × EGP XX/hr × 1.5 = EGP XXX
   - Separator line
   - Allowances (list each with amount):
     * Transportation: EGP XXX
     * Housing: EGP XXX
     * [Add new allowance button]
   - Total Allowances: EGP XXX
   - Separator line
   - Deductions (list each with amount):
     * Insurance: EGP XXX
     * Tax: EGP XXX
     * [Add new deduction button]
   - Total Deductions: EGP XXX
   - Separator double line
   - **Net Salary: EGP XXX** (bold, large)

   Edit Mode (when draft):
   - Allowances: editable list, add/remove items, each with name and amount
   - Deductions: editable list, add/remove items
   - Save button
   - Net salary recalculates live as you edit

   Overtime Detail Section:
   - Table showing hours from timesheet: Project Name, Hours, Overtime Hours
   - Link to timesheet

2. PDF preview / download button
3. Print-friendly layout
4. Format all money values with commas and "EGP" prefix
```

**Expected Output:** Salary slip detail page with edit capability.
