# Feature Prompt — عرض «المسار» كـ Flow تفاعلي (React Flow / @xyflow/react)

> برومبت جاهز للصق في Claude Code داخل مستودع `bis.socitiesskill`.
> اقرأ الكود الفعلي قبل الكتابة، والتزم باتفاقيات `CLAUDE.md` و`.cursorrules`.

---

## 1) الهدف

تبويب **«المسار»** في صفحة رحلة الطالب (`/journey` — منفذ 8080) يعرض حالياً خريطة طريق عمودية (`JourneyRoadmap`). المطلوب استبدال محتوى هذا التبويب **للطالب فقط** بعرض **flow تفاعلي** (قابل للتحريك/التكبير) على شكل **مسار متعرّج (serpentine)** يشبه إنفوجرافيك البرنامج المطبوع «رحلة المؤثر المهاري»: مسار منقّط يتلوّى عبر اللوحة، تتوزّع عليه فقاعات المراحل الملوّنة، ومسمّيات المحطات، وعُقد الأنشطة مع عدد ساعاتها، وعلامتا «البداية» و«النهاية».

المطلوب **شكل قريب** من الهوية (ألوان + مسار منقّط + ساعات + تدرّج المراحل)، **لا** إعادة رسم التضاريس المصوّرة (البيوت/الجبال). النظافة والوضوح أهم من محاكاة الرسمة حرفياً.

استخدم **`@xyflow/react`** (React Flow v12) — نواته رخصة **MIT مجانية** ومتوافق مع React 18.3 الموجود بالمشروع.

---

## 2) قبل أي كود — اقرأ

- `src/pages/student/JourneyPage.tsx` — صفحة الرحلة والتبويبات (`map` / `roadmap` / `list`) وكيفية جلب البيانات وفتح `StepDetailSheet`.
- `src/components/journey/JourneyRoadmap.tsx` — العرض الحالي للتبويب: لوحة الألوان `PHASE_ACCENTS`، ومنطق الحالات، وتوقيع `onStepClick`.
- `src/components/journey/JourneyWorldMap.tsx` — تبويب «الخريطة» (مرجع للأسلوب البصري/الهوية).
- `src/types/journey.ts` — أنواع `JourneyData` / `JourneyPhase` / `JourneyStation` / `JourneyStep`.
- `src/lib/journey-progress.ts` — `findCurrentStep` / `stepVisualState` / `phaseProgress` / `isPhaseComplete` / `isStationComplete` / `stepPath`.
- `src/components/journey/StepDetailSheet.tsx` — اللوحة الجانبية التي تُفتح عند الضغط على خطوة.

---

## 3) قرارات معمارية ملزمة

1. **مكوّن جديد** `src/components/journey/JourneyFlow.tsx`. **لا تعدّل** `JourneyRoadmap.tsx` — فهو مُستخدَم أيضاً في `src/pages/admin/JourneyMapPage.tsx` (وضع `structure`)، وأي كسر فيه يكسر الأدمن.
2. في `JourneyPage.tsx`، **استبدل فقط** محتوى تبويب `roadmap`:
   ```tsx
   {view === 'roadmap' && (
     <JourneyFlow
       phases={data.phases}
       onStepClick={(step, ctx) => setSheet({ step, stationId: ctx.station?.id })}
     />
   )}
   ```
   أبقِ اسم التبويب «المسار» وأيقونته (`Route`)، وأبقِ تبويبَي «الخريطة» و«قائمة» كما هما.
3. **لا** تغييرات في الـ backend أو الـ schema أو المسارات. أعِد استخدام نفس `JourneyData` القادمة من `studentApi.journey()`.
4. **القفل مصدره السيرفر**: استعمل `step.is_locked` كما هو. لا تحسب القفل في React.
5. التزم بـ `CLAUDE.md`: RTL وعربي أولاً، `sonner` للتنبيهات، `cn` من `@/lib/utils`، بلا `useToast`. TypeScript صارم، بلا `any` غير مبرّر.
6. **التثبيت**: `npm i @xyflow/react` فقط. لا تُضِف مكتبات تخطيط (dagre/elkjs) — التخطيط المتعرّج بسيط ويُكتب يدوياً.

---

## 4) مصدر البيانات وربط الحالة

الشكل (مبسّط):

```ts
JourneyData { journey, phases: JourneyPhase[], progress }
JourneyPhase { id, title_ar, order, duration_hours?, is_external, stations: JourneyStation[], activities?: JourneyStep[] }
JourneyStation { id, title_ar, order, duration_hours?, steps: JourneyStep[] }
JourneyStep { id, title_ar, type, order, is_primary, grade_upper?, is_locked, submission?: { status } }
```

