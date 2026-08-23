# 📚 Rigid ERP — Documentation Kit / حزمة التوثيق

هذه الحزمة تحتوي على **كل ما يلزم** لبناء صفحة توثيق `/docs` داخل المشروع: المحتوى الكامل (عربي +
إنجليزي)، الصور، والبروميت الجاهز لكلود لبناء الميزة. المحتوى مبني على **جولة حقيقية** داخل النظام
لكل الأدوار الأربعة.

This kit contains **everything** needed to build the in‑app `/docs` feature: the full bilingual
content, the screenshots, and a ready‑to‑run prompt. Content is grounded in a real walkthrough of the
live app across all four roles.

---

## ما بداخل الحزمة / What's inside

```
docs-kit/
├── README.md                 ← أنت هنا / you are here
├── BUILD_DOCS_PROMPT.md      ← ⭐ البروميت: انسخه لكلود كود لبناء /docs
├── CLAUDE_DOCS_SECTION.md    ← النص المُضاف إلى CLAUDE.md (مُطبّق بالفعل)
├── content/                  ← محتوى التوثيق (16 صفحة، عربي+إنجليزي في كل ملف)
│   ├── _index.md             ← قواعد التأليف + مخطط الـ front-matter + نظام اللغتين
│   ├── general/              ← نظرة عامة، البداية، الأدوار والصلاحيات
│   ├── features/             ← تايم شيت، مشاريع، مهام، رواتب، تقارير، موظفين، حضور/إجازات، إعدادات
│   └── roles/                ← دليل الأدمن، المدير، المحاسب، المهندس
└── screenshots/              ← 30 صورة (placeholders الآن) + MANIFEST.md
    ├── MANIFEST.md           ← جدول: كل صورة → الرابط + الحساب + التعليق (عربي/إنجليزي)
    ├── shared/ admin/ manager/ accountant/ engineer/
```

## طريقة الاستخدام / How to use

1. **راجع المحتوى** في `content/` وعدّل أي صياغة تحب (كل صفحة فيها اللغتين).
2. **استبدل الصور**: الصور الحالية توضيحية (placeholders). أسهل طريقة: شغّل سكربت Playwright الجاهز
   `screenshots/capture.mjs` **مرتين** (مرة لكل ثيم) على جهازك اللي واصل للتطبيق:

   ```bash
   node docs-kit/screenshots/capture.mjs dark    # → screenshots/dark/
   node docs-kit/screenshots/capture.mjs light   # → screenshots/light/
   ```

   الصور بتتحفظ في `light/` و`dark/`، والدوكيومنتيشن بيعرض المناسبة حسب الثيم (شوف
   `THEME_IMAGES_PROMPT.md`). أو التقطها يدويًا حسب `screenshots/MANIFEST.md`.
3. **شغّل البروميت**: من جذر المشروع، افتح `BUILD_DOCS_PROMPT.md` وانسخه لكلود كود لبناء صفحة `/docs`
   (رواتب، بحث، لغتين RTL/LTR، وربط الصور).
4. `CLAUDE.md` **اتعدّل بالفعل** بقسم جديد يخلّي أي ميزة جديدة تُحدّث توثيقها تلقائيًا كجزء من
   «تعريف الإنجاز».

---

1. **Review the content** in `content/` and tweak any wording (each page has both languages).
2. **Swap the screenshots**: current images are placeholders. Capture real ones per
   `screenshots/MANIFEST.md`, keeping the same file names.
3. **Run the prompt**: from the repo root, paste `BUILD_DOCS_PROMPT.md` into Claude Code to build the
   `/docs` feature (per‑role scoping, search, AR/EN RTL/LTR, wired‑in screenshots).
4. `CLAUDE.md` **has already been updated** with a Documentation section so every future feature keeps
   its docs current as part of the Definition of Done.

## ملاحظات مهمة / Key notes

- **الأدوار الأربعة**: أدمن، مدير، محاسب، مهندس (لاحظ أن `CLAUDE.md` القديم يذكر ثلاثة فقط — الواقع
  أربعة، وقد وُثّقت كلها).
- **اللغة الافتراضية عربي (RTL)** مع زر تبديل للإنجليزي — كما طلبت.
- **البحث**: عام داخل كل التوثيق + مخصّص داخل قسم/دور — موصوف بالتفصيل في البروميت.
- **قابل للتعديل**: إضافة ميزة جديدة = إضافة ملف `.md` واحد + صور، بدون أي تغيير في الكود.
- **Light + Dark**: الدوكيومنتيشن بتدعم الوضع الفاتح والداكن (بتعيد استخدام نظام الثيم الموجود في التطبيق `ThemeContext` وتستخدم semantic tokens من غير ألوان ثابتة).
- **لماذا صور توضيحية؟** بيئة العمل الحالية لا تسمح بحفظ لقطات الشاشة الحية كملفات؛ لذلك جهّزت
  placeholders مسمّاة + دليل التقاط دقيق (`MANIFEST.md`) تُستبدل بلقطات حقيقية بسهولة.
