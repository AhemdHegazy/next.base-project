# رحلة المؤثر المهاري — حزمة برومبتات التنفيذ
### Passport (جواز المعرفة) · Badge (شارة المؤثر) · Compass (البوصلة) · Workshops (المادة الإثرائية/المرفقات المساندة)

> ملف واحد فيه **Master Prompt** + **6 برومبتات مرتّبة** تنفّذ كل الميزات المطلوبة على مشروعك الحالي
> (Laravel 12 backend + React/TS/Vite frontend). كل برومبت مكتوب ليكون **مفهوم للـ agent** ويشير
> إلى **ملفات وأعمدة و endpoints حقيقية** في الريبو، ويلتزم بمعايير `CLAUDE.md`.

---

## 🚀 كيفية الاستخدام (How to run)

1. افتح **Claude Code** في جذر الريبو (`bis.socitiesskill/`).
2. الصق **Master Prompt** مرة واحدة في بداية الجلسة (بيحمّل السياق والقواعد).
3. شغّل **Prompt 1 → Prompt 6** بالترتيب. كل برومبت مستقل بذاته لكن الترتيب يحترم الاعتماديات:
   - `1` عتبات الرحلة → `2` تصميم الجواز/الشارة لكل مجال → `3` مولّد PDF + إصدار الشارة →
     `4` البوصلة → `5` المادة الإثرائية (مستقلة تمامًا) → `6` تحقق وقياس.
4. **قاعدة الـ compact:** بعد كل برومبت، لو المتبقّي من نافذة السياق ≈ **40% أو أقل**، شغّل `/compact`
   وحدّث ملخّص التقدّم (مذكور بالتفصيل داخل الـ Master Prompt).
5. الملفات المرجعية للتصميم موجودة في: `docs/moather-mahary/design-reference/`
   (صور الجواز/الشارة + قالب الرحلة + ملف الأنشطة).

> 💡 القرارات المعتمدة (اتفقنا عليها): العتبة **رقم مطلق (مجموع نقاط)** — الشارة **صورة ثابتة لكل مجال يرفعها الأدمن** —
> محرّك الـ PDF **mPDF** بخط **Tajawal** — التسليم **ملف برومبتات** (هذا الملف).

---

## 0) نظرة عامة على البيزنس — اقرأها الأول (بالعربي)

> كتبت ده لأنك قلت إن بيزنس الموقع مش واضح. ده شرح كامل للنظام زي ما هو فعليًا في الكود + الميزات الجديدة.

**النظام باختصار:** منصّة تعليمية اسمها **«مهارات المستقبل»**. الطالب بيعدّي في **«رحلة المؤثر المهاري»**
(رحلة على شكل خريطة كنز 🗺️) بإشراف **الميسّر** (المعلّم/teacher في الكود). لما يكمّل الرحلة بنجاح بياخد
**جواز معرفة مهاري** (شهادة PDF على شكل جواز سفر) و**شارة المؤثر المهاري** (وسام).

**الأدوار (Roles):**
- **admin** — يبني الرحلة والتقييمات ويضبط الإعدادات.
- **manager** — إشراف على مستوى الإدارة/المدارس.
- **teacher = الميسّر** — يراجع تسليمات الطلاب ويرصد الدرجات.
- **student = المؤثر المهاري** — صاحب الرحلة.

**بنية الرحلة (موجودة بالفعل في الكود):**
`Journey → JourneyPhase (مرحلة) → JourneyStation (محطة) → Activity (نشاط/خطوة)`.
المراحل الثلاث في التصميم: **الاكتشاف والقياس** ← **الفهم والاكتساب** ← **الانعكاس والتأثير**.
كل **نشاط** له `grade_upper` (الدرجة الأعلى) و`grade_lower` (الأقل) و`is_primary` (نشاط رئيسي)
و`approval_indicator` (مؤشر الاستحقاق) و`criterion_*_ar` (معيار الاستحقاق) — دي نفس أعمدة ملف الأكسيل بالظبط.

**الأنشطة (من ملف الأكسيل):** اللقاء التعريفي، مجالس السفراء، القياس المهاري القَبلي، مساحات التأمل،
القراءة الموجّهة، ورش التأهيل، الخطط المهارية، مجتمعات التطبيق المهاري، خرائط المعرفة،
**البوصلة المهارية**، القياس المهاري البَعدي، ثم **تصميم جواز المعرفة + الشارة**.

**المجالات الأربعة (Categories) + ألوان الجواز:**

| المجال (الكود) | English | لون غلاف الجواز في التصميم |
|---|---|---|
| المهارات الذهنية | Cognitive | أخضر 🟢 |
| المهارات الاجتماعية | Social | عنّابي/أحمر غامق 🔴 |
| المهارات الشخصية | Personal | بنّي/ذهبي 🟤 |
| المهارات الرقمية | Digital | كحلي/أزرق غامق 🔵 |

المجالات الأربعة متسجّلة أصلًا كـ **Categories** تابعة لتقييم (`AssessmentCategoriesSeeder.php`).

**كيف يتحدّد مجال الطالب؟ (البوصلة):** التقييمات (القَبلي/البَعدي) بتطلّع درجة لكل مجال في جدول
`AttemptCategoryScore`. **المجال الأقوى** (أعلى نسبة) هو اتجاه الطالب المهاري، وهو المجال اللي بياخد فيه الجواز
والشارة. دي وظيفة **خطوة البوصلة**.

