# SPEC-03: Service Description Management Module

## المرحلة: الوحدات الأساسية (Phase 2)
## الدور المسؤول: Super Admin / Admin
## المدة المتوقعة: 3 أيام

---

## Task 03-01: Service CRUD Backend

**Prompt:**
```
Create the Service Management backend for Rigid ERP:

1. ServiceController:
   - GET /api/services - list all services (no pagination needed, simple list), with project count
   - POST /api/services - create service (admin only)
   - PUT /api/services/{id} - update service
   - DELETE /api/services/{id} - soft delete (only if no projects linked)
   - PUT /api/services/reorder - update sort_order for all services (accepts array of {id, sort_order})

2. Create StoreServiceRequest:
   - name: required, string, max:255, unique
   - name_ar: nullable, string
   - description: nullable, string
   - is_active: boolean, default true

3. Create ServiceResource
4. Services are pre-seeded (from SPEC-00). This module allows adding/managing them.
```

**Expected Output:** Simple Service CRUD backend.

---

## Task 03-02: Service Management Page (Frontend)

**Prompt:**
```
Create the Services management page for Rigid ERP frontend:

1. Page at /services (settings sub-page):
   - Header: "أنواع الخدمات / Service Types" with "Add Service" button
   - Simple table: Name, Arabic Name, Projects Count, Status (toggle), Actions (Edit, Delete)
   - Drag-and-drop reordering of rows (optional, use sort_order)
   - Inline edit option (click name to edit in place) OR edit modal
   - Add service modal: Name, Arabic Name, Description
   - Delete confirmation (disabled if projects exist, show count)
   - This is a simple settings page, keep it clean and minimal

2. No pagination needed (services list is small, ~15 items)
3. Toggle switch for is_active status with optimistic update
```

**Expected Output:** Services settings page.
