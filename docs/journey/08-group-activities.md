# 08 — Group Activities

> Previous: [07-teacher-experience](07-teacher-experience.md) | Next: [09-passport-and-badge](09-passport-and-badge.md)
>
> Domain model: [01-domain-model §GroupPost](01-domain-model.md#grouppost)

---

## 1. Shared Concepts

Both `community_forum` and `knowledge_map` steps are **group activities**. Key characteristics:
- Content is shared across all students in the same cohort (students assigned to the same teacher / journey group).
- Each group activity step creates **4 domain boards** (one per assessment Category).
- Student contributions are `GroupPost` records; engagement is `GroupReaction` + `GroupComment`.
- Grading is per-student and set by the teacher via the class roster approval view ([07-teacher-experience §6](07-teacher-experience.md#6-group-activity-oversight)).
- There is no global "submit" action — participation is continuous until the teacher approves.

### Domain board lifecycle
When a `community_forum` or `knowledge_map` step is first accessed, the system creates 4 `GroupPost` skeleton records (one per linked assessment category, `author_id = null`) if they don't exist. These serve as the board anchors.

---

## 2. Community Forum — مجتمعات التطبيق المهاري

### Purpose
Students analyze and discuss each skill domain collectively through posts, reactions, and comments. The forum builds shared understanding of the 4 domains (social, cognitive, personal, digital skills).

### Domain board layout

```
╔══════════════════════════════════════════════════════════════╗
║ مجتمعات التطبيق المهاري — المجال الاجتماعي                  ║
╠══════════════════════════════════════════════════════════════╣
║ 📌 ملاحظة الميسر: [teacher guidance — pinned at top]        ║
╠══════════════════════════════════════════════════════════════╣
║ [+] أضف منشورك                  ← only if student hasn't posted ║
╠══════════════════════════════════════════════════════════════╣
║  ┌─────────────────────────────────────────────────────┐    ║
║  │ 👤 سارة علي                              منذ 2 ساعة │    ║
║  │                                                     │    ║
║  │ الوصف: يعكس المجال الاجتماعي قدرة الفرد على...      │    ║
║  │ الاستخدامات: يُستخدم في بناء العلاقات المهنية...     │    ║
║  │ التأثير: يُسهم في تعزيز التماسك الاجتماعي...         │    ║
║  │                                                     │    ║
║  │ 👍 12   💡 5   ✨ 8     💬 3 تعليقات                │    ║
║  │ [تفاعل]  [تعليق]                                    │    ║
║  │                                                     │    ║
║  │   ↳ أحمد: تعليق رائع...     [رد]                    │    ║
║  │     ↳ سارة: شكراً...                                │    ║
║  └─────────────────────────────────────────────────────┘    ║
║  [... more posts ...]                                       ║
╚══════════════════════════════════════════════════════════════╝
```

### Student post form (3 fields)
```
أضف منشورك — المجال الاجتماعي
──────────────────────────────────────────────────────────────
الوصف:
┌──────────────────────────────────────────────────────────┐
│ [textarea — ما هو هذا المجال؟ كيف يتجلى في الواقع؟]     │
└──────────────────────────────────────────────────────────┘
الاستخدامات في الحياة:
┌──────────────────────────────────────────────────────────┐
│ [textarea]                                               │
└──────────────────────────────────────────────────────────┘
التأثير على الفرد والمجتمع:
┌──────────────────────────────────────────────────────────┐
│ [textarea]                                               │
└──────────────────────────────────────────────────────────┘
                                               [نشر المنشور]
```

A student posts once per domain. After posting, the form is replaced by an edit option (within 30 minutes — see [12-open-questions](12-open-questions.md) Q4).

### Reactions
Three reaction types: 👍 (إعجاب) / 💡 (مفيد) / ✨ (ملهم).  
Unique per (post, user, type). Toggling removes the reaction.  
Count displayed on the post card.

### Comments & Replies
- Comments attach to a post (`parent_id = null`).
- Replies attach to a comment (`parent_id = comment.id`). Maximum one level of nesting.
- No character limit specified (platform default applies).
- Students can edit/delete their own comments within a time window.

### Teacher actions on the board
- Post a pinned guidance message (shared `GroupPost` with `author_id = teacher.id`, `is_pinned = true`).
- React to any post.
- Comment on any post.
- @mention a student by username (`@student_name`) — generates a notification.
- "إشعار غير النشطين" button — notifies all students who have not yet posted in this domain.

### Grading logic
The teacher assigns a tier per student based on observed engagement:
- **عادي (8 pts):** Student posted but showed minimal further engagement.
- **مؤثر (10 pts):** Student posted AND engaged (reacted or commented on ≥ 1 other post).

The platform surfaces engagement counts (§ teacher dashboard) to help the teacher decide, but the final choice is always the teacher's dropdown selection.

---

## 3. Knowledge Map — خرائط المعرفة

### Purpose
Students create a structured knowledge map for each domain, analyzing the domain at a holistic level (not per individual skill). The maps are shared for peer review and teacher nomination.

### Domain map board layout

```
╔═══════════════════════════════════════════════════════════════╗
║ خرائط المعرفة — المجال الذهني                                ║
╠═══════════════════════════════════════════════════════════════╣
║ 📌 ملاحظة الميسر: [teacher pinned guidance]                  ║
╠═══════════════════════════════════════════════════════════════╣
║ [+] أضف خريطتك                                              ║
╠═══════════════════════════════════════════════════════════════╣
║  ┌──────────────────────────────────────────────────────┐   ║
║  │ 👤 أحمد محمد                     ⭐ مرشحة للتميز     │   ║
║  │                                                      │   ║
║  │ اسم المجال:     المجال الذهني                         │   ║
║  │ المفهوم والهدف: يعكس قدرة الفرد على التفكير النقدي...│   ║
║  │ القيم المرتبطة: الفضول، التعمق، البحث...             │   ║
║  │ المبادئ الحاكمة: ...                                  │   ║
║  │ كيفية الاستخدام: ...                                  │   ║
║  │ السلوكيات الناضجة: ...                                │   ║
║  │ سياقات التطبيق: ...                                   │   ║
║  │                                                      │   ║
║  │ 👍 8   💡 12   ✨ 6      💬 5 تعليقات                │   ║
║  └──────────────────────────────────────────────────────┘   ║
╚═══════════════════════════════════════════════════════════════╝
```

### Student map form (7 fields)
```
خريطة معرفتي — المجال الذهني
──────────────────────────────────────────────────────────────
اسم المجال:         المجال الذهني  [read-only, pre-filled]
المفهوم والهدف:     [textarea]
القيم المرتبطة:     [textarea]
المبادئ الحاكمة:    [textarea]
كيفية الاستخدام:    [textarea]
السلوكيات الناضجة:  [textarea]
سياقات التطبيق:     [textarea]
                                                [نشر الخريطة]
```

A student submits one map per domain (4 maps total). Each map is a `GroupPost` with `content_json` matching the knowledge_map schema.

### Teacher nomination
Teacher can mark a map as "مرشحة للتميز" (nominated for excellence) via a star/badge toggle on the post. This is stored as a flag on `group_posts.is_pinned` (or a separate `is_nominated` boolean — see [12-open-questions](12-open-questions.md) Q5).

### Grading logic
Teacher grades per student based on breadth and quality:
- **عادي (8 pts):** Student participated and covered ≤ 6 skills across all 4 domain maps.
- **مؤثر (15 pts):** Student covered > 6 skills (i.e. engaged deeply across domains).

The platform does NOT auto-count skills — the teacher judges the content and selects the tier. The "6 مهارات" criterion is a qualitative guideline for the teacher.

---

## 4. API Endpoints (conceptual)

```
GET    /student/journey/steps/:step_id/boards            — list domain boards
GET    /student/journey/boards/:board_id/posts           — paginated posts in domain
POST   /student/journey/boards/:board_id/posts           — student submits post
PUT    /student/journey/posts/:post_id                   — edit own post (within window)
POST   /student/journey/posts/:post_id/reactions         — toggle reaction
DELETE /student/journey/posts/:post_id/reactions/:type   — remove reaction
GET    /student/journey/posts/:post_id/comments          — list comments
POST   /student/journey/posts/:post_id/comments          — add comment
POST   /student/journey/comments/:comment_id/replies     — reply to comment

GET    /teacher/journey/steps/:step_id/engagement        — per-student engagement summary
POST   /teacher/journey/boards/:board_id/guidance        — post pinned teacher guidance
POST   /teacher/journey/students/notify-inactive         — bulk nudge notification
```