**كيف بياخد الجواز/الشارة؟ (النقطة الجوهرية اللي طلبتها):**
- بنجمع **مجموع نقاط الطالب** عبر أنشطة الرحلة (مجموع `grade_awarded` للتسليمات المعتمَدة).
- لو المجموع **≥ عتبة الجواز** (`passport_threshold`) → ياخد **جواز المعرفة** في مجاله الأقوى.
- لو المجموع **≥ عتبة الشارة** (`badge_threshold`، رقم أعلى) → ياخد كمان **شارة المؤثر المهاري**.
- الجواز = ملف **PDF** يتولّد باسم الطالب وبياناته (المدينة/المدرسة/الاسم/المجال/المسار/الدور).

**اللي موجود بالفعل (مهم تعرفه):** جدول `passport_records` فيه أعمدة `pdf_path`, `badge_path`,
`fields_json`, `category_id`, `score_percentage`، ووظيفة `CheckPassportEligibility` بتحسب وتنشئ
السجل — **لكن العتبة متسمّرة على 50% ومفيش توليد PDF/شارة فعلي**. إحنا هنبني على الموجود مش من الصفر.

**الميزة الجديدة الثانية — المادة الإثرائية/المرفقات المساندة:** قسم في الأدمن (زر «المادة الإثرائية») بيرفع فيه الميسّر/الأدمن
محتوى مساند يظهر للطالب: **فيديو يوتيوب (iframe) · بودكاست · صور (gallery) · PDF (embedded) · مقال Markdown ·
دراسات · روابط**. كل عنصر له **عنوان (Title)** ونوع، ويقدر يرفع ملف أو يحط لينك. (مذكور في الأكسيل: «إضافة المادة الإثرائية 13 — مرفقات مساندة للطلاب».)

---

## 🧠 MASTER PROMPT — الصقه أول الجلسة (مرة واحدة)

```text
أنت مهندس Full-Stack بتشتغل على ريبو موجود اسمه bis.socitiesskill:
- Backend: Laravel 12 (PHP 8.2) في backend/ — Sanctum auth، Horizon queues، spatie/permission،
  maatwebsite/excel. ردود الـ API عبر trait App\Http\Traits\ApiResponse ($this->successResponse(data, message, status)).
- Frontend: React 18 + TypeScript + Vite + Tailwind + shadcn/ui في src/. واجهة عربية RTL بالكامل.

اقرأ واحترم القواعد دي طول الشغل:
1) CLAUDE.md في جذر الريبو = مرجع إلزامي لمعالجة أخطاء الفورم:
   - استخدم toast من 'sonner' فقط (ممنوع useToast).
   - في أي POST/PUT/PATCH: try/catch + handleFormError(err, setFieldErrors, 'رسالة عربية') من '@/lib/handle-form-error'.
   - أظهر أخطاء الحقول بـ <FieldError msg={fieldErrors.x} /> و className={cn(fieldErrors.x && 'border-destructive')}.
   - امسح خطأ الحقل عند التغيير clearFieldError('x')، وامسح كل الأخطاء عند فتح أي dialog.
   - رسائل النجاح toast.success('...') ورسائل الفشل العامة toast.error('...') بالعربي.
2) الـ Backend:
   - Validation جوّه الـ controller بـ $request->validate([...]) (زي JourneyController).
   - رجّع البيانات بـ $this->successResponse(...). أخطاء 422 بتترجم تلقائيًا لـ field errors في الفرونت.
   - كل الـ endpoints الجديدة للأدمن تحت Route::prefix('admin')->middleware(['auth:sanctum','active','role:admin']).
   - endpoints الطالب تحت prefix('student')->middleware([...,'role:student']).
   - التخزين: استخدم disk 'public' (storage/app/public، مربوط بـ php artisan storage:link).
3) الفرونت:
   - نداء الـ API عبر src/services/adminApiService.ts (adminApi.<resource>.<action>) اللي بيلفّ
     laravelGet/Post/Put/Delete من '@/integrations/laravel/client'. نفس نمط adminApi.journeys.
   - أضف الأنواع في src/types/ (زي src/types/journey.ts) وربط الصفحات بالراوتر في src/App.tsx تحت /admin/*.
   - Validation في العميل بـ Zod.
4) اللغة: كل النصوص الظاهرة للمستخدم عربية. حافظ على RTL و dir="rtl".

مسرد المصطلحات (اربط بينها وبين الكود):
- الرحلة=Journey، المرحلة=JourneyPhase، المحطة=JourneyStation، النشاط/الخطوة=Activity(step)،
  الميسّر=teacher، المؤثر المهاري=student، المجال=Category، الجواز=PassportRecord،
  المجال الأقوى=أعلى AttemptCategoryScore، البوصلة=خطوة type='compass'.
- المجالات الأربعة: المهارات الذهنية/الاجتماعية/الشخصية/الرقمية (أخضر/عنّابي/بنّي-ذهبي/كحلي).

قرارات معتمدة (لا تغيّرها):
- العتبة = رقم مطلق (مجموع نقاط grade_awarded عبر الرحلة)، مش نسبة مئوية.
- الشارة = صورة ثابتة لكل مجال يرفعها الأدمن (مش صورة الطالب).
- محرّك PDF = mpdf/mpdf بخط Tajawal (دعم عربي RTL ممتاز). ممنوع dompdf/browsershot.
- ملفات التصميم المرجعية في docs/moather-mahary/design-reference/ (شوفها قبل بناء قالب الجواز).

منهجية التنفيذ لكل برومبت:
- ابدأ بقراءة الملفات المذكورة في البرومبت فعليًا قبل التعديل.
- migrations جديدة (متعدّلش الموجودة)، ثم Model/Controller/Routes، ثم service الـ API، ثم صفحة/مكوّن الفرونت.
- في الآخر: php artisan migrate، و (لو فرونت) تأكد من نجاح البناء tsc/vite build، وبلّغ بملخّص الملفات المتغيّرة.
- بعد كل برومبت: لو المتبقّي من السياق ≈ 40% أو أقل، شغّل /compact بملخّص:
  «اللي خلص + قرارات ومسارات ملفات مهمة + البرومبتات الباقية».

جاوب «تمام، جاهز — ابعت Prompt 1» ولا تكتب كود لغاية ما أبعت أول برومبت.
```

