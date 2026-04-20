# SPEC-08: Document Management & Notifications Module

## المرحلة: التقارير والتكامل (Phase 4)
## الدور المسؤول: All Roles
## المدة المتوقعة: 1.5 أسبوع

---

## Task 08-01: Document Management Backend

**Prompt:**
```
Create the Document Management backend for Rigid ERP:

1. DocumentController:
   - GET /api/documents - list documents with filters: category, documentable_type (project/employee/client), search by title, date range. Paginated.
   - POST /api/documents - upload document with:
     * file: required, max:20MB, mimes:pdf,doc,docx,xls,xlsx,jpg,png,dwg,zip
     * title: required, string
     * category: required, in:contract,report,drawing,correspondence,invoice,other
     * documentable_type: required, in:project,employee,client
     * documentable_id: required, exists based on type
   - GET /api/documents/{id} - show document details
   - GET /api/documents/{id}/download - download file
   - DELETE /api/documents/{id} - soft delete (admin only)

2. Polymorphic relationship endpoints:
   - GET /api/projects/{id}/documents - list project documents
   - GET /api/employees/{id}/documents - list employee documents
   - GET /api/clients/{id}/documents - list client documents
   - POST /api/projects/{id}/documents - upload to project
   - POST /api/employees/{id}/documents - upload to employee
   - POST /api/clients/{id}/documents - upload to client

3. Storage:
   - Store files in storage/app/documents/{type}/{id}/
   - Generate unique filename to prevent conflicts
   - Store original filename in file_name column

4. DocumentService:
   - upload() - handle file upload, create record
   - getDownloadUrl() - generate temporary signed URL
   - deleteDocument() - soft delete + optionally remove file

5. Validation: file size, mime types, user permissions
```

**Expected Output:** Document management backend with file upload/download.

---

## Task 08-02: Document Management UI (Frontend)

**Prompt:**
```
Create the Documents page and upload components for Rigid ERP:

1. Documents Page (/documents):
   - Header: "المستندات / Documents" with "Upload Document" button
   - Filters: Category dropdown, Type dropdown (Project/Employee/Client), Search, Date range
   - Table: Title, Category (badge), Related To (Project/Employee/Client name, linked), Uploaded By, Date, Size, Actions (Download, Delete)
   - Grid/List view toggle
   - Pagination

2. Upload Document Modal:
   - Drag & drop zone + file browser button
   - Title input (auto-filled from filename)
   - Category dropdown
   - Link to: Radio (Project/Employee/Client) → searchable dropdown for selection
   - Upload progress bar
   - Multiple file upload support

3. Document Viewer Component (reusable):
   - Used in Project Detail, Employee Profile, Client Detail tabs
   - Shows documents filtered by the entity
   - Upload button contextual to the entity
   - Category filter
   - Download/Delete actions
   - File type icons (PDF, Excel, Word, Image, etc.)

4. Preview: images show thumbnail, PDFs show first page if possible
5. Max file size: 20MB with client-side validation
```

**Expected Output:** Document management pages and reusable components.

---

## Task 08-03: Notifications Backend

**Prompt:**
```
Create the Notifications system backend for Rigid ERP:

1. NotificationController:
   - GET /api/notifications - list user's notifications, paginated, newest first
   - GET /api/notifications/unread-count - return count of unread notifications
   - PUT /api/notifications/{id}/read - mark as read
   - POST /api/notifications/mark-all-read - mark all as read
   - DELETE /api/notifications/{id} - delete notification

2. NotificationService:
   - send(user_id, title, body, type, data) - create notification
   - sendToRole(role, title, body, type, data) - send to all users with a role
   - sendToProjectTeam(project_id, title, body, type, data) - send to all engineers on a project

3. Notification types and triggers:
   - 'project_assigned' - when engineer assigned to project → notify engineer
   - 'project_status_changed' - when project status changes → notify team
   - 'timesheet_submitted' - when timesheet submitted → notify managers
   - 'timesheet_approved' - when timesheet approved → notify employee
   - 'timesheet_rejected' - when timesheet rejected → notify employee
   - 'payroll_generated' - when payroll generated → notify accountants
   - 'document_uploaded' - when document uploaded to project → notify team
   - 'deadline_approaching' - daily check for projects ending in 7 days → notify team

4. Use Laravel Events and Listeners:
   - ProjectAssigned event → SendProjectNotification listener
   - TimeSheetStatusChanged event → SendTimeSheetNotification listener
   - etc.

5. Optional: Email notification (configurable per user, per type)
6. Create artisan command for deadline reminders: php artisan notify:deadlines (run daily via cron)
```

**Expected Output:** Notification system with events and listeners.

---

## Task 08-04: Notifications UI (Frontend)

**Prompt:**
```
Create the Notifications UI for Rigid ERP:

1. Notification Bell (in Header):
   - Bell icon with unread count badge (red circle with number)
   - Click → dropdown panel showing latest 10 notifications
   - Each notification: icon (by type), title, time ago, read/unread indicator
   - Click notification → navigate to relevant page (project, timesheet, etc.)
   - "Mark all as read" link at top
   - "View All" link at bottom → full notifications page

2. Notifications Page (/notifications):
   - Full list of all notifications, paginated
   - Filter: All / Unread / By type
   - Each notification card: icon, title, body, timestamp, action link
   - Swipe to dismiss on mobile
   - Mark as read on click

3. Poll for new notifications every 60 seconds (or use WebSocket if available)
4. Browser notification permission request (optional)
5. Sound/visual flash for new notifications

Types with icons:
- project_assigned → folder icon (blue)
- project_status_changed → refresh icon (orange)
- timesheet_submitted → clock icon (blue)
- timesheet_approved → check icon (green)
- timesheet_rejected → x icon (red)
- payroll_generated → dollar icon (green)
- document_uploaded → file icon (purple)
- deadline_approaching → alert icon (yellow)
```

**Expected Output:** Notification bell dropdown and full notifications page.
