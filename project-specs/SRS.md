# وثيقة متطلبات النظام (SRS)

# نظام ERP لشركة ريجيد للاستشارات الهندسية

---

## 1. مقدمة

### 1.1 إيه الغرض من المستند ده؟

المستند ده بيوصف كل تفاصيل نظام الـ ERP اللي هنبنيه لشركة **Rigid Engineering Consultants** - شركة استشارات هندسية بتشتغل في التصميم الإنشائي والمعدني والتقارير الفنية والإشراف على المواقع وحاجات تانية كتير.

### 1.2 نطاق المشروع

الشركة دلوقتي بتدير كل حاجة بملفات Excel - من ساعات العمل للمرتبات لتتبع المشاريع. المطلوب نبني **نظام ويب متكامل** يقوم بكل ده أوتوماتيك ويريحهم من الشغل اليدوي.

الحاجات اللي النظام هيعملها:

- تتبع المشاريع ومتابعة حالتها
- إدارة المهندسين والموظفين
- تسجيل ساعات العمل (بدل ملفات الإكسيل الأسبوعية)
- إدارة العملاء
- حساب المرتبات والأوفرتايم
- لوحات تحكم ورسومات بيانية
- إدارة المهام وتعيينها للمهندسين
- تسجيل الحضور والانصراف
- إدارة المستندات والملفات

### 1.3 الناس اللي حضرت الاجتماع


| الاسم         | دوره إيه                       |
| ------------- | ------------------------------ |
| Mohamed Ragab | العميل - المسؤول من شركة Rigid |
| Ahmed Hegazy  | فريق التطوير                   |
| Ahmed Fouad   | فريق التطوير                   |
| Mayar Ahmed   | فريق التطوير                   |


### 1.4 التقنيات اللي هنستخدمها


| الحاجة            | التقنية                       |
| ----------------- | ----------------------------- |
| الباك إند         | Laravel (PHP)                 |
| الفرونت إند       | React.js مع TypeScript        |
| قاعدة البيانات    | MySQL                         |
| الـ API           | RESTful API (Laravel Sanctum) |
| الإستايل          | Tailwind CSS                  |
| الرسومات البيانية | Recharts                      |
| تصدير إكسيل       | Maatwebsite/Laravel-Excel     |
| تصدير PDF         | DomPDF                        |


---

## 2. تحليل ملفات الإكسيل الحالية

### 2.1 ملف Time Sheets Summary (25-08)

الملف ده هو العمود الفقري لشغل الشركة - فيه 7 شيتات:

**شيت Dash:**

- جدول فيه كل العملاء والمشاريع مع الساعات
- الأعمدة: Client, Nature, Sub-Project, Project Code, #Hours, No. of Weeks, # Engineers, Overtime, Paid/Unpaid, TEAM
- مشاريع Mars (Steel Design): Curtain Wall, Corian Cladding, Sub-Ceiling Conveyor, Kitchen Hoist
- فريق العمل: Islam, Hussein, Zayat, Nada, Omar

**شيت Time Sheet Summary:**

- الأعمدة الأساسية: Year, Month, Client, Service Description, Project Name, Project Code
- بعد كده عمود لكل مهندس بساعاته: Rabab Nour, Islam Ramadan, Ahmed Essam, Nada Ahmed, Fadya, Abdelwahab, Abdallah, Farouk, Ahmed Safwat, Omar Fathy, Ahmed Ramadan, Mostafa Barkat, Ebrahim Aly, Omar Salama, Yehia Eid, Mostafa Elkazaz, Mohamed Gomaa
- عمود Total في الآخر
- **17 مهندس** بيتتبعوا في الشيت ده

**شيت Summary:**

- نفس البيانات بس مع أعمدة إضافية: No of Hours, No. of Weeks, No of Engineers, Overtime, Cost, Currency

**شيت Client:**

- ترتيب العملاء حسب عدد الساعات:
  - AlDAU: 790.92 ساعة 🥇
  - Verde: 487 ساعة 🥈
  - Cocacola: 277 ساعة 🥉
  - TAP: 195 ساعة
  - Mars: 126.5 ساعة
  - CIB: 99.5 ساعة
  - DAD: 82 ساعة
  - جمعية الياسم: 71.5 ساعة
  - Customers: 67 ساعة
  - Rigid: 67 ساعة
- **الإجمالي: 2,497.92 ساعة في شهر أغسطس بس!**