---

## 🟦 PROMPT 1 — عتبات الرحلة (Passport + Badge thresholds) — رقم مطلق

```text
الهدف: أضف للرحلة عتبتين بالنقاط المطلقة: passport_threshold و badge_threshold، واستخدمهم بدل
الـ 50% المتسمّرة، عشان الطالب اللي مجموع نقاطه ≥ عتبة الجواز ياخد الجواز، و≥ عتبة الشارة ياخد الشارة كمان.

اقرأ الأول:
- backend/database/migrations/2026_05_28_001_create_journeys_table.php
- backend/app/Models/Journey.php
- backend/app/Http/Controllers/Api/Admin/JourneyController.php   (store/update بيعملوا validate + successResponse)
- backend/app/Jobs/CheckPassportEligibility.php                  (المنطق الحالي: يجمع grade_upper مقابل grade_awarded ويطلب 50%)
- backend/database/migrations/  (شوف migration passport_records: 2026_05_28_009_create_passport_records_table.php)
- src/services/adminApiService.ts (قسم journeys, سطر ~296)
- src/pages/admin/JourneysPage.tsx و src/pages/admin/JourneyEditorPage.tsx
- src/types/journey.ts

الباك-إند:
1) Migration جديد يضيف لجدول journeys:
   - passport_threshold  unsignedSmallInteger nullable  (مجموع النقاط المطلوب للجواز)
   - badge_threshold     unsignedSmallInteger nullable  (مجموع النقاط المطلوب للشارة، عادةً أعلى)
   وMigration ثاني يضيف لجدول passport_records:
   - total_score         unsignedSmallInteger nullable  (مجموع نقاط الطالب وقت الإصدار)
   - has_badge           boolean default false          (هل استحق الشارة)
   خلّي score_percentage زي ما هي (backward-compat) بس هنبطّل الاعتماد عليها كمعيار.
2) Journey model: ضيف passport_threshold, badge_threshold للـ $fillable واعملهم cast 'integer'.
   PassportRecord model: ضيف total_score, has_badge للـ $fillable و has_badge => 'boolean'.
3) JourneyController@store و@update: ضيف للـ validate:
   'passport_threshold' => 'nullable|integer|min:0',
   'badge_threshold'    => 'nullable|integer|min:0|gte:passport_threshold',
   (رسالة عربية للـ gte: «عتبة الشارة لازم تكون أكبر من أو تساوي عتبة الجواز».)
4) أعد كتابة CheckPassportEligibility@handle بمنطق النقاط المطلقة:
   - $journey = Journey::where('is_active', true)->first(); لو null إرجع.
   - احسب $totalEarned = مجموع grade_awarded لتسليمات الطالب المعتمَدة (status='approved') على أنشطة
     الرحلة النشطة القابلة للتقييم (الأنشطة اللي عندها grade_upper > 0). (سيب تعريف «أنشطة الرحلة» زي الحالي:
     الأنشطة اللي journey_id = الرحلة و is_active، بس شيل شرط الـ 50%.)
   - $passportThreshold = $journey->passport_threshold ?? PHP_INT_MAX;  (لو مش متضبطة، ماحدش ياخد جواز)
   - $badgeThreshold    = $journey->badge_threshold ?? PHP_INT_MAX;
   - لو $totalEarned < $passportThreshold: إرجع من غير إصدار.
   - $hasBadge = $totalEarned >= $badgeThreshold;
   - كمّل نفس منطق findTopCategory وبناء fields_json وauto-approve خطوتي passport/badge زي الحالي،
     بس خزّن total_score = $totalEarned و has_badge = $hasBadge في PassportRecord (create/update).
   - سيب pdf_path/badge_path فاضيين هنا (Prompt 3 هيملأهم). متحذفش findTopCategory.
5) اتأكد إن الوظيفة بتتنفّذ فعلًا: ابحث عن dispatch(CheckPassportEligibility) — المفروض تتبعت بعد اعتماد
   التسليم في backend/app/Http/Controllers/Api/Teacher/SubmissionController.php@approve. لو مش متبعوتة،
   ضيف CheckPassportEligibility::dispatch($submission->student_id) في آخر approve().

الفرونت:
6) src/services/adminApiService.ts: مفيش تغيير في التوقيع — create/update بياخدوا Record<string, unknown>،
   فبس هنبعت الحقول الجديدة ضمن الـ payload.
7) UI: في المكان اللي بيتعمل فيه إنشاء/تعديل الرحلة (JourneysPage.tsx dialog، أو JourneyEditorPage.tsx
   لو فيه إعدادات رحلة)، ضيف حقلين رقميين:
   - «عتبة جواز المعرفة (مجموع النقاط)» → passport_threshold
   - «عتبة شارة المؤثر (مجموع النقاط)» → badge_threshold
   استخدم <Input type="number"> مع نمط أخطاء CLAUDE.md بالضبط:
   className={cn(fieldErrors.passport_threshold && 'border-destructive')}, onChange بيمسح الخطأ،
   و <FieldError msg={fieldErrors.passport_threshold} /> تحت كل واحد. Zod: z.coerce.number().int().min(0).optional()
   مع refine إن badge_threshold >= passport_threshold برسالة عربية.
8) src/types/journey.ts (أو النوع الخاص بالرحلة في الأدمن): ضيف passport_threshold?: number|null و badge_threshold?: number|null.

معايير القبول:
- migrate ناجح. إنشاء/تعديل رحلة بعتبتين، ومحاولة badge < passport بترجع 422 وبتظهر تحت الحقل الصح.
- طالب مجموعه ≥ passport_threshold يتعمله PassportRecord بـ total_score صحيح؛ ولو ≥ badge_threshold يبقى has_badge=true.
- vite build / tsc من غير أخطاء أنواع.
- بلّغني بقائمة الملفات المتغيّرة/المضافة.
```

