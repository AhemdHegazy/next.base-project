# CLAUDE.md - دليل تطوير نظام ريجيد ERP

## نظرة عامة على المشروع
ده **نظام ERP على الويب** لشركة **Rigid Engineering Consultants** - شركة استشارات هندسية متخصصة في التصميم الإنشائي والمعدني والتقارير الفنية والإشراف على المواقع.

## التقنيات
- **الباك إند**: Laravel 11+ (PHP 8.2+)
- **الفرونت إند**: React 18+ مع TypeScript
- **قاعدة البيانات**: MySQL 8.0+
- **الـ API**: RESTful (Laravel Sanctum)
- **الإستايل**: Tailwind CSS
- **الرسومات**: Recharts
- **إدارة الحالة**: Zustand
- **الجداول**: TanStack Table
- **الفورمز**: React Hook Form + Zod
- **تصدير إكسيل**: Maatwebsite/Laravel-Excel
- **تصدير PDF**: DomPDF

## هيكل المشروع

```
rigid-erp/
├── backend/                    # مشروع Laravel
│   ├── app/
│   │   ├── Http/Controllers/   # كل الكنترولرز
│   │   ├── Models/             # الموديلز
│   │   ├── Services/           # البيزنس لوجيك
│   │   ├── Exports/            # ملفات التصدير
│   │   └── Imports/            # ملفات الاستيراد
│   ├── database/migrations/    # الماجريشنز
│   ├── routes/api.php          # الـ API Routes
│   └── config/
├── frontend/                   # مشروع React
│   ├── src/
│   │   ├── components/         # الكومبوننتس
│   │   ├── pages/              # الصفحات
│   │   ├── hooks/              # الهوكس
│   │   ├── services/           # الـ API Client
│   │   ├── store/              # Zustand stores
│   │   ├── types/              # TypeScript interfaces
│   │   └── i18n/               # عربي وإنجليزي
│   └── public/
└── docs/                       # المستندات
```

## جداول قاعدة البيانات

### users (المستخدمين)
- id, name, email, password, role (super_admin/admin/project_manager/engineer/accountant/viewer), is_active, last_login_at

### employees (الموظفين)
- id, user_id, employee_code, full_name_ar, full_name_en, department, position, hire_date, basic_salary, phone, address, national_id, contract_type, status

### clients (العملاء)
- id, name, name_ar, type, contact_person, phone, email, address, notes, status

### services (الخدمات)
- id, name, name_ar, description, is_active, sort_order

### projects (المشاريع)
- id, client_id, service_id, project_name, project_code, project_type (C/T), status, priority, revision_number, submission_date, start_date, end_date, estimated_hours, num_weeks, num_engineers, notes, created_by

### project_engineer (تعيين المهندسين)
- id, project_id, employee_id, role (lead/member), assigned_date

### time_sheets (التايم شيتس - أسبوعي)
- id, employee_id, week_number, week_ending_date, month, year, status (draft/submitted/approved/rejected), total_hours, total_overtime, approved_by, rejection_reason

### time_sheet_entries (إدخالات التايم شيت)
- id, time_sheet_id, project_id, date, hours, overtime_hours, is_billable, notes, signature_image

### non_billable_entries (الساعات غير القابلة للفوترة)
- id, time_sheet_id, category (general_office/engineering/marketing/vacation/illness/holidays/etc), date, hours

### salary_slips (كشوف المرتبات)
- id, employee_id, month, year, basic_salary, overtime_hours, overtime_amount, allowances (json), deductions (json), net_salary, status

### tasks (المهام)
- id, project_id, task_code, title, description, task_type (FD/BD/MEP/SD/other), status, created_by, assigned_to, assigned_by, priority, due_date

### task_comments (تعليقات المهام)
- id, task_id, user_id, comment

### attendances (الحضور)
- id, employee_id, date, check_in, check_out, status (present/absent/late/half_day/leave/holiday), total_hours

### leaves (الإجازات)
- id, employee_id, leave_type, start_date, end_date, days_count, reason, status, approved_by

### documents (المستندات)
- id, documentable_type, documentable_id, title, file_path, file_type, category, uploaded_by

### notifications (الإشعارات)
- id, user_id, title, body, type, data, read_at

## قواعد البيزنس المهمة

### التايم شيتس (أهم حاجة!)
- التايم شيتس **أسبوعية** مش شهرية (5 أسابيع في الشهر)
- كل أسبوع من الأحد للسبت
- الموعد النهائي: الأحد الصبح 9:15
- حتى 24 مشروع في الأسبوع الواحد
- المشاريع إما C# (Concrete) أو T# (Technical)
- فيه ساعات billable وساعات non-billable
- الأوفرتايم بيتحسب لوحده (office use only)
- لازم فيه Approval
- التقرير الشهري بيجمّع كل الأسابيع

### المشاريع
- كود المشروع: YY-TYPE+NUMBER (مثل 25-BLD4, 24-R24, 23-M01, 25-ST71)
- المشروع ممكن يكون في أكثر من revision
- الحالات: Submitted → In Progress → Under Review → Completed
- من جهة العميل: Code B, Code C, Upon Review (زي SBG)

### المرتبات
- المرتب = الأساسي + الأوفرتايم - الخصومات
- الأوفرتايم = ساعات × (المرتب / 22 / 8) × 1.5
- الأوفرتايم بييجي من التايم شيتس المعتمدة

### التايم شيت الفردي (زي ملف Abdalla Mahdy)
- 5 شيتات (أسبوع لكل واحد)
- العنوان: TIME RECORD
- فيه اسم المهندس + Week ending date
- الأيام: Sun, Mon, Tue, Wed, Thu, Fri, Sat
- كل صف: Project name, Project #, C# or T#, ساعات كل يوم, TOTAL HOURS
- صف 24: Msc. (Random Requests)
- بعد كده: إجمالي + Non-Billable categories + TOTAL HOURS
- في الآخر: (office use only) HRS: XX  O/T: XX
- ملاحظات + Approval

## أسلوب الكود

### Laravel
- نستخدم **Form Requests** لكل validation
- نستخدم **API Resources** لتنسيق الـ response
- نستخدم **Service classes** للبيزنس لوجيك
- نستخدم **Policies** للصلاحيات
- كل الردود JSON بالشكل ده:
  ```json
  { "success": true, "data": {}, "message": "تمت العملية بنجاح" }
  ```
- الفلوس بالقروش (integer) عشان نتجنب مشاكل الـ float

### React
- TypeScript إجباري
- Functional components مع hooks
- React Query للبيانات من الـ API
- Zustand لحالة التطبيق
- دعم عربي/إنجليزي بـ react-i18next
