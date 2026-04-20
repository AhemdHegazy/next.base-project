# SPEC-02: Client Management Module

## المرحلة: الوحدات الأساسية (Phase 2)
## الدور المسؤول: Admin / Project Manager / Super Admin
## المدة المتوقعة: أسبوع واحد

---

## Task 02-01: Client CRUD Backend

**Prompt:**
```
Create the Client Management backend for Rigid ERP:

1. ClientController with full CRUD:
   - GET /api/clients - list clients with pagination, search (by name), filter (by status, type), sort. Include project_count and total_hours as aggregated fields.
   - POST /api/clients - create client
   - GET /api/clients/{id} - show client with projects and hours summary
   - PUT /api/clients/{id} - update client
   - DELETE /api/clients/{id} - soft delete (only if no active projects)

2. Additional endpoints:
   - GET /api/clients/{id}/projects - paginated projects for this client with filters (status, service)
   - GET /api/clients/{id}/hours-summary - total hours grouped by service type and month
   - GET /api/clients/top - top 10 clients by total hours (for dashboard)

3. Create StoreClientRequest:
   - name: required, string, max:255, unique
   - name_ar: nullable, string
   - type: nullable, string
   - contact_person: nullable, string
   - phone: nullable, string
   - email: nullable, email
   - address: nullable, string
   - notes: nullable, text

4. Create ClientResource with conditional relationships loading
5. Create ClientService for business logic
6. Create ClientPolicy: admin, super_admin, project_manager can CRUD. Engineers can view only.

The clients to seed based on meeting data: TAP, AIDAU, ALDAU, CIB, Cocacola, Mars, Mogama Ashrya, Ray, LEO A DALY, Verde, Applied Arts, VERDE, DAD, MultiCare, Ezz Steel, Iconic, Saudi, MA Consultants, Customers (generic), Connect, Bani du Caire, Concreative, Nora, DLNG, Salah & Hegab, Rigid (internal), ECG, Mohamed Talaat Architects, AIDau.
```

**Expected Output:** Complete Client CRUD backend with seeder.

---

## Task 02-02: Client List & Detail Pages (Frontend)

**Prompt:**
```
Create the Clients pages for Rigid ERP frontend:

1. Clients List Page (/clients):
   - Header: "العملاء / Clients" with "Add Client" button
   - Search bar
   - Filter by status (Active/Inactive)
   - Table columns: Name, Name (AR), Contact Person, Phone, Projects Count, Total Hours, Status, Actions
   - Sortable columns
   - Pagination
   - Click row to navigate to detail

2. Client Form Modal (not a page - modal/drawer):
   - Fields: Name, Arabic Name, Type, Contact Person, Phone, Email, Address, Notes
   - Validation with zod
   - Used for both Create and Edit

3. Client Detail Page (/clients/:id):
   - Header card: Client name, type, contact info, stats (total projects, total hours, active projects)
   - Tab 1 "المشاريع / Projects": Table of all projects with status filter
   - Tab 2 "ساعات العمل / Hours Summary": 
     * Bar chart showing hours per service type (like the Client vs No. of Hours chart from their Excel)
     * Table breakdown by month
   - Tab 3 "المعلومات / Info": Full client details with edit button

4. Use React Query for all data fetching
5. Optimistic updates for status toggle
```

**Expected Output:** Client list page, form modal, and detail page.