---

## 🟩 PROMPT 2 — تصميم جواز المعرفة والشارة لكل مجال (Admin)

```text
الهدف: مكان في الأدمن لكل رحلة يضبط فيه تصميم الجواز لكل مجال من الأربعة: لون الغلاف + (اختياري) صورة غلاف
مرفوعة + صورة الشارة الثابتة للمجال + نص المسار المستقبلي/الدور الافتراضي. البيانات دي هيستهلكها مولّد الـ PDF (Prompt 3).
ملفات التصميم المرجعية: docs/moather-mahary/design-reference/passport-badge-design.pdf و passport-overview.png
(4 ألوان أغلفة: ذهني=أخضر، اجتماعي=عنّابي، شخصي=بنّي/ذهبي، رقمي=كحلي؛ الشارة وسام ذهبي مكتوب عليه «المؤثر المهاري»).

اقرأ الأول:
- backend/app/Models/Category.php  و backend/database/seeders/AssessmentCategoriesSeeder.php (المجالات الأربعة)
- backend/app/Models/Journey.php
- backend/app/Http/Controllers/Api/Admin/JourneyController.php  (نمط الكنترولر + successResponse)
- backend/routes/api.php  (مجموعة admin؛ أنشطة الرحلة حوالي سطر 160-199 — هنضيف بعدها)
- backend/config/filesystems.php  (disk 'public')
- src/services/adminApiService.ts (نمط journeys)
- src/pages/admin/AssessmentCategoriesPage.tsx (نمط صفحة أدمن بتبويبات/قائمة)
- src/App.tsx (تسجيل مسارات /admin/*)

الباك-إند:
1) Migration جديد: جدول passport_designs
   - id
   - journey_id  (FK -> journeys, cascadeOnDelete)
   - category_id (FK -> categories, cascadeOnDelete)
   - cover_color   string(9) nullable   (hex زي '#1F6B4C')
   - cover_image_path string(500) nullable
   - badge_image_path string(500) nullable
   - default_future_path string(255) nullable  (المسار المستقبلي الافتراضي للمجال)
   - default_role  string(255) nullable         (الدور الافتراضي، افتراضيًا «مؤثر مهاري»)
   - subtitle_ar   string(255) nullable          (نص تحت العنوان لو حبينا)
   - timestamps
   - unique(['journey_id','category_id'])
2) Model App\Models\PassportDesign بـ $fillable للأعمدة + علاقات journey() و category().
   ضيف accessor لروابط الصور: cover_image_url و badge_image_url = Storage::disk('public')->url(path) لو مش null.
3) Controller App\Http\Controllers\Api\Admin\PassportDesignController:
   - index(Journey $journey): يرجّع الأربع مجالات (Category::where('assessment_id', <تقييم الرحلة أو 1>))
     مع تصميم كل مجال لو موجود (leftJoin منطقي: لكل category هات passport_design أو null).
     ملاحظة: لو مفيش ربط رحلة↔تقييم، استخدم كل الـ categories المتاحة (المجالات الأربعة المزروعة).
   - upsert(Request, Journey $journey, Category $category): validate:
       'cover_color' => 'nullable|string|max:9',
       'default_future_path' => 'nullable|string|max:255',
       'default_role' => 'nullable|string|max:255',
       'subtitle_ar' => 'nullable|string|max:255',
       'cover_image' => 'nullable|image|max:4096',   // ملف اختياري
       'badge_image' => 'nullable|image|max:4096',
     لو فيه ملفات: خزّنها على disk('public') تحت passports/designs/{journey}/{category}/ وحدّث الـ path.
     updateOrCreate على (journey_id, category_id). رجّع التصميم بـ successResponse.
   - (اختياري) destroyImage(Journey, Category, 'cover'|'badge') لمسح صورة.
4) routes/api.php داخل مجموعة admin (بعد أنشطة الرحلة):
   Route::get('journeys/{journey}/passport-designs', [PassportDesignController::class,'index']);
   Route::post('journeys/{journey}/passport-designs/{category}', [PassportDesignController::class,'upsert']);
   (POST لأنها بترفع ملفات؛ استخدم multipart. لو محتاج، هيّئ laravelPost لدعم FormData — شوف client.ts.)

الفرونت:
5) src/integrations/laravel/client.ts: اتأكد إن laravelPost يقدر يبعت FormData (لو بيعمل JSON.stringify دايمًا،
   ضيف فرع: لو الجسم instanceof FormData ابعته زي ما هو من غير Content-Type يدوي). متكسرش النداءات الحالية.
6) src/services/adminApiService.ts: ضيف
   passportDesigns: {
     list: (journeyId) => wrap(await laravelGet(`/admin/journeys/${journeyId}/passport-designs`)),
     upsert: (journeyId, categoryId, formData) => wrap(await laravelPost(`/admin/journeys/${journeyId}/passport-designs/${categoryId}`, formData)),
   }
7) صفحة src/pages/admin/PassportDesignPage.tsx:
   - Route: /admin/journeys/:journeyId/passport-design داخل AdminLayout في src/App.tsx، وزر دخول من صفحة
     الرحلة (JourneysPage/JourneyEditorPage) اسمه «تصميم جواز المعرفة».
   - 4 تبويبات (Tabs من shadcn) بأسماء المجالات. كل تبويب فيه:
       • Color picker + input للـ cover_color (افتراضي حسب الجدول: ذهني #1F6B4C، اجتماعي #6E1F2A، شخصي #7A5A1E، رقمي #1B2A4A)
       • رفع صورة غلاف (اختياري) + معاينة
       • رفع صورة الشارة للمجال + معاينة (ده «صورة المؤثر المهاري» الثابتة لكل مجال)
       • حقول نص: المسار المستقبلي الافتراضي، الدور الافتراضي، subtitle
       • زر «حفظ» → upsert (multipart) → toast.success('تم حفظ تصميم المجال').
   - التزم بنمط أخطاء CLAUDE.md (fieldErrors + FieldError + cn + clearFieldError + مسح عند التبديل).
   - معاينة حيّة صغيرة: مستطيل بلون الغلاف عليه عنوان «جواز المعرفة المهاري» + اسم المجال + شعار (كـ mockup سريع).
8) الأنواع في src/types/ (passport.ts جديد): PassportDesign { id, journey_id, category_id, category_name_ar,
   cover_color, cover_image_url, badge_image_url, default_future_path, default_role, subtitle_ar }.

معايير القبول:
- migrate ناجح؛ فتح الصفحة بيظهر 4 مجالات؛ حفظ لون/صور/نصوص بيتخزّن ويرجع بعد إعادة التحميل.
- رفع صورة بتتخزّن على disk public وبيظهر URL شغّال.
- vite build/tsc نظيف. بلّغني بالملفات المتغيّرة.
```