**شيت Project:**

- أكبر المشاريع بالساعات:
  - BLD03- ALDAU: 528.92 ساعة
  - VERDE - Mega Mall: 306 ساعة
  - ALDAU-PH: 238 ساعة
- **الإجمالي: 2,497.92 ساعة**

**شيت Projects VS No. of Engineers:**

- إجمالي 59 تعيين مهندس على المشاريع

**شيت Projects VS No. of Weeks:**

- إجمالي 93 أسبوع-مشروع

### 2.2 ملف الـ Timesheet الفردي (AUGUST - ABDLAAH MAHDY)

الملف ده نموذج لتايم شيت مهندس واحد - **5 شيتات (أسبوع لكل شيت)**:

**هيكل كل أسبوع:**

- اسم المهندس: Abdalla Mahdy
- تاريخ نهاية الأسبوع (Week ending)
- جدول الأيام: الأحد للسبت (Sun-Sat)
- كل صف = مشروع واحد (حتى 24 مشروع)
- الأعمدة: Project name, Project #, C# or T# (نوع المشروع: C=Concrete, T=Technical)
- ساعات كل يوم + إجمالي TOTAL HOURS

**مثال أسبوع 1:**

- Villa Sahrawy (TAP): 9 ساعات
- CIB-Merryland (24-R24): 4 ساعات
- VERDE - Mega Mall (23-M01): 29 ساعة
- الإجمالي: 42 ساعة + 2 أوفرتايم

**فئات غير قابلة للفوترة (Non-Billable):**

- General Office
- General Engineering
- General Marketing
- Standard Details
- Seminars and Courses
- Illness and Medical
- Vacation
- Statutory Holidays
- Time in Lieu

**ملاحظة مهمة في الملف:** "Timesheets are due Sundays by 9:15 am"

- يعني التايم شيت لازم يتسلم يوم الأحد الصبح!
- فيه خانة Approval في الآخر
- فيه خانة (office use only) للساعات والأوفرتايم

### 2.3 ملف Status of SBG Projects

ملف تتبع حالة مشاريع SBG (Steel to Concrete Connection - Zamil Steel):

**الأعمدة:**

- Project, Items (Priority 01, 02, 02-A, 02-B, 03, 03-A, 03-B, Edutainment Part 04A, Wonder Court, FEC Ride Base, Cinema)
- Status from Rigid/Ray (Submitted / In Progress)
- Rev. No. (01, 02, 03...)
- Submission Date
- Status from SBG (Code B, Code C, Upon Review)
- Priority (1, 2...)
- Engineer Responsible (Ahmed Safwat, Ahmed Hamada, Ahmed Abdalla, Gam...)

---

## 3. أنواع المستخدمين (الرولز)


| الدور               | بيعمل إيه                                        |
| ------------------- | ------------------------------------------------ |
| **Super Admin**     | المدير العام - ليه صلاحيات على كل حاجة           |
| **Admin (HR)**      | مسؤول الموارد البشرية - بيدير الموظفين والمرتبات |
| **Project Manager** | مدير المشاريع - بيتابع المشاريع ويوزع الشغل      |
| **Engineer**        | المهندس - بيسجل ساعات شغله ويرفع التقارير        |
| **Accountant**      | المحاسب - بيتابع الفلوس والفواتير                |
| **Viewer**          | مشاهد بس - بيبص على التقارير والداشبورد          |


---

## 4. المتطلبات الوظيفية (إيه اللي النظام لازم يعمله)

### 4.1 تسجيل الدخول والصلاحيات

- تسجيل دخول بالإيميل والباسورد
- كل واحد ليه صلاحيات حسب دوره
- نسيت الباسورد → إعادة تعيين
- سجل بكل عمليات الدخول

### 4.2 إدارة الموظفين

- إضافة وتعديل وحذف بيانات الموظفين
- بيانات كل موظف: الاسم (عربي وإنجليزي)، الوظيفة، القسم، تاريخ التعيين، المرتب، الموبايل، العنوان، الرقم القومي
- رفع مستندات الموظف (عقود، شهادات)
- تتبع الإجازات
- ربط الموظف بالمشاريع اللي شغال فيها
- إنشاء حساب مستخدم للموظف على النظام

### 4.3 إدارة العملاء