- استبعد المراحل الخارجية: `phases.filter(p => !p.is_external)`.
- «الخطوة الحالية»: `findCurrentStep(phases)`.
- الحالة البصرية لكل خطوة: `stepVisualState(step, step.id === current?.stepId)` → `'done' | 'current' | 'submitted' | 'available' | 'locked' | 'upcoming'`.
- تقدّم المرحلة (لحلقة المرحلة): `phaseProgress(phase) → { approved, total, percent }`.
- **التفاعل**: الضغط على عقدة خطوة **غير مقفلة** يستدعي `onStepClick(step, { phase, station })` (نفس توقيع `JourneyRoadmap`) — وهو ما يفتح `StepDetailSheet` من الصفحة. العقد المقفلة غير قابلة للنقر.

توقيع المكوّن:

```ts
export interface JourneyFlowProps {
  phases: JourneyPhase[];
  onStepClick?: (step: JourneyStep, ctx: { phase: JourneyPhase; station?: JourneyStation }) => void;
}
```

---

## 5) التخطيط المتعرّج (Serpentine / Boustrophedon)

React Flow يحتاج إحداثيات `x/y` لكل عقدة. اكتب دالة `buildFlow(phases, current)` تُرجع `{ nodes, edges }`:

1. **بناء تسلسل مُسطّح مرتّب** يمرّ بالرحلة بالترتيب المنطقي:
   لكل مرحلة (حسب `order`): أضِف **عقدة مرحلة** (milestone)، ثم لكل محطة (حسب `order`): **عقدة مسمّى محطة** ثم **عُقد خطواتها** (حسب `order`)، ثم **أنشطة المرحلة** بلا محطة (`phase.activities`). أضِف عقدة **«البداية»** في أول التسلسل و**«النهاية»** في آخره.
2. **توزيع على صفوف متعرّجة**: وزّع التسلسل على صفوف بعدد ثابت من الأعمدة لكل صف (مثلاً `COLS = 4`، قابل للتكيّف). الصف الأول يُقرأ **يمين→يسار** (RTL)، الصف التالي **يسار→يمين**، وهكذا (boustrophedon) لتُنتج شكل الثعبان.
   - عرّف `GAP_X` و`GAP_Y` (مثلاً 220px و170px). احسب `col` للصف الزوجي تنازلياً (RTL) وللفردي تصاعدياً، ثم `x = col * GAP_X`, `y = row * GAP_Y`.
   - **RTL داخل React Flow**: أبقِ لوحة React Flow نفسها LTR (رياضيات التحريك تفترض ذلك)، وحقّق الإحساس RTL عبر ترتيب الإحداثيات فقط (يمين→يسار في الصف الأول). محتوى نص كل عقدة يكون `dir="rtl"`.
3. **الحواف (edges)**: اربط كل عقدة بالتالية في التسلسل بحافة **منقّطة** (`strokeDasharray`), بلون **مرحلة المصدر**. الجزء «المقطوع» فعلاً (بين عُقد `done`) يكون بلون صريح، وحافة الوصول إلى العقدة **الحالية** تكون `animated`. استخدم `type: 'smoothstep'` (أو bezier) ليتلوّى المسار بنعومة على الانعطافات بين الصفوف.

> بديل اختياري: يمكن لاحقاً استبدال التوزيع الشبكي بمنحنى S حقيقي عبر مسار SVG خلفي، لكن ابدأ بالصفوف المتعرّجة — تعطي 90% من الشكل بأقل تعقيد.

---

## 6) أنواع العقد المخصّصة (`nodeTypes`)

عرّف عقداً مخصّصة، كلٌّ يحوي `Handle` مصدر/هدف **مخفيّين** (`opacity:0`) حتى تتصل الحواف دون منافذ ظاهرة:

- **`phaseNode`** — فقاعة مرحلة كبيرة: دائرة ملوّنة بحلقة تقدّم (conic-gradient بنسبة `phaseProgress.percent`) تحوي `phase.order` أو ✓ عند الاكتمال، وتحتها `phase.title_ar` وعدد الساعات. اللون من لوحة المراحل (انظر §7).
- **`stationNode`** — «حبّة» رمادية صغيرة (pill) بمسمّى المحطة + الساعات، كعلامة فاصلة على المسار (شبيهة بـ «المحطة الأولى/الثانية» في الإنفوجراف).
- **`stepNode`** — علامة دائرية تعكس الحالة (نفس منطق `StepNodeIcon` في `JourneyRoadmap`: مملوءة=`done`، نابضة=`current`، ساعة=`submitted`، قفل=`locked`، مجوّفة=`available`)، وتحتها `step.title_ar`، وشارة `grade_upper` إن وُجدت، وعدد ساعات إن توفّر. غير المقفلة قابلة للنقر (تستدعي `onStepClick`)، والمقفلة `opacity-60` وغير تفاعلية.
- **`endpointNode`** — علامتان بسيطتان «البداية» و«النهاية».

مرِّر `onStepClick` والحالة لكل عقدة عبر `data` الخاص بها (React Flow يمرّر `data` للعقدة). احفظ الألوان/الحالات في `data` وقت البناء حتى لا تعيد الحساب داخل العقدة.

---

## 7) الهوية واللون