---

## 🟧 PROMPT 3 — مولّد PDF للجواز (mPDF + Tajawal) + إصدار الشارة + تحميل الطالب

```text
الهدف: توليد جواز المعرفة كـ PDF فعلي باسم الطالب وبياناته وبتصميم المجال (Prompt 2)، وتعيين الشارة الثابت للمجال،
وتخزين المسارات في passport_records.pdf_path/badge_path، وزر تحميل عند الطالب. المحرّك: mpdf/mpdf بخط Tajawal.

اقرأ الأول:
- backend/app/Jobs/CheckPassportEligibility.php (بعد تعديلات Prompt 1: total_score/has_badge/category)
- backend/app/Models/PassportRecord.php  و PassportDesign.php (Prompt 2)
- backend/app/Http/Controllers/Api/Student/PassportController.php  (GET /student/journey/passport)
- backend/app/Http/Controllers/Api/Public/PassportController.php   (GET /public/passport/{uuid})
- backend/config/filesystems.php (disk public) ؛ backend/composer.json
- docs/moather-mahary/design-reference/passport-badge-design.pdf + passport-overview.png (اطبق الشكل)
- src/pages/student/ (لاقِ صفحة عرض الجواز للطالب لو موجودة) و src/services/studentApiService.ts

الإعداد:
1) ثبّت المكتبة: composer require mpdf/mpdf. حمّل خط Tajawal (Regular + Bold TTF) وحطّه في
   backend/storage/fonts/ (أو resources/fonts/). سجّل الخط في إعداد mPDF (fontDir + fontdata + default_font='tajawal').
   لو مفيش وصول للنت لتحميل الخط، سيب TODO واضح بمكان وضع ملفات الخط.

الخدمة:
2) أنشئ backend/app/Domain/Passport/Services/PassportPdfService.php:
   - generate(PassportRecord $record): string  → يبني الـ HTML من Blade، يصدّر PDF بـ mPDF (mode 'utf-8',
     format 'A5-L' أو مقاس مناسب للجواز، RTL: $mpdf->SetDirectionality('rtl')), يخزّنه على disk('public')
     تحت passports/pdf/{uuid}.pdf، ويرجّع الـ path. حدّث $record->pdf_path.
   - resolveBadge(PassportRecord $record): ?string → هات badge_image_path من PassportDesign المطابق
     (journey النشطة + $record->category_id). عيّن $record->badge_path = ده. (الشارة صورة ثابتة لكل مجال — مفيش توليد.)
3) Blade template resources/views/passport/certificate.blade.php:
   - يطابق تصميم الجواز: غلاف بلون المجال (cover_color) أو صورة الغلاف لو مرفوعة كخلفية، وعليه:
     «المملكة العربية السعودية / Kingdom of Saudi Arabia»، «جواز المعرفة المهاري»، «المجال: {اسم المجال}»،
     شعار «مهارات المستقبل»، و«Skills Knowledge Passport».
   - صفحة داخلية بالحقول من fields_json: المدينة، المدرسة، اسم الطالب، المجال، المسار المستقبلي، الدور،
     ونص توثيق: «هذا الجواز يوثّق مشاركة حامله في برنامج مهارات المستقبل / This passport certifies the holder's participation in the Future Skills Program».
   - RTL، خط Tajawal، ألوان من التصميم. مرّر كل البيانات كمتغيّرات (متكتبش نصوص متسمّرة للطالب).

الربط:
4) في نهاية CheckPassportEligibility@handle، بعد حفظ الـ PassportRecord: نادِ
   app(PassportPdfService::class)->resolveBadge($record); ثم ->generate($record); واحفظ. (الوظيفة على queue أصلًا.)
   غلّفها في try/catch مع Log::error عشان فشل التوليد ما يوقّعش الوظيفة.
5) Student\PassportController@show: رجّع مع الرد pdf_url (Storage::disk('public')->url(pdf_path)) و badge_url
   و total_score و has_badge و public_url (بالـ uuid). Public\PassportController@show: أضف pdf_url/badge_url كمان.
6) (اختياري لكن مفضّل) endpoint تحميل مباشر: Route::get('student/journey/passport/download', ...) يرجّع الملف
   بـ Storage::disk('public')->download(pdf_path) باسم «جواز-المعرفة-{الاسم}.pdf».

الفرونت:
7) في صفحة الجواز عند الطالب: لو pdf_url موجود اعرض زر «تحميل جواز المعرفة (PDF)» + معاينة embed للـ PDF،
   ولو has_badge اعرض صورة الشارة (badge_url) تحت عنوان «شارة المؤثر المهاري». لو الجواز لسه مش جاهز
   (pdf_url=null) اعرض حالة «قيد الإصدار». استخدم studentApiService لجلب البيانات.
8) الأنواع: وسّع نوع الجواز في src/types/passport.ts: { pdf_url, badge_url, total_score, has_badge, public_url, fields }.

معايير القبول:
- لطالب مستحق: بعد تشغيل الوظيفة (php artisan queue:work مرة، أو sync)، pdf_path يتملأ وملف PDF بيتفتح
  والعربي ظاهر صح بخط Tajawal RTL، والحقول مطبوعة من fields_json.
- لو has_badge=true: badge_path = شارة المجال، وبيظهر عند الطالب.
- الرابط العام /public/passport/{uuid} بيرجّع pdf_url شغّال.
- بلّغني بالملفات المتغيّرة وبأي TODO للخط.
```