- إضافة وتعديل وحذف العملاء
- العملاء الحاليين: TAP, AIDAU/ALDAU, CIB, Cocacola, Mars, Verde, Ray, LEO A DALY, Applied Arts, DAD, MultiCare, Ezz Steel, Saudi, MA Consultants, Iconic, جمعية الياسم, وغيرهم
- عرض كل المشاريع لكل عميل
- تقرير ساعات العمل لكل عميل (زي شيت Client في الإكسيل)
- رسم بياني Client vs Hours

### 4.4 أنواع الخدمات

الشركة بتقدم الخدمات دي:

- Concrete Design (تصميم إنشائي)
- Steel Design (تصميم معدني)
- Technical Report (تقارير فنية)
- Site Inspection (تفتيش ميداني)
- Site Supervision (إشراف على المواقع)
- Shop Drawings (رسومات ورشة)
- Meetings & Coordination
- Mogamaa Requirement (متطلبات المجمع)
- Concrete Review & Validation
- Invoice Revision
- Tender Preparation (إعداد مناقصات)

### 4.5 إدارة المشاريع

- إنشاء مشروع جديد بكل بياناته: الاسم، الكود (زي 25-BLD4, 24-R24, 23-M01)، العميل، نوع الخدمة، المهندس المسؤول
- حالات المشروع: Submitted → In Progress → Under Review → Completed
- تتبع أرقام الـ Revision (زي ملف SBG)
- تتبع تواريخ التسليم
- تتبع الأولويات (Priority 1, 2, 3)
- حالة المشروع من جهة العميل (Code B, Code C, Upon Review - زي SBG)
- تعيين مهندسين على المشروع مع دورهم (Lead/Member)
- عرض Gantt Chart للمشاريع (بدل Wrike)
- عرض Kanban Board (أعمدة حسب الحالة)
- تصنيف المشاريع: C# (Concrete) أو T# (Technical) - زي ما في التايم شيت

### 4.6 تسجيل ساعات العمل (التايم شيتس)

**ده أهم جزء في النظام - لازم يبقى زي الإكسيل بالظبط!**

- تسجيل ساعات العمل **أسبوعياً** (5 أسابيع في الشهر - زي ملف Abdalla Mahdy)
- كل أسبوع: جدول فيه المشاريع × الأيام (الأحد للسبت)
- كل خلية = عدد ساعات العمل في اليوم ده على المشروع ده
- حتى 24 مشروع في الأسبوع
- إجمالي ساعات كل مشروع (TOTAL HOURS)
- إجمالي ساعات كل يوم
- حساب الأوفرتايم (O/T) تلقائي
- فئات غير قابلة للفوترة: General Office, Engineering, Marketing, Vacation, Illness, etc.
- خانة ملاحظات (Notes)
- خانة موافقة (Approval)
- **الموعد النهائي: الأحد الصبح الساعة 9:15**
- تقرير شهري تجميعي (زي شيت Time Sheet Summary)
- تقرير لكل عميل (زي شيت Client)
- تقرير لكل مشروع (زي شيت Project)
- تصدير Excel بنفس شكل الملفات الحالية

### 4.7 المرتبات

- تسجيل المرتب الأساسي لكل موظف
- حساب الأوفرتايم تلقائي من التايم شيتس
- إضافة بدلات وخصومات
- كشف مرتب شهري لكل موظف
- تصدير ملفات المرتبات (زي ملفات AUGUST-AHMED ESSAM.xls)
- ملف تحويلات بنكية جماعي (Bulk Transfer)

### 4.8 إدارة المهام (من النظام المرجعي - Optimize Design)

- إنشاء مهام داخل كل مشروع بأكواد (زي A-PC06-0010)
- أنواع المهام: FD (Foundation), BD (Building), MEP, SD (Steel)
- تعيين المهمة لمهندس معين
- تتبع حالة المهمة: Pipeline → Pending → Under Review → Completed/Rejected
- داشبورد المهام: Tasks in Pipeline, Pending, Rejected, Total Entries, Total Hours
- Task Checker للمراجعة
- تعليقات على المهام

### 4.9 الحضور والانصراف

- تسجيل وقت الحضور والانصراف
- حساب ساعات العمل الفعلية
- تقرير حضور شهري (Calendar View)
- طلبات إجازات + موافقة
- ربط الحضور مع التايم شيتس

### 4.10 لوحات التحكم والتقارير