أعِد استخدام تدرّج المراحل نفسه الموجود في `JourneyRoadmap` (`PHASE_ACCENTS`): ذهبي (amber) → أخضر (emerald) → تركوازي (teal) → أزرق (sky)، مُدوّراً حسب ترتيب المرحلة — وهو نفس تدرّج الإنفوجراف. انسخ اللوحة أو صدّرها من ملف مشترك بدل تكرارها.

- مسار منقّط وخلفية نقاط خفيفة (`<Background variant="dots" />`) بإحساس «خريطة».
- علامتا البداية/النهاية بنصّ عربي واضح.
- شارات الساعات بصيغة «٨ ساعات / ساعتان / ساعة» (استخدم `Number(duration_hours)` لإسقاط `.0`).

---

## 8) إعداد React Flow

```tsx
import { ReactFlow, Background, Controls, Handle, Position } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
```

- غلاف بارتفاع صريح (React Flow يتطلّب ارتفاعاً محدّداً): مثلاً `h-[70vh] min-h-[520px] w-full rounded-2xl border`.
- خصائص: `fitView`, `fitViewOptions={{ padding: 0.2 }}`, `nodesDraggable={false}`, `nodesConnectable={false}`, `elementsSelectable`, `minZoom={0.4}`, `maxZoom={1.5}`, `panOnScroll`, `zoomOnPinch`.
- `<Controls showInteractive={false} />` (تكبير/ملاءمة فقط)، و`<Background variant="dots" gap={24} />`.
- إخفاء شعار الإسناد اختياري عبر `proOptions={{ hideAttribution: true }}` — قرارك (النواة MIT؛ الفريق يطلب اشتراكاً معنوياً لإخفائه في الاستخدام التجاري، وليس إلزاماً قانونياً).
- `useMemo` لبناء `nodes/edges` من `phases + current`؛ أعِد البناء فقط عند تغيّر المدخلات.

---

## 9) إمكانية الوصول والأداء

- `prefers-reduced-motion`: عطّل `animated` على الحواف والنبض.
- كل عقدة خطوة زر/عنصر قابل للتركيز مع `aria-label={step.title_ar}` وحالة مفهومة (لا تعتمد على اللون وحده — أبقِ الأيقونة/الشكل كما في العرض الحالي).
- لا N+1 في الرسم: احسب العقد/الحواف مرة واحدة عبر `useMemo`.
- حالات فارغة/تحميل: لو لا مراحل مرئية، اعرض رسالة «لا توجد مراحل في هذه الرحلة» (كما في `JourneyRoadmap`).

---

## 10) معايير القبول (Definition of Done)

- [ ] تبويب «المسار» للطالب يعرض flow متعرّجاً بـ `@xyflow/react`؛ فقاعات المراحل + مسمّيات المحطات + عُقد الأنشطة (بالساعات) + بداية/نهاية، بمسار منقّط ملوّن بتدرّج المراحل.
- [ ] المسار يُقرأ RTL (الصف الأول يمين→يسار) والنصوص عربية سليمة الاتجاه.
- [ ] الضغط على خطوة غير مقفلة يفتح `StepDetailSheet` (نفس سلوك اليوم)؛ المقفلة غير قابلة للنقر وتظهر بأيقونة قفل.
- [ ] الحالات (معتمد/حالي/مُرسَل/متاح/مقفل) تُشتقّ من `stepVisualState`، والحالي من `findCurrentStep`، وتقدّم المرحلة من `phaseProgress`.
- [ ] `fitView` عند التحميل؛ تحريك/تكبير يعملان على الجوال (pan/pinch).
- [ ] `admin/JourneyMapPage` وتبويبا «الخريطة»/«قائمة» بلا أي تغيير سلوكي؛ `JourneyRoadmap.tsx` غير مُعدَّل.
- [ ] `npx tsc --noEmit -p tsconfig.app.json` لا يضيف أخطاء جديدة في الملفّات المعدّلة، و`npm run build` ينجح.

---

## 11) القيود

- لا schema، لا مسارات، لا مكتبات إضافية غير `@xyflow/react`.
- لا تكسر `JourneyRoadmap` (مشترك مع الأدمن) — أنشئ `JourneyFlow` مستقلاً.
- التزم بأنماط الكود الموجودة حتى لو فضّلت غيرها.
- ابدأ بالنسخة الشبكية المتعرّجة؛ لا تُفرِط في محاكاة الرسمة المصوّرة.

---

## 12) خطوات مقترحة

1. `npm i @xyflow/react`.
2. صدّر لوحة `PHASE_ACCENTS` من ملف مشترك (أو انسخها) لاستخدامها في العقد.
3. اكتب `buildFlow(phases, current)` (§5) ثم أنواع العقد (§6).
4. اكتب `JourneyFlow.tsx` وغلاف React Flow (§8).
5. اربطه في تبويب `roadmap` بـ `JourneyPage.tsx` (§3).
6. اختبر على `http://localhost:8080/journey` → تبويب «المسار» بحساب طالب: القفل، النقر، الحالي، الملاءمة، الجوال.
7. `tsc` + `npm run build` للتأكد.