---

## 🟨 PROMPT 4 — خطوة البوصلة (Compass → المجال الأقوى)

```text
الهدف: خطوة «البوصلة» بتحدّد الاتجاه المهاري = المجال الأقوى للطالب، وهي مصدر الحقيقة للمجال اللي بياخد فيه
الجواز/الشارة. المنطق الخلفي لتحديد المجال الأقوى موجود (CheckPassportEligibility@findTopCategory من
AttemptCategoryScore). المطلوب: واجهة البوصلة للطالب تعرض المجالات الأربعة وتبرز الأقوى، وتخزين الاختيار.
ملف التصميم: docs/moather-mahary/design-reference/journey-template.pdf (شرائح «البوصلة المهارية» و«البوصلة»).

اقرأ الأول:
- backend/app/Jobs/CheckPassportEligibility.php (findTopCategory)
- backend/app/Models/{Activity, AttemptCategoryScore, AssessmentAttempt, StepSubmission}.php
- backend/app/Http/Controllers/Api/Student/ (كنترولر الرحلة/الخطوات؛ لاقِ اللي بيخدم GET /student/journey/steps/{id})
- backend/routes/api.php (مجموعة student)
- src/pages/student/ (مكوّن عرض الخطوة حسب type؛ لاقِ الأنواع compass/knowledge_map/skill_plan)
- src/types/journey.ts (JourneyStep.type)

الباك-إند:
1) أضف endpoint يخدم بيانات البوصلة للطالب:
   Route::get('student/journey/compass', [StudentCompassController::class,'show']) (أو method في كنترولر الرحلة).
   يرجّع: لكل مجال من الأربعة { category_id, name_ar, score_percentage } من آخر AttemptCategoryScore للطالب
   (post ثم fallback pre — أعد استخدام نفس منطق findTopCategory بس استخرجه في service مشترك
   App\Domain\Passport\Services\TopCategoryResolver عشان الوظيفة والـ endpoint يستخدموه سوا، بدون تكرار).
   + top_category_id (الأعلى) + recommended_path (اختياري من Recommendation لو متاح).
2) عند تسليم خطوة البوصلة (type='compass') خزّن اختيار/تأكيد الطالب في StepSubmission.content_json
   (مثلاً chosen_category_id، افتراضيًا = top_category_id). ده بيوثّق الاتجاه المهاري.

الفرونت:
3) مكوّن CompassStep في عرض خطوة type='compass':
   - يجيب /student/journey/compass ويعرض «بوصلة» بالمجالات الأربعة (ذهني/اجتماعي/شخصي/رقمي) مع نِسب كل مجال،
     ويبرز المجال الأقوى (top) بلون/أيقونة مميزة ونص «اتجاهك المهاري الأقوى: {اسم المجال}».
   - نص إرشادي مطابق للتصميم: «البوصلة أداة لتحديد اتجاهك المهاري». زر «تأكيد الاتجاه» بيعمل submit للخطوة.
   - RTL + shadcn، والتزام نمط أخطاء CLAUDE.md لو فيه POST.
4) الأنواع: CompassData { categories: {category_id,name_ar,score_percentage}[]; top_category_id: number; recommended_path?: string }.

معايير القبول:
- طالب عنده نتائج تقييم: /student/journey/compass بيرجّع 4 مجالات بنِسبها والأعلى صح.
- خطوة البوصلة بتعرض الأقوى وتخزّن chosen_category_id.
- المجال اللي بيتصدّر البوصلة = نفس category_id اللي بيتحطّ في PassportRecord (اتساق مع الوظيفة).
- بلّغني بالملفات المتغيّرة.
```

---

## 🟪 PROMPT 5 — المادة الإثرائية / المرفقات المساندة (Admin CRUD + عرض الطالب)