- داشبورد رئيسية: عدد المشاريع، الموظفين، الساعات، الأوفرتايم
- رسم بياني Client vs Hours (زي شيت Client في الإكسيل)
- رسم بياني توزيع الخدمات
- Gantt Chart للمشاريع
- تقرير شهري مقارن
- تصدير كل التقارير (Excel + PDF)

### 4.11 المستندات

- رفع ملفات على المشاريع والموظفين والعملاء
- تصنيف المستندات (عقود، تقارير، رسومات)
- بحث في المستندات

### 4.12 الإشعارات

- إشعار لما حد يتعين على مشروع
- إشعار المواعيد النهائية
- إشعار لما التايم شيت يتوافق عليه أو يترفض
- إشعار بالإيميل

### 4.13 التوقيع الإلكتروني

- توقيع المهندس على التايم شيت (زي النظام المرجعي)
- حفظ التوقيع كصورة
- عرض التوقيع في التقارير

---

## 5. المتطلبات غير الوظيفية

### الأداء

- الصفحة تفتح في أقل من 3 ثواني
- النظام يستحمل 50 مستخدم في نفس الوقت

### الأمان

- تشفير كلمات المرور
- حماية من الهجمات (CSRF, XSS)
- سجل تدقيق لكل العمليات

### سهولة الاستخدام

- تصميم متجاوب (موبايل + تابلت + كمبيوتر)
- دعم العربي والإنجليزي (RTL/LTR)
- تصميم بسيط وسهل

### الموثوقية

- نسخ احتياطي يومي
- نسبة توفر 99.5%

---

## 6. مواقع مرجعية لكل موديول

### Dashboard

- [https://filamentphp.com](https://filamentphp.com) - لوحة تحكم Laravel
- [https://nova.laravel.com](https://nova.laravel.com) - Laravel Nova

### Time Sheets

- [https://www.clockify.me](https://www.clockify.me) - نظام تتبع وقت مجاني
- [https://toggl.com/track](https://toggl.com/track) - تتبع الوقت
- [https://www.harvest.com](https://www.harvest.com) - وقت ومصاريف
- [https://optimize-design.net/timetest/](https://optimize-design.net/timetest/) - **النظام المرجعي اللي العميل عرضه**

### Project Management

- [https://www.wrike.com](https://www.wrike.com) - **العميل بيستخدمه حالياً**
- [https://linear.app](https://linear.app) - إدارة مشاريع حديثة
- [https://app.asana.com](https://app.asana.com) - Asana

### HR / الموظفين

- [https://www.orangehrm.com/demo](https://www.orangehrm.com/demo) - نظام HR مفتوح المصدر
- [https://erpnext.com/open-source-hr](https://erpnext.com/open-source-hr) - ERPNext HR

### المرتبات

- [https://erpnext.com/open-source-payroll](https://erpnext.com/open-source-payroll)
- [https://www.gusto.com](https://www.gusto.com) - نظام مرتبات

### المهام

- [https://clickup.com](https://clickup.com) - إدارة مهام
- [https://todoist.com](https://todoist.com) - قوائم مهام

### Gantt Chart

- [https://www.teamgantt.com](https://www.teamgantt.com)
- [https://dhtmlx.com/docs/products/dhtmlxGantt](https://dhtmlx.com/docs/products/dhtmlxGantt)

### الحضور

- [https://www.jibble.io](https://www.jibble.io) - حضور وانصراف

---

## 7. مقترحات إضافية

### مقترحات تقنية

1. **Laravel Queues** - لمعالجة التقارير الكبيرة في الخلفية
2. **Laravel Excel** - لاستيراد البيانات من ملفات الإكسيل الحالية
3. **React Query** - لإدارة البيانات من الـ API بكفاءة
4. **Recharts** - للرسومات البيانية في الداشبورد

### مقترحات وظيفية

1. **تطبيق موبايل مستقبلاً** - نصمم الـ API بحيث يسمح ببناء تطبيق موبايل بعدين
2. **أداة استيراد البيانات** - عشان ننقل البيانات القديمة من الإكسيل للنظام الجديد
3. **بوابة العملاء** - العميل يقدر يتابع حالة مشاريعه
4. **تقارير تلقائية** - تتبعت بالإيميل كل شهر
5. **نظام تقييم أداء** - للمهندسين بناءً على الساعات وجودة الشغل
6. **Budget Tracking** - تتبع الميزانيات لكل مشروع

