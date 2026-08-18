# 06 — Student Experience

> Previous: [05-admin-experience](05-admin-experience.md) | Next: [07-teacher-experience](07-teacher-experience.md)

> **Screens:** the ASCII mockups below are the original design intent. For screenshots of
> what actually shipped, see [`../screens/student.md`](../screens/student.md) — 40 annotated
> student screens with routes, UI elements and the components that render them.
> Quick links: [dashboard](../screens/student.md#s01) ·
> [journey map](../screens/student.md#s02) ·
> [journey list](../screens/student.md#s04) ·
> [activity states](../screens/student.md#s05) ·
> [assessment](../screens/student.md#s10) ·
> [credential celebration](../screens/student.md#s31) ·
> [passport](../screens/student.md#s33)

---

## 1. Journey Entry Point

**Route:** `/student/journey` (existing stub route)

Students see the Journey Dashboard when they log in. If not enrolled, they see an "انتظر تفعيل رحلتك من قِبل الميسر" placeholder.

---

## 2. Journey Dashboard Layout

```
┌─────────────────────────────────────────────────────────────┐
│  رحلة المؤثر المهاري                          [نقاطي: 47/103] │
│  ════════════════════════════════════════════ (progress bar) │
│                                                             │
│  ┌─ المرحلة الأولى (خارجية) ──────── ✓ مكتملة ──────────┐  │
│  └─────────────────────────────────────────────────────────┘ │
│                                                             │
│  ┌─ المرحلة الثانية ── التأهيل والتأثير ───────────────────┐  │
│  │  ┌──────────────────┐ ┌──────────────────┐ ┌──────────┐ │ │
│  │  │ محطة 1           │ │ محطة 2           │ │ محطة 3  │ │ │
│  │  │ الاكتشاف         │ │ الفهم والاكتساب  │ │ الانعكاس │ │ │
│  │  │ 3/5 ✓            │ │ 🔒               │ │ 🔒       │ │ │
│  │  └──────────────────┘ └──────────────────┘ └──────────┘ │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

- Progress bar = `sum(grade_awarded) / 103 × 100%`.
- Phase 1 card shows "مكتملة" if cleared by teacher, or "جارٍ التجهيز" if pending.
- Locked stations show a padlock icon.

---

## 3. Station View

**Route:** `/student/journey/stations/:station_id`

Clicking an unlocked station opens a vertical step list:

```
Station 1 — الاكتشاف والحافزية
────────────────────────────────────────────────
✅  اللقاء التعريفي            +5 نقطة
✅  مجالس السفراء              +5 نقطة
⏳  القياس المهاري القبلي      قيد المراجعة
🔒  مساحات التأمل              مقفل
🔒  القراءة الموجهة            مقفل
```

Step card states:

| Icon | Status | CTA |
|------|--------|-----|
| ✅ green | approved | عرض — show result |
| ⏳ amber | submitted | قيد المراجعة |
| ✏️ blue | in_progress | استكمل |
| ▶️ green | not_started | ابدأ |
| 🔒 gray | locked | — |

---

## 4. Step View — Per Type

### 4.1 Attendance (`attendance`)

Displays a read-only session card:
- Session title and description.
- For ورش التأهيل: list of material links/PDF viewers if admin uploaded resources.
- Status: "في انتظار اعتماد الميسر" with an amber info box.
- No submit action; teacher marks attendance.
- On approval: card transitions to ✅ and shows grade.

### 4.2 Reflection (`reflection`)

**مجالس السفراء:**
```
┌─────────────────────────────────────────────────────────┐
│ أنت في: مجالس السفراء                                    │
│                                                         │
│ اكتب توقعاتك من المبادرة:                               │
│ ┌───────────────────────────────────────────────────┐   │
│ │  [textarea — student writes here]                 │   │
│ └───────────────────────────────────────────────────┘   │
│                                           [إرسال]       │
│                                                         │
│ ملاحظة الميسر: [shows after approval]                   │
└─────────────────────────────────────────────────────────┘
```

**مساحات التأمل:** Same layout; prompt changes to "اكتب طموحك وتوجهك المهاري".

Submit button disabled until textarea is non-empty.  
After submission: textarea becomes read-only, status shows "قيد المراجعة".  
After approval: grade shown + teacher note revealed.

### 4.3 Guided Reading (`guided_reading`)

Tabs or accordion, one per domain:

```
[المجال الاجتماعي] [المجال الذهني] [المجال الشخصي] [المجال الرقمي]

القراءة الموجهة — المجال الاجتماعي
─────────────────────────────────────────────
[Admin prompt text shown here as read-only description]

أسئلتك واستفساراتك حول هذا المجال:
┌──────────────────────────────────────────────────┐
│  [textarea]                                      │
└──────────────────────────────────────────────────┘
```

Submit button appears when all domain textareas are non-empty.

### 4.4 Skill Plan (`skill_plan`)

Single full-width textarea with optional admin instructions shown above:
```
الخطط المهارية
──────────────────────────
[Admin prompt if any]

ارسم خطتك المهارية:
┌────────────────────────────────────────────────────────────┐
│ [large textarea]                                           │
└────────────────────────────────────────────────────────────┘
                                                    [إرسال]
```

### 4.5 Community Forum (`community_forum`)

See [08-group-activities §2](08-group-activities.md#2-community-forum-مجتمعات-التطبيق-المهاري).

Domain tab bar → domain board with all students' posts → student's own post form (3 fields) + reactions + comments.

### 4.6 Knowledge Map (`knowledge_map`)

See [08-group-activities §3](08-group-activities.md#3-knowledge-map-خرائط-المعرفة).

Domain tab bar → map board with all submitted maps → student's own 7-field form.

### 4.7 Compass (`compass`)

Auto-populated table from القياس القبلي results:

```
البوصلة المهارية — تركيز مهاراتي
─────────────────────────────────────────────────────────────
المهارة                    | مستواك الحالي | خطة تدخلاتك
──────────────────────────┼───────────────┼────────────────
التواصل الفعال            | متوسط         | [textarea]
القيادة والتأثير           | جيد           | [textarea]
التفكير النقدي             | مبتدئ         | [textarea]
──────────────────────────┴───────────────┴────────────────
                                                  [إرسال]
```

All action_plan cells must be filled before submitting.  
Skills are sourced from `AttemptSkillScore` of the pre-assessment attempt, top N by score descending.

### 4.8 Assessment (`assessment`)

Card linking to the existing assessment UI:
```
القياس المهاري القبلي
─────────────────────────────
⏱ المدة المتوقعة: 60 دقيقة
📋 عدد الأسئلة: 50 سؤال

[ابدأ القياس الآن]
```

On click: student enters the existing `AssessmentAttempt` flow (unchanged).  
On attempt completion: this step card auto-transitions to ✅ grade_upper.

### 4.9 Passport (`passport`)

While pending:
```
جواز المعرفة المهاري
─────────────────────────────
⏳ جارٍ إعداد جوازك...
```

After issuance:
```
🎉 تهانينا!
─────────────────────────────
[Passport card preview image]

[⬇ تحميل PDF]   [🔗 مشاركة]

[Badge image]    [⬇ تحميل الشارة]
```

See [09-passport-and-badge](09-passport-and-badge.md).

---

## 5. Navigation & Breadcrumbs

```
رحلتي > المرحلة الثانية > محطة 1 — الاكتشاف > القراءة الموجهة
```

Back button always returns to the station view.

---

## 6. Notifications

Students receive in-app notifications (and optionally push/email) for:
- A step becoming unlocked.
- Teacher approval on a submitted step (with grade + note).
- Teacher requesting revision on a step.
- Passport issued.