```text
الهدف: قسم جديد في الأدمن اسمه «المادة الإثرائية» (مرفقات مساندة للطلاب) يرفع فيه محتوى يظهر للطالب:
فيديو يوتيوب (iframe) · بودكاست · صور (gallery) · PDF (embedded) · مقال Markdown · دراسات · روابط.
كل عنصر له عنوان (Title) ونوع، ويقدر يرفع ملف أو يحط لينك. ميزة مستقلة تمامًا عن الجواز.
(مذكورة في الأكسيل: «إضافة المادة الإثرائية 13 — مرفقات مساندة للطلاب (فيديو - بودكاست - صور - مقالات - دراسات)».)

اقرأ الأول:
- backend/routes/api.php (مجموعتَي admin و student)
- backend/config/filesystems.php (disk public) + أي رفع ملفات موجود:
  backend/app/Http/Controllers/Api/Admin/UserImportController.php (نمط رفع ملف)
- backend/app/Http/Traits/ApiResponse.php
- src/services/adminApiService.ts و src/services/studentApiService.ts
- src/pages/admin/AssessmentsPage.tsx (نمط صفحة CRUD كامل بديالوج)
- src/App.tsx (تسجيل المسارات)
- CLAUDE.md (نمط الأخطاء)

نموذج البيانات — الباك-إند:
1) Migration: جدول supporting_resources
   - id
   - title_ar        string(255)  (مطلوب) ؛ title_en string(255) nullable
   - type            enum: ['video_youtube','podcast','image','pdf','article','study','link']
   - description_ar  text nullable
   - url             string(1000) nullable   (لليوتيوب/البودكاست/اللينك)
   - file_path       string(500)  nullable   (للـ PDF/صورة مفردة/بودكاست مرفوع)
   - body_markdown   longText nullable        (للمقال type='article')
   - order           unsignedInteger default 0
   - is_published    boolean default true
   - (اختياري) journey_id/phase_id FK nullable لو حبينا نربطها بمرحلة؛ ابدأ بدونها (عامة لكل الطلاب).
   - timestamps
2) Migration: جدول supporting_resource_files (لمعرض الصور/ملفات متعددة)
   - id, resource_id FK cascadeOnDelete, file_path string(500), caption_ar string(255) nullable, order uint. timestamps.
3) Models: SupportingResource ($fillable + files() hasMany + accessors file_url و youtube_embed_id
   [استخرج الـ id من روابط youtube.com/watch?v= و youtu.be/]) و SupportingResourceFile ($fillable + file_url accessor).
4) Service رفع مشترك App\Domain\Storage\FileUploadService (أو helper): store(UploadedFile, dir): string
   يخزّن على disk('public') ويرجّع الـ path. (أعِد استخدامه في Prompt 2 لو أمكن.)
5) Controller Admin\SupportingResourceController: index (paginated, order), store, update, destroy, reorder,
   + رفع ملفات: لو type='pdf'/'image'/'podcast' وفيه ملف خزّنه في file_path؛ للصور المتعددة خزّنها في
   supporting_resource_files. Validation:
     'title_ar'=>'required|string|max:255',
     'type'=>'required|in:video_youtube,podcast,image,pdf,article,study,link',
     'url'=>'required_if:type,video_youtube,podcast,link|nullable|url|max:1000',
     'body_markdown'=>'required_if:type,article|nullable|string',
     'file'=>'nullable|file|max:20480', 'images.*'=>'nullable|image|max:8192',
   رسائل عربية. رجّع بـ successResponse.
6) Controller Student\SupportingResourceController@index: يرجّع فقط is_published=true مرتّبة، مع files و youtube_embed_id و file_url.
7) routes/api.php:
   - admin group: Route::apiResource('supporting-resources', Admin\SupportingResourceController::class);
     + Route::post('supporting-resources/reorder', [...,'reorder']);
   - student group: Route::get('supporting-resources', [Student\SupportingResourceController::class,'index']);

الفرونت — الأدمن:
8) client.ts: تأكد من دعم FormData (زي Prompt 2). adminApiService: أضف supportingResources { list, create(FormData),
   update(id, FormData), remove(id), reorder(items) }. studentApiService: أضف supportingResources.list().
9) صفحة src/pages/admin/WorkshopsPage.tsx (مسار /admin/workshops في src/App.tsx، وعنصر قائمة في قائمة الأدمن الجانبية
   باسم «المادة الإثرائية»):
   - جدول بالعناصر (عنوان، نوع، منشور؟) + زر «إضافة». ديالوج إنشاء/تعديل:
     • حقل «العنوان» (title_ar) مطلوب.
     • Select للنوع؛ حسب النوع اعرض الحقل المناسب:
        - video_youtube/podcast/link → حقل URL (+ معاينة iframe لليوتيوب).
        - pdf/study → رفع ملف PDF (+ معاينة embed).
        - image → رفع صورة/صور (gallery) (+ معاينة thumbnails).
        - article → محرّر Markdown (textarea + معاينة). (استخدم مكتبة markdown موجودة أو react-markdown؛
          لو مش متثبّتة استخدم عرض <pre> مبدئي وسيب TODO.)
     • is_published toggle، وحقل ترتيب.
   - نمط أخطاء CLAUDE.md بالكامل (sonner + handleFormError + FieldError + cn + clearFieldError + مسح عند فتح الديالوج).
   - toast.success('تمت إضافة المادة الإثرائية') / 'تم تحديث المادة الإثرائية' / 'تم الحذف'.

الفرونت — الطالب:
10) صفحة src/pages/student/WorkshopsPage.tsx (مسار /student/workshops أو داخل لوحة الطالب، تحت StudentRouteGuard):
    - تجيب studentApi.supportingResources.list() وتعرض كل عنصر بعنوانه حسب نوعه:
        • video_youtube → <iframe> بالـ youtube_embed_id.
        • pdf/study → <iframe>/<embed> للـ file_url (عرض الـ PDF مدمج).
        • image → gallery للصور.
        • article → Markdown مُصيّر (rendered).
        • podcast → مشغّل صوت (<audio> للملف المرفوع) أو iframe للرابط.
        • link → بطاقة برابط خارجي.
    - RTL، تصميم بطاقات نظيف بـ shadcn/Tailwind.
11) الأنواع src/types/resource.ts: SupportingResource { id, title_ar, type, url?, file_url?, body_markdown?,
    youtube_embed_id?, files: {file_url, caption_ar?}[], is_published, order }.

معايير القبول:
- migrate ناجح. إنشاء عنصر من كل نوع من الأدمن (يوتيوب/PDF/صور/مقال/رابط) ورفع الملفات بيشتغل ويتخزّن على disk public.
- صفحة الطالب بتعرض: يوتيوب في iframe، PDF embedded، الصور gallery، المقال Markdown مُصيّر، والرابط كبطاقة.
- عنصر is_published=false ما يظهرش للطالب.
- التزام كامل بنمط أخطاء CLAUDE.md. vite build/tsc نظيف. بلّغني بالملفات المتغيّرة.
```

---

## ✅ PROMPT 6 — التحقّق والقياس (Verification & QA)

```text
الهدف: تأكيد إن كل الميزات شغّالة مع بعض من غير أخطاء، بفحص فعلي مش افتراضات.

الباك-إند:
1) php artisan migrate:status و php artisan migrate — تأكد إن كل الميجريشنات الجديدة اتطبّقت من غير أخطاء.
2) قياس end-to-end للجواز (Tinker أو Feature test):
   - جهّز رحلة نشطة عليها passport_threshold و badge_threshold.
   - طالب بتسليمات معتمَدة مجموع grade_awarded بتاعها ≥ badge_threshold + نتيجة تقييم فيها مجال أقوى واضح.
   - dispatch(CheckPassportEligibility) (sync) وتأكد: PassportRecord اتعمل، total_score صح، has_badge=true،
     category_id = المجال الأقوى، pdf_path اتملأ وملف الـ PDF موجود ويفتح، badge_path = شارة المجال.
   - افتح الـ PDF وتأكد إن العربي RTL ظاهر صح بخط Tajawal والحقول كلها مطبوعة من fields_json.
   - حالة حدّية: طالب مجموعه بين العتبتين → جواز أيوه، شارة لأ (has_badge=false).
   - حالة: مجموعه أقل من عتبة الجواز → مفيش PassportRecord.
3) اكتب Feature tests مختصرة في backend/tests/Feature/ لأهم مسارين: إصدار الجواز، وCRUD المادة الإثرائية (admin + student index).
   شغّل php artisan test وتأكد إنها خضراء.
4) تأكد إن رفع الملفات بيروح disk('public') وإن php artisan storage:link معمول (الروابط بتفتح).

الفرونت:
5) npm run build (أو bun) — لازم يعدّي من غير أخطاء TypeScript/Vite.
6) npx eslint . على الملفات المتغيّرة — صفّر أخطاء.
7) مراجعة يدوية سريعة لكل شاشة جديدة (تصميم الجواز/المادة الإثرائية أدمن+طالب) للتأكد من RTL ونمط أخطاء الفورم.

المخرجات:
- تقرير مختصر: ✅/❌ لكل بند فوق، مع مسارات الملفات المتغيّرة، وأي مشاكل متبقية أو TODOs (زي ملفات خط Tajawal).
- لو أي حاجة فشلت، أصلحها وأعد القياس قبل ما تبلّغ خلاص.
```

---

## 📎 ملحق — خريطة سريعة للملفات (Reference)

**موجود بالفعل (نبني عليه):**
- الوظيفة: `backend/app/Jobs/CheckPassportEligibility.php` (عتبة 50% متسمّرة → هنغيّرها لنقاط مطلقة)
- الموديلات: `Journey, JourneyPhase, JourneyStation, Activity, Category, PassportRecord, AttemptCategoryScore`
- الجواز API: `Http/Controllers/Api/Student/PassportController.php` و `.../Public/PassportController.php`
- المجالات الأربعة: `backend/database/seeders/AssessmentCategoriesSeeder.php`
- الراوتس: `backend/routes/api.php` (مجموعات admin/student؛ أنشطة الرحلة ~سطر 160-199)
- الفرونت: `src/services/adminApiService.ts` (نمط `adminApi.journeys`)، `src/integrations/laravel/client.ts`،
  `src/pages/admin/*` (نمط CRUD)، `src/types/journey.ts`، الراوتر `src/App.tsx`

**هيتضاف (جديد):**
- Backend: migrations (journeys thresholds، passport_records total_score/has_badge، passport_designs،
  supporting_resources + files)، Models (`PassportDesign, SupportingResource, SupportingResourceFile`)،
  Controllers (`Admin\PassportDesignController, Admin\SupportingResourceController, Student\SupportingResourceController`،
  و compass)، Service (`PassportPdfService, TopCategoryResolver, FileUploadService`)،
  Blade (`resources/views/passport/certificate.blade.php`)، خط Tajawal، `composer require mpdf/mpdf`.
- Frontend: صفحات (`PassportDesignPage, WorkshopsPage` أدمن + `WorkshopsPage` طالب + مكوّن `CompassStep`)،
  أنواع (`src/types/passport.ts, resource.ts`)، إضافات لـ `adminApiService.ts`/`studentApiService.ts`.

**ألوان أغلفة الجواز (افتراضية، قابلة للتعديل من الأدمن):**
ذهني `#1F6B4C` · اجتماعي `#6E1F2A` · شخصي `#7A5A1E` · رقمي `#1B2A4A`.

**ملفات التصميم المرجعية:** `docs/moather-mahary/design-reference/`
(`passport-badge-design.pdf`, `passport-overview.png`, `journey-template.pdf`, `journey-overview.png`).
