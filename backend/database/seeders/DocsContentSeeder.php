<?php

namespace Database\Seeders;

use App\Domain\Docs\DocSearchText;
use App\Models\Doc;
use App\Models\DocSection;
use App\Models\DocTag;
use Illuminate\Database\Seeder;

/**
 * The shipped documentation for every audience.
 *
 * Idempotent by design — everything is keyed on its slug via updateOrCreate,
 * so re-running refreshes the text of documents that already exist rather than
 * duplicating them or skipping the update. Run it on its own:
 *
 *     php artisan db:seed --class=DocsContentSeeder --force
 *
 * Screenshots are the real captures produced by
 * scripts/capture_docs_screenshots.py and live in the git-tracked frontend
 * public/docs-media directory, so they ship with the app.
 */
class DocsContentSeeder extends Seeder
{
    public function run(): void
    {
        $searchText = new DocSearchText;

        $tagIds = [];
        foreach ($this->tags() as $order => [$slug, $name, $color]) {
            $tagIds[$slug] = DocTag::updateOrCreate(
                ['slug' => $slug],
                ['name_ar' => $name, 'color' => $color, 'order' => $order + 1],
            )->id;
        }

        $sectionIds = [];
        foreach ($this->sections() as $order => [$slug, $title, $icon]) {
            $sectionIds[$slug] = DocSection::updateOrCreate(
                ['slug' => $slug],
                ['title_ar' => $title, 'icon' => $icon, 'order' => $order + 1, 'is_published' => true],
            )->id;
        }

        foreach ($this->documents() as $order => $document) {
            $blocks = $document['blocks'];

            $doc = Doc::updateOrCreate(
                ['slug' => $document['slug']],
                [
                    'section_id' => $sectionIds[$document['section']] ?? null,
                    'title_ar' => $document['title'],
                    'summary_ar' => $document['summary'],
                    'blocks_json' => $blocks,
                    'schema_version' => Doc::SCHEMA_VERSION,
                    'search_text' => $searchText->build($document['title'], $document['summary'], $blocks),
                    'order' => $order + 1,
                    // A document with no audience is retired, not deleted: the row and its
                    // text stay so it can be brought back by re-adding an audience, but
                    // Doc::scopeVisibleTo gates on is_published, so nobody can reach it —
                    // including by its direct ?doc=<slug> URL.
                    'is_published' => $document['audiences'] !== [],
                    'visible_to_public' => in_array('public', $document['audiences'], true),
                    'visible_to_students' => in_array('students', $document['audiences'], true),
                    'visible_to_teachers' => in_array('teachers', $document['audiences'], true),
                    'visible_to_managers' => in_array('managers', $document['audiences'], true),
                ],
            );

            $doc->tags()->sync(array_values(array_intersect_key($tagIds, array_flip($document['tags']))));
        }

        $this->command?->info('Seeded '.count($this->documents()).' documents into the docs centre.');
    }

    /** @return array<int, array{0: string, 1: string, 2: string}> */
    private function tags(): array
    {
        return [
            ['journey', 'الرحلة', '#38a093'],
            ['activities', 'الأنشطة', '#2b7d72'],
            ['assessment', 'التقييم', '#e86a4a'],
            ['passport', 'جواز المعرفة', '#d4a03c'],
            ['badges', 'الأوسمة', '#c9803a'],
            ['attendance', 'الحضور', '#5b8fa8'],
            ['compass', 'البوصلة', '#7a6fb0'],
            ['knowledge-map', 'خريطة المعرفة', '#6a8fbf'],
            ['workshops', 'المادة الإثرائية', '#4a9a8a'],
            ['reports', 'التقارير', '#8a7fb5'],
            ['notifications', 'الإشعارات', '#b5717f'],
            ['messages', 'المحادثات', '#7a94b5'],
            ['account', 'الحساب', '#6b7f8a'],
            ['users', 'المستخدمون', '#5f8f7d'],
            ['schools', 'المدارس والأقسام', '#7f8a5f'],
        ];
    }

    /** @return array<int, array{0: string, 1: string, 2: string}> */
    private function sections(): array
    {
        return [
            ['getting-started', 'البداية', 'Rocket'],
            ['student-guide', 'دليل الطالب', 'GraduationCap'],
            ['teacher-guide', 'دليل الميسّر', 'Users'],
            ['manager-guide', 'دليل المنسّق', 'Briefcase'],
        ];
    }

    /* ── Block helpers ─────────────────────────────────────────────────── */

    /** @return array<string, mixed> */
    private function text(string $id, string $markdown): array
    {
        return ['id' => $id, 'type' => 'rich_text', 'markdown' => trim($markdown)];
    }

    /** @return array<string, mixed> */
    private function image(string $id, string $path, string $caption, string $size = 'full'): array
    {
        return [
            'id' => $id,
            'type' => 'image',
            'url' => $path,
            'alt' => $caption,
            'caption' => $caption,
            'size' => $size,
        ];
    }

    /** @return array<string, mixed> */
    private function callout(string $id, string $variant, string $markdown): array
    {
        return ['id' => $id, 'type' => 'callout', 'variant' => $variant, 'markdown' => trim($markdown)];
    }

    /* ── The documentation itself ──────────────────────────────────────── */

    /** @return array<int, array<string, mixed>> */
    private function documents(): array
    {
        return array_merge(
            $this->publicDocuments(),
            $this->studentDocuments(),
            $this->teacherDocuments(),
            $this->managerDocuments(),
        );
    }

    /**
     * The guest-facing guide, reachable from the landing page.
     *
     * Deliberately `['public']` only: a signed-in reader sees their own role's
     * guide and nothing else, so the docs centre never shows them material
     * written for somebody else.
     *
     * @return array<int, array<string, mixed>>
     */
    private function publicDocuments(): array
    {
        return [
            [
                'slug' => 'what-is-the-platform',
                'section' => 'getting-started',
                'title' => 'ما هي المنصة؟',
                'summary' => 'نظرة عامة على «رحلة المعرفة بمهارات المستقبل» ولمن هي موجّهة.',
                'audiences' => ['public'],
                'tags' => ['journey'],
                'blocks' => [
                    $this->text('p-what-1', <<<'MD'
**رحلة المعرفة بمهارات المستقبل** منصة تعليمية ترافق الطالب في رحلة متدرّجة لبناء المهارات، وتمنح الميسّر والمنسّق أدوات لمتابعة هذه الرحلة وتقييمها.

الفكرة الأساسية بسيطة: الرحلة مقسّمة إلى **محطات**، وكل محطة تحتوي **أنشطة**. الطالب ينجز النشاط، والميسّر يعتمده، فيتقدّم الطالب في المسار ويقترب من **جواز المعرفة**.
MD),
                    $this->image('p-what-2', '/docs-media/public/landing.png', 'الصفحة الرئيسية للمنصة'),
                    $this->text('p-what-3', <<<'MD'
### ماذا تقدّم المنصة؟

- **رحلة مرئية** على شكل خريطة تُظهر أين وصل الطالب وما تبقّى أمامه.
- **تقييمات قبلية وبعدية** تقيس المهارات قبل الرحلة وبعدها لإظهار الأثر.
- **جواز المعرفة والأوسمة** كتتويج للإنجاز.
- **متابعة مباشرة** من الميسّر لكل نشاط يُقدَّم.
- **تقارير** تجمع صورة الأداء على مستوى الطالب والمدرسة.
MD),
                ],
            ],
            [
                'slug' => 'roles-overview',
                'section' => 'getting-started',
                'title' => 'الأدوار في المنصة',
                'summary' => 'من هو الطالب، ومن هو الميسّر، ومن هو المنسّق — وما الذي يستطيع كل منهم عمله.',
                'audiences' => ['public'],
                'tags' => ['users'],
                'blocks' => [
                    $this->text('p-roles-1', <<<'MD'
تعمل المنصة بثلاثة أدوار رئيسية، ولكل دور بوابة دخول ولوحة خاصة به.

### الطالب
صاحب الرحلة. يسجّل الدخول ليتصفّح المحطات، ينجز الأنشطة، يؤدّي التقييمات، ويتابع تقدّمه حتى الحصول على جواز المعرفة.

### الميسّر
المرافق التربوي لمجموعة من الطلاب. يتابع ما يقدّمه طلابه، **يعتمد الأنشطة**، يسجّل الحضور، ويطّلع على تقاريرهم. لكل ميسّر **رابط دعوة** خاص ينضم الطلاب عبره إلى مجموعته مباشرة.

### المنسّق
المشرف على نطاق أوسع — مدارس وأقسام وميسّرين. يدير المدارس والأقسام، يتابع الميسّرين والطلاب، ويطّلع على التقارير المجمّعة.
MD),
                    $this->callout('p-roles-2', 'info', <<<'MD'
لكل دور رابط دخول مستقل: الطالب من `/login`، الميسّر من `/teacher/login`، والمنسّق من `/manager/login`.
MD),
                ],
            ],
            [
                'slug' => 'how-to-start',
                'section' => 'getting-started',
                'title' => 'كيف أبدأ؟',
                'summary' => 'طرق الحصول على حساب حسب دورك، وأول خطوة بعد الدخول.',
                'audiences' => ['public'],
                'tags' => ['account'],
                'blocks' => [
                    $this->text('p-start-1', <<<'MD'
### إن كنت طالبًا
اطلب من ميسّرك **رابط الدعوة** الخاص به، ثم افتحه وأنشئ حسابك. ستنضم إلى مجموعته تلقائيًا وتبدأ رحلتك مباشرة — التفاصيل في مستند «التسجيل عبر رابط الميسّر».

### إن كنت ميسّرًا
أنشئ حساب ميسّر من صفحة **دخول الميسّر** ثم انتظر اعتماد المنسّق أو المشرف، أو اطلب من المنسّق إنشاء حسابك.

### إن كنت منسّقًا
يُنشئ المشرف حسابك ويحدّد نطاق إشرافك من المدارس والأقسام.
MD),
                    $this->callout('p-start-2', 'tip', 'بعد أول تسجيل دخول تظهر جولة تعريفية سريعة تشرح أقسام الشاشة. يمكنك إعادة تشغيلها لاحقًا من زر المساعدة في أعلى الصفحة.'),
                ],
            ],
            [
                'slug' => 'using-the-docs-centre',
                'section' => 'getting-started',
                'title' => 'كيف تستخدم دليل الاستخدام',
                'summary' => 'البحث، سجلّ البحث، والوسوم — للوصول السريع إلى المعلومة.',
                'audiences' => ['public'],
                'tags' => ['journey'],
                'blocks' => [
                    $this->text('d-docs-1', <<<'MD'
دليل الاستخدام مقسّم إلى **أقسام** على يمين الشاشة، وكل قسم يضم مجموعة مستندات. اضغط على أي مستند لعرضه.
MD),
                    $this->image('d-docs-2', '/docs-media/public/docs.png', 'مركز التوثيق: الأقسام والبحث والوسوم'),
                    $this->image('d-docs-2b', '/docs-media/student/mockup-36-docs.webp', 'الدليل بعد تسجيل الدخول: يعرض قسم دورك أنت فقط'),
                    $this->text('d-docs-3', <<<'MD'
### البحث
اكتب في حقل البحث أعلى القائمة وستظهر النتائج فورًا. البحث يشمل **عنوان المستند وملخّصه ونصّه الكامل**، فلا حاجة لتذكّر العنوان بدقة.

### سجلّ البحث
عند الضغط على حقل البحث وهو فارغ تظهر **آخر عمليات البحث** التي قمت بها لتعيد استخدامها بضغطة واحدة. يمكنك مسح السجلّ من زر «مسح السجل».

### الوسوم
الوسوم أسفل حقل البحث تختصر الطريق: اضغط وسمًا مثل **الرحلة** أو **التقييم** لعرض المستندات المرتبطة به فقط. يمكن اختيار أكثر من وسم معًا لتضييق النتائج.
MD),
                    $this->callout('d-docs-4', 'info', 'ما تراه هنا يعتمد على دورك — الطالب يرى دليل الطالب، والميسّر يرى دليله، وهكذا. الروابط قابلة للمشاركة: أي رابط مستند يفتح على المستند نفسه مباشرة.'),
                ],
            ],
        ];
    }

    /** @return array<int, array<string, mixed>> */
    private function studentDocuments(): array
    {
        return [
            [
                'slug' => 'student-register-via-invite',
                'section' => 'student-guide',
                'title' => 'التسجيل عبر رابط الميسّر',
                'summary' => 'أنشئ حسابك وانضم إلى مجموعة ميسّرك في خطوتين.',
                'audiences' => ['students'],
                'tags' => ['account'],
                'blocks' => [
                    $this->text('s-reg-1', <<<'MD'
الطريقة الموصى بها لإنشاء حساب الطالب هي **رابط الدعوة** الذي يشاركه الميسّر. الرابط يربطك بمجموعته تلقائيًا، فلا تحتاج إلى إدخال بيانات المدرسة أو المنطقة يدويًا.

### الخطوة الأولى: افتح الرابط
عند فتح الرابط تظهر صفحة الانضمام، وفيها اسم الميسّر ومدرسته حتى تتأكد أنك في المكان الصحيح.
MD),
                    $this->image('s-reg-2', '/docs-media/student/invite-page.png', 'صفحة الانضمام تعرض اسم الميسّر والمدرسة'),
                    $this->text('s-reg-3', <<<'MD'
### الخطوة الثانية: أدخل بياناتك
اكتب اسمك الكامل وبريدك الإلكتروني وكلمة مرور لا تقل عن 8 أحرف، ثم أكّد كلمة المرور واضغط **إنشاء الحساب والانضمام**.
MD),
                    $this->image('s-reg-4', '/docs-media/student/invite-form.png', 'تعبئة نموذج إنشاء حساب الطالب'),
                    $this->callout('s-reg-5', 'tip', 'بعد الإنشاء يتم تسجيل دخولك مباشرة وتنتقل إلى لوحتك الرئيسية — لا حاجة لتسجيل دخول منفصل في المرة الأولى.'),
                    $this->callout('s-reg-6', 'warning', 'احتفظ ببريدك وكلمة مرورك؛ ستحتاجهما لتسجيل الدخول لاحقًا من صفحة `/login`.'),
                ],
            ],
            [
                'slug' => 'student-dashboard',
                'section' => 'student-guide',
                'title' => 'لوحتي الرئيسية',
                'summary' => 'أول شاشة تراها: تقدّمك، ميسّرك، ودرجتك في لمحة.',
                'audiences' => ['students'],
                'tags' => ['journey'],
                'blocks' => [
                    $this->text('s-dash-1', <<<'MD'
اللوحة الرئيسية تلخّص رحلتك في مكان واحد.
MD),
                    $this->image('s-dash-2', '/docs-media/student/mockup-01-dashboard.webp', 'اللوحة الرئيسية للطالب'),
                    $this->text('s-dash-3', <<<'MD'
### ما الذي تعرضه اللوحة؟

- **أنشطة الرحلة** — إجمالي عدد الأنشطة في رحلتك.
- **درجتي من 100** — مجموع نقاطك الحالي.
- **ميسّري** — اسم الميسّر المسؤول عن متابعتك.
- **حالة الجواز** — هل حصلت على جواز المعرفة أم ما زلت في الطريق إليه.
- **تقدّمي عبر الأيام** — رسم يتابع تقدّمك، ويبدأ بالظهور بعد اعتماد أول نشاط.
- **آخر الأنشطة المعتمدة** — أحدث ما اعتمده لك الميسّر.
MD),
                    $this->callout('s-dash-4', 'info', 'إن كانت اللوحة فارغة في البداية فهذا طبيعي — ستمتلئ تدريجيًا مع اعتماد أنشطتك.'),
                ],
            ],
            [
                'slug' => 'student-journey-map',
                'section' => 'student-guide',
                'title' => 'خريطة الرحلة والمحطات',
                'summary' => 'كيف تقرأ الخريطة، وكيف تنتقل بين المحطات والأنشطة.',
                'audiences' => ['students'],
                'tags' => ['journey', 'activities'],
                'blocks' => [
                    $this->text('s-jour-1', <<<'MD'
**رحلتي** هي قلب المنصة. تُعرض الرحلة كخريطة مرئية تتدرّج فيها المحطات من البداية حتى النهاية.
MD),
                    $this->image('s-jour-2', '/docs-media/student/mockup-02-journey-map.webp', 'عرض الخريطة: المحطات على خريطة الرحلة'),
                    $this->image('s-jour-2b', '/docs-media/student/mockup-03-journey-path.webp', 'عرض المسار: الأنشطة مرتّبة كمخطّط متّصل'),
                    $this->image('s-jour-2c', '/docs-media/student/mockup-04-journey-list.webp', 'عرض القائمة: كل نشاط بحالته ودرجته'),
                    $this->text('s-jour-3', <<<'MD'
### شريط التقدّم
أعلى الصفحة يظهر **التقدّم الإجمالي** بالنقاط وعدد الأنشطة المعتمدة من الإجمالي، مع تنبيه بعدد النقاط المتبقية للحصول على جواز المعرفة.

### ثلاث طرق للعرض
- **الخريطة** — العرض المرئي الكامل للرحلة.
- **المسار** — عرض خطّي مبسّط يوضّح الترتيب.
- **قائمة** — قائمة نصية بكل المحطات والأنشطة، وهي الأسرع للبحث عن نشاط بعينه.

### حالات المحطة
- **أنت هنا** — المحطة التي تعمل عليها الآن.
- **مفتوحة** — يمكنك الدخول إليها والبدء.
- **مقفلة** — تظهر بعلامة قفل، وتُفتح بعد إتمام ما قبلها.
MD),
                    $this->callout('s-jour-4', 'tip', 'اضغط على أي محطة مفتوحة لعرض أنشطتها، ثم اختر النشاط للبدء فيه.'),
                ],
            ],
            [
                'slug' => 'student-activities',
                'section' => 'student-guide',
                'title' => 'الأنشطة وأنواعها',
                'summary' => 'ما الذي يُطلب منك في كل نوع نشاط، وكيف يُعتمد.',
                'audiences' => ['students'],
                'tags' => ['activities', 'attendance', 'compass', 'knowledge-map', 'assessment'],
                'blocks' => [
                    $this->text('s-act-1', <<<'MD'
الأنشطة هي وحدة العمل في الرحلة. تختلف في شكلها لكنها تتبع الدورة نفسها:

1. تفتح النشاط من محطته.
2. تكتب إجابتك أو تنفّذ المطلوب.
3. ترسل النشاط.
4. يراجعه الميسّر ويعتمده — عندها تُحتسب نقاطك ويتقدّم مؤشّر الرحلة.

### حالة النشاط تخبرك أين وصلت

في أعلى يسار كل نشاط شارة تدلّ على حالته: **لم تبدأ**، ثم **جارٍ** بعد حفظ المسودة، ثم **قيد المراجعة** بعد الإرسال، وأخيرًا **معتمدة**. ولاحظ أن صورة النشاط تظهر بالأبيض والأسود قبل الاعتماد، وتعود بألوانها الكاملة بعده.
MD),
                    $this->image('s-act-2', '/docs-media/student/mockup-12-activity-reflection-draft.webp', '١) تكتب إجابتك، ويمكنك حفظها كمسودة والعودة إليها لاحقًا'),
                    $this->image('s-act-3', '/docs-media/student/mockup-13-activity-reflection-submitted.webp', '٢) بعد الإرسال تتحوّل الحالة إلى «قيد المراجعة» ولا يمكن التعديل'),
                    $this->image('s-act-4', '/docs-media/student/mockup-14-activity-reflection-approved.webp', '٣) بعد اعتماد الميسّر تظهر درجتك ويُفتح النشاط التالي'),
                    $this->callout('s-act-5', 'warning', 'بعد إرسال النشاط قد لا تتمكّن من تعديله. راجع إجابتك قبل الإرسال.'),

                    $this->text('s-act-6', <<<'MD'
## أبرز أنواع الأنشطة

### الحضور
لا تفعل فيه شيئًا بنفسك: يسجّل الميسّر حضورك عند اللقاء أو الورشة، وعندها تُحتسب نقاطك. قبل التسجيل تظهر عبارة **لم يتم تسجيل الحضور**.
MD),
                    $this->image('s-act-7', '/docs-media/student/mockup-05-activity-intro-meeting-locked.webp', 'نشاط حضور قبل أن يسجّله الميسّر'),
                    $this->image('s-act-8', '/docs-media/student/mockup-06-activity-intro-meeting-approved.webp', 'النشاط نفسه بعد تسجيل الحضور واعتماده'),
                    $this->image('s-act-9a', '/docs-media/student/mockup-07-activity-ambassadors-council-locked.webp', 'مجلس السفراء قبل تسجيل الحضور'),
                    $this->image('s-act-9b', '/docs-media/student/mockup-08-activity-ambassadors-council-approved.webp', 'مجلس السفراء بعد الاعتماد'),
                    $this->image('s-act-9', '/docs-media/student/mockup-17-activity-workshops-locked.webp', 'ورش التأهيل: مواد الورشة متاحة قبل الحضور وبعده'),
                    $this->image('s-act-9c', '/docs-media/student/mockup-18-activity-workshops-approved.webp', 'ورش التأهيل بعد تسجيل الحضور'),

                    $this->text('s-act-10', <<<'MD'
### التأمّل
تكتب انطباعك أو تجربتك في نص مفتوح. تُحفظ كتابتك أولًا بأول، ويمكنك الحفظ كمسودة ثم الإرسال لاحقًا.
MD),
                    $this->image('s-act-11', '/docs-media/student/mockup-12-activity-reflection-draft.webp', 'مساحات التأمل: مساحة كتابة مفتوحة'),

                    $this->text('s-act-12', <<<'MD'
### القراءة الموجّهة
تراجع نتيجتك في كل مجال مهاري، ثم تكتب **تأملك في المجال** و**أسئلتك واستفساراتك حوله**. أربعة مجالات، ولكل مجال بطاقة مستقلة.
MD),
                    $this->image('s-act-13', '/docs-media/student/mockup-15-activity-guided-reading-draft.webp', 'القراءة الموجّهة: بطاقة لكل مجال مهاري'),
                    $this->image('s-act-13b', '/docs-media/student/mockup-16-activity-guided-reading-submitted.webp', 'القراءة الموجّهة بعد الإرسال وبانتظار الاعتماد'),

                    $this->text('s-act-14', <<<'MD'
### الخطط المهارية
أطول أنشطة الرحلة. يفتح بملخّص نتائج تقييمك، ثم تبني منه خطة من أربعة أقسام: التأمل في النتائج، الأهداف، خطة العمل، والتقويم والمتابعة. تضيف في كل قسم بنودًا وتعدّلها وتحذفها.
MD),
                    $this->image('s-act-15', '/docs-media/student/mockup-19-activity-skill-plan-assessment-summary.webp', 'الخطط المهارية تبدأ بملخّص نتائج تقييمك'),
                    $this->image('s-act-16', '/docs-media/student/mockup-20-activity-skill-plan-sections.webp', 'إضافة بنود الخطة وتعديلها'),
                    $this->image('s-act-17', '/docs-media/student/mockup-21-activity-skill-plan-action-plan.webp', 'خطة العمل وقسم التقويم والمتابعة'),

                    $this->text('s-act-18', <<<'MD'
### الملتقى المجتمعي
نشاط جماعي من خطوتين: تكتب أولًا **توقعاتك من المجتمع**، ثم **تحلّل المجالات الأربعة** من حيث الوصف والاستخدامات والأثر على الفرد والمجتمع.
MD),
                    $this->image('s-act-19', '/docs-media/student/mockup-22-activity-community-step1-expectations.webp', 'الخطوة (أ): توقعاتك من المجتمع'),
                    $this->image('s-act-20', '/docs-media/student/mockup-23-activity-community-step2-domains.webp', 'الخطوة (ب): تحليل المجالات الأربعة'),

                    $this->text('s-act-21', <<<'MD'
### خريطة المعرفة
تختار مهارة واحدة وتفكّكها: مفهومها والهدف منها، القيمة المرتبطة بها، مبادئها الحاكمة، سلوكياتها الناضجة، وسياقات تطبيقها.
MD),
                    $this->image('s-act-22', '/docs-media/student/mockup-24-activity-knowledge-map-step1-expectations.webp', 'الخطوة الأولى: اكتب توقعاتك'),
                    $this->image('s-act-23', '/docs-media/student/mockup-25-activity-knowledge-map-step2-map.webp', 'الخطوة الثانية: بناء خريطة المهارة'),

                    $this->text('s-act-24', <<<'MD'
### البوصلة المهارية
ثلاث خطوات تنتهي بقرار: تختار المهارات التي تميل إليها وتطبّقها فعليًا، ثم تختار **مجالًا واحدًا** — وهو المجال الذي سيصدر فيه جواز المعرفة الخاص بك.
MD),
                    $this->image('s-act-25', '/docs-media/student/mockup-26-activity-compass-step1-intro.webp', 'الخطوة الأولى: مقدّمة البوصلة'),
                    $this->image('s-act-26', '/docs-media/student/mockup-27-activity-compass-step2-orientation.webp', 'الخطوة الثانية: توجّهك المهاري'),
                    $this->image('s-act-27', '/docs-media/student/mockup-28-activity-compass-step3-future-path.webp', 'الخطوة الثالثة: اختيار المجال والمسار المستقبلي'),
                    $this->image('s-act-28', '/docs-media/student/mockup-29-activity-compass-submitted.webp', 'البوصلة بعد الإرسال وبانتظار اعتماد الميسّر'),

                    $this->text('s-act-29', <<<'MD'
### التقييم (القياس القبلي والبعدي)
قياس لمهاراتك عبر أسئلة موزّعة على المجالات. تبدأه من داخل النشاط بزر **ابدأ التقييم**، وتُحفظ إجاباتك أولًا بأول، ثم تؤكّد التسليم النهائي.

يوجد **قياس قبلي** في بداية الرحلة و**قياس بعدي** في نهايتها، والفرق بينهما هو أثر الرحلة عليك.
MD),
                    $this->image('s-act-30', '/docs-media/student/mockup-09-activity-pre-assessment-start.webp', 'القياس المهاري القبلي قبل البدء'),
                    $this->image('s-act-31', '/docs-media/student/mockup-10-assessment-questions.webp', 'أثناء التقييم: خمسة خيارات لكل عبارة'),
                    $this->image('s-act-32', '/docs-media/student/mockup-11-assessment-submit-dialog.webp', 'تأكيد التسليم النهائي — بعده لا يمكن تعديل الإجابات'),
                    $this->image('s-act-33', '/docs-media/student/mockup-30-activity-post-assessment-start.webp', 'القياس المهاري البعدي في نهاية الرحلة'),

                    $this->callout('s-act-34', 'tip', 'لا تتعجّل القياس البعدي — أدّه بعد إتمام أنشطة الرحلة ليعكس تطوّرك الحقيقي.'),
                    $this->callout('s-act-35', 'info', 'بعض الأنشطة تُعتمد تلقائيًا، وبعضها يحتاج اعتماد الميسّر — يظهر ذلك في حالة النشاط بعد الإرسال.'),
                ],
            ],
            [
                'slug' => 'student-assessments',
                'section' => 'student-guide',
                'title' => 'التقييمات القبلية والبعدية',
                'summary' => 'كيف تؤدّي التقييم وتقرأ نتيجتك.',
                // Retired: the pre/post assessment is an activity inside the journey, and
                // student-activities now covers it with the real screens. Kept as an
                // unpublished row rather than deleted, so restoring it is a one-word edit.
                'audiences' => [],
                'tags' => ['assessment'],
                'blocks' => [
                    $this->text('s-ass-1', <<<'MD'
التقييم يقيس مهاراتك عبر مجموعة أسئلة موزّعة على المجالات المهارية. عادة يوجد **تقييم قبلي** في بداية الرحلة و**تقييم بعدي** في نهايتها، والفرق بينهما هو أثر الرحلة عليك.
MD),
                    $this->image('s-ass-2', '/docs-media/student/assessments.png', 'قائمة التقييمات المتاحة'),
                    $this->text('s-ass-3', <<<'MD'
### أثناء التقييم
- تُحفظ إجاباتك أولًا بأول، فانقطاع الاتصال لا يعني ضياع ما أجبت عنه.
- يمكنك التنقّل بين الأسئلة قبل الإرسال النهائي.
- بعد الإرسال تُحتسب النتيجة وتظهر صفحة النتائج.

### نتائجي
من **تقييماتي** تجد محاولاتك السابقة ونتيجة كل منها، مع توزيع درجاتك على المجالات المهارية.
MD),
                    $this->image('s-ass-4', '/docs-media/student/my-assessments.png', 'سجل محاولات التقييم ونتائجها'),
                    $this->callout('s-ass-5', 'tip', 'لا تتعجّل التقييم البعدي — أدّه بعد إتمام أنشطة الرحلة ليعكس تطوّرك الحقيقي.'),
                ],
            ],
            [
                'slug' => 'student-grades',
                'section' => 'student-guide',
                'title' => 'درجاتي',
                'summary' => 'من أين تأتي النقاط وكيف تُحتسب.',
                // Retired: points are shown on the journey itself (per activity, and on the
                // progress bar), so a separate grades document duplicated it. Unpublished,
                // not deleted — see student-assessments above.
                'audiences' => [],
                'tags' => ['assessment', 'journey'],
                'blocks' => [
                    $this->text('s-grade-1', <<<'MD'
صفحة **درجاتي** تجمع نقاطك من الأنشطة المعتمدة والتقييمات في مكان واحد، وتوضّح نصيب كل نشاط من المجموع.
MD),
                    $this->image('s-grade-2', '/docs-media/student/grades.png', 'صفحة الدرجات'),
                    $this->callout('s-grade-3', 'info', 'النقاط لا تُحتسب إلا بعد **اعتماد** الميسّر للنشاط. إن أرسلت نشاطًا ولم تتغيّر درجتك فهو غالبًا ما زال بانتظار المراجعة.'),
                ],
            ],
            [
                'slug' => 'student-passport-badges',
                'section' => 'student-guide',
                'title' => 'جواز المعرفة والأوسمة',
                'summary' => 'شرط الحصول على الجواز، وكيف تعرضه أو تشاركه.',
                'audiences' => ['students'],
                'tags' => ['passport', 'badges'],
                'blocks' => [
                    $this->text('s-pass-1', <<<'MD'
**جواز المعرفة** هو التتويج الرسمي لرحلتك. تحصل عليه عند بلوغ النقاط المطلوبة من الأنشطة المعتمدة.
MD),
                    $this->image('s-pass-2', '/docs-media/student/mockup-33-passport.webp', 'صفحة جواز المعرفة'),
                    $this->image('s-pass-2b', '/docs-media/student/mockup-34-passport-pdf.webp', 'ملف الجواز بصيغة PDF بعد تنزيله'),
                    $this->text('s-pass-3', <<<'MD'
### ماذا يحمل الجواز؟
يعرض اسمك ومجالك المهاري الأبرز وتاريخ الحصول عليه، بتصميم خاص بالرحلة.

### الأوسمة
إلى جانب الجواز هناك **أوسمة** تُمنح على إنجازات محدّدة، مثل شارة المؤثّر. تظهر أوسمتك في صفحة الاحتفاءات وفي بطاقتك لدى الميسّر.

### المشاركة
للجواز رابط عام يمكن مشاركته للاطّلاع عليه دون تسجيل دخول، ويمكن تنزيله كملف.
MD),
                    $this->callout('s-pass-4', 'tip', 'إن لم تحصل على الجواز بعد، يعرض لك شريط التقدّم في صفحة الرحلة عدد النقاط المتبقية بالضبط.'),
                ],
            ],
            [
                'slug' => 'student-achievements',
                'section' => 'student-guide',
                'title' => 'الاحتفاءات والإنجازات',
                'summary' => 'سجلّ ما أنجزته خلال الرحلة.',
                'audiences' => ['students'],
                'tags' => ['badges'],
                'blocks' => [
                    $this->text('s-ach-1', <<<'MD'
تجمع صفحة **الاحتفاءات** كل ما حقّقته: الأوسمة التي نلتها، والمحطات التي أتممتها، واللحظات المميّزة في رحلتك.
MD),
                    $this->image('s-ach-2', '/docs-media/student/mockup-31-journey-celebration-dialog.webp', 'رسالة الاحتفاء تظهر مرة واحدة عند استحقاق الجواز والوسام'),
                    $this->image('s-ach-2b', '/docs-media/student/mockup-32-achievements.webp', 'صفحة الاحتفاءات والإنجازات'),
                    $this->callout('s-ach-3', 'info', 'عند تحقيق إنجاز جديد تظهر لك رسالة احتفاء مباشرة أثناء التصفّح.'),
                ],
            ],
            [
                'slug' => 'student-workshops',
                'section' => 'student-guide',
                'title' => 'المادة الإثرائية',
                'summary' => 'مواد داعمة: مقالات، ملفات، فيديو، وبودكاست.',
                'audiences' => ['students'],
                'tags' => ['workshops'],
                'blocks' => [
                    $this->text('s-work-1', <<<'MD'
**المادة الإثرائية** مكتبة يضيفها المشرف لدعم رحلتك: مقالات مكتوبة، ملفات للتنزيل، مقاطع فيديو، وحلقات صوتية.
MD),
                    $this->image('s-work-2', '/docs-media/student/mockup-35-workshops.webp', 'مكتبة المادة الإثرائية مع مرشّحات المجال والنوع'),
                    $this->callout('s-work-3', 'tip', 'استخدم حقل البحث أعلى المكتبة للوصول السريع إلى مادة بعينها.'),
                ],
            ],
            [
                // Slug kept as-is on purpose: it is the key updateOrCreate matches
                // on, and shared /docs?doc=student-my-teacher links stay valid.
                'slug' => 'student-my-teacher',
                'section' => 'student-guide',
                'title' => 'المحادثات',
                'summary' => 'راسل ميسّرك مباشرة من داخل المنصة.',
                'audiences' => ['students'],
                'tags' => ['messages', 'users'],
                'blocks' => [
                    $this->text('s-teach-1', <<<'MD'
صفحة **المحادثات** هي قناة التواصل المباشر بينك وبين ميسّرك داخل المنصة. لديك محادثة واحدة دائمة معه، فلا حاجة لإنشاء محادثة جديدة في كل مرّة.
MD),
                    $this->image('s-teach-2', '/docs-media/student/mockup-38-chat.webp', 'محادثتك مع الميسّر: نص، ومرفقات، ورسائل صوتية'),
                    $this->text('s-teach-3', <<<'MD'
### ما الذي تعرضه الصفحة؟

- **اسم الميسّر** في أعلى المحادثة، وتحته صفته «ميسّرك».
- **سجلّ الرسائل** بينكما مرتّبًا من الأقدم إلى الأحدث.
- **حقل الكتابة** في الأسفل لإرسال رسالة جديدة.

إن لم تكن قد راسلت ميسّرك من قبل، ستظهر عبارة «ابدأ المحادثة» — اكتب أوّل رسالة في الحقل بالأسفل.

### ماذا يمكنك أن ترسل؟

إلى جانب النص، تتيح لك أدوات الحقل السفلي إرسال:

- **تسجيل صوتي** من أيقونة المايكروفون.
- **صورة** من أيقونة الصورة.
- **ملفًا مرفقًا** من أيقونة المشبك.
- **رمزًا تعبيريًا** من أيقونة الوجه.
MD),
                    $this->callout('s-teach-4', 'tip', 'يظهر بجانب رسائلك مؤشّر يوضّح ما إذا اطّلع عليها الميسّر، ويصلك تنبيه صوتي عند وصول ردّه. يمكنك إيقاف الصوت من زرّ «كتم كل الأصوات» أعلى الصفحة.'),
                    $this->text('s-teach-5', <<<'MD'
### متى تستخدم المحادثة؟

الميسّر هو من يراجع أنشطتك ويعتمدها، ويسجّل حضورك، ويطّلع على تقاريرك. فإن كان لديك سؤال عن نشاط أو درجة أو خطوة لم تتّضح لك، فهو المرجع الأوّل.
MD),
                    $this->callout('s-teach-6', 'info', 'المحادثة مخصّصة للتواصل التربوي مع ميسّرك فقط، ولا يمكنك عبرها مراسلة بقيّة الطلاب.'),
                ],
            ],
            [
                'slug' => 'student-notifications',
                'section' => 'student-guide',
                'title' => 'الإشعارات',
                'summary' => 'تنبيهات الاعتماد والإنجازات والمستجدّات.',
                'audiences' => ['students'],
                'tags' => ['notifications'],
                'blocks' => [
                    $this->text('s-notif-1', <<<'MD'
تصلك إشعارات عند اعتماد نشاط، أو الحصول على وسام أو جواز، أو إسناد مهمة جديدة إليك. الجرس في أعلى الصفحة يعرض عدد غير المقروء.
MD),
                    $this->image('s-notif-2', '/docs-media/student/mockup-37-notifications.webp', 'صفحة الإشعارات: اعتماد الأنشطة وإصدار الجواز والوسام'),
                ],
            ],
            [
                'slug' => 'student-profile',
                'section' => 'student-guide',
                'title' => 'حسابي وبياناتي',
                'summary' => 'تعديل بياناتك وتغيير كلمة المرور.',
                'audiences' => ['students'],
                'tags' => ['account'],
                'blocks' => [
                    $this->text('s-prof-1', <<<'MD'
من **الملف الشخصي** يمكنك تحديث اسمك ورقم جوالك وبيانات مدرستك، وتغيير كلمة المرور من التبويب المخصّص لذلك.
MD),
                    $this->image('s-prof-2', '/docs-media/student/mockup-39-profile-personal.webp', 'البيانات الشخصية في الملف الشخصي'),
                    $this->image('s-prof-2b', '/docs-media/student/mockup-40-profile-password.webp', 'تبويب كلمة المرور لتغييرها'),
                    $this->callout('s-prof-3', 'warning', 'لا يمكن تغيير البريد الإلكتروني بنفسك لأنه معرّف الدخول. راجع ميسّرك أو المشرف عند الحاجة لتغييره.'),
                ],
            ],
        ];
    }

    /** @return array<int, array<string, mixed>> */
    private function teacherDocuments(): array
    {
        return [
            [
                'slug' => 'teacher-dashboard',
                'section' => 'teacher-guide',
                'title' => 'لوحة الميسّر',
                'summary' => 'نظرة سريعة على مجموعتك وما ينتظر مراجعتك.',
                'audiences' => ['teachers'],
                'tags' => ['journey'],
                'blocks' => [
                    $this->text('t-dash-1', <<<'MD'
بعد الدخول من `/teacher/login` تفتح لوحة الميسّر، وهي نقطة الانطلاق لمتابعة طلابك.
MD),
                    $this->image('t-dash-2', '/docs-media/teacher/dashboard.png', 'اللوحة الرئيسية للميسّر'),
                    $this->text('t-dash-3', <<<'MD'
تعرض اللوحة عدد طلابك، وحالة تقدّمهم، وما ينتظر اعتمادك من أنشطة. القائمة الجانبية تنقلك بين الطلاب والرحلة وقائمة الاعتماد والتقارير.
MD),
                ],
            ],
            [
                'slug' => 'teacher-invite-link',
                'section' => 'teacher-guide',
                'title' => 'رابط الدعوة وإضافة الطلاب',
                'summary' => 'ثلاث طرق لضم الطلاب إلى مجموعتك.',
                'audiences' => ['teachers'],
                'tags' => ['users', 'account'],
                'blocks' => [
                    $this->text('t-inv-1', <<<'MD'
### 1) رابط الدعوة (الأسرع)
لكل ميسّر **رابط دعوة** خاص. شاركه مع طلابك؛ من يفتحه وينشئ حسابه ينضم إلى مجموعتك تلقائيًا بلا خطوات إضافية منك.

### 2) إضافة طالب يدويًا
من صفحة **طلابي** اضغط **إضافة طالب** وأدخل بياناته.

### 3) استيراد من ملف Excel
لإضافة دفعة كاملة: نزّل النموذج من زر **تحميل النموذج**، املأه، ثم ارفعه من **استيراد Excel**.
MD),
                    $this->image('t-inv-2', '/docs-media/teacher/students.png', 'صفحة طلابي وأدوات الإضافة والاستيراد'),
                    $this->callout('t-inv-3', 'info', 'لكل ميسّر عدد مقاعد محدود لطلابه. يظهر المتبقّي منها بجانب رابط الدعوة.'),
                ],
            ],
            [
                'slug' => 'teacher-students',
                'section' => 'teacher-guide',
                'title' => 'متابعة الطلاب',
                'summary' => 'قائمة طلابك وما يمكنك فعله لكل طالب.',
                'audiences' => ['teachers'],
                'tags' => ['users', 'journey'],
                'blocks' => [
                    $this->text('t-stu-1', <<<'MD'
تعرض صفحة **طلابي** كل طالب في مجموعتك مع مدرسته ومنطقته ومساره ودوره المهاري، إضافة إلى إنجازاته من جواز وأوسمة.

لكل صف أزرار سريعة:

- **الرحلة** — لفتح رحلة الطالب ومتابعة أنشطته محطة بمحطة.
- **مراسلة** — لبدء محادثة معه.
- **عرض** — لبطاقة الطالب الكاملة.
MD),
                    $this->image('t-stu-2', '/docs-media/teacher/students.png', 'قائمة الطلاب وأزرار المتابعة'),
                    $this->callout('t-stu-3', 'tip', 'استخدم حقل البحث أعلى القائمة للوصول إلى طالب بالاسم أو البريد بدل التنقّل بين الصفحات.'),
                ],
            ],
            [
                'slug' => 'teacher-approval-queue',
                'section' => 'teacher-guide',
                'title' => 'اعتماد الأنشطة وقائمة المراجعة',
                'summary' => 'أهم مهامك اليومية: مراجعة ما يرسله الطلاب واعتماده.',
                'audiences' => ['teachers'],
                'tags' => ['activities', 'attendance', 'compass', 'knowledge-map'],
                'blocks' => [
                    $this->text('t-queue-1', <<<'MD'
كل نشاط يرسله الطالب ينتظر قرارك. **سلسلة المهام** تجمع هذه الأنشطة في مكان واحد بدل البحث عنها داخل رحلة كل طالب، ويظهر عددها على الزر في لوحة الرحلة.
MD),
                    $this->image('t-queue-2', '/docs-media/teacher/mockup-02-task-queue-attendance-intro.webp', 'سلسلة المهام: مهمة واحدة بانتظار تسجيل الحضور'),
                    $this->text('t-queue-3', <<<'MD'
### دورة الاعتماد
1. افتح النشاط لقراءة إجابة الطالب.
2. قيّمه وفق معايير النشاط المعروضة أمامك.
3. اعتمده أو أعده للطالب مع ملاحظتك.

بمجرد الاعتماد تُحتسب نقاط الطالب ويتقدّم مؤشّر رحلته.

في أسفل كل مراجعة يوجد **القرار**: تختار **مستوى الاعتماد** (مؤثر أو عادي، ولكل نشاط سقف نقاطه)، وتكتب **ملاحظة توجيه** اختيارية تصل إلى الطالب وحده، ثم تضغط **اعتماد** أو **طلب مراجعة**.
MD),
                    $this->image('t-queue-3b', '/docs-media/teacher/mockup-07-submission-review-reflection.webp', 'مراجعة نشاط تأمّل: معايير النشاط، ثم تقديم الطالب، ثم القرار'),

                    $this->text('t-queue-4', <<<'MD'
### الحضور
في أنشطة الحضور لا يرسل الطالب شيئًا: تفتح **كشف الحضور** من سلسلة المهام، وتحدّد الحاضرين — فرديًا أو بزرّي **تحديد الكل حاضر** و**تحديد الكل غائب** — ثم تحفظ. الحفظ هو ما يمنح النقاط ويفتح النشاط التالي.
MD),
                    $this->image('t-queue-4b', '/docs-media/teacher/mockup-03-attendance-roster-intro-saved.webp', 'كشف حضور اللقاء التعريفي بعد حفظه'),
                    $this->image('t-queue-4c', '/docs-media/teacher/mockup-04-task-queue-attendance-council.webp', 'سلسلة المهام وقد انتقلت إلى نشاط الحضور التالي'),
                    $this->image('t-queue-4d', '/docs-media/teacher/mockup-05-attendance-roster-council-saved.webp', 'كشف حضور مجلس السفراء'),
                    $this->image('t-queue-4e', '/docs-media/teacher/mockup-06-attendance-roster-workshop-saved.webp', 'كشف حضور ورش التأهيل'),

                    $this->text('t-queue-5', <<<'MD'
### ما الذي تراه في كل نوع نشاط

تختلف شاشة المراجعة بحسب النشاط، لكن القرار في أسفلها واحد دائمًا.
MD),
                    $this->image('t-queue-5a', '/docs-media/teacher/mockup-08-submission-review-guided-reading.webp', 'القراءة الموجّهة: تأمّل الطالب وأسئلته في كل مجال'),
                    $this->image('t-queue-5b', '/docs-media/teacher/mockup-09-submission-review-guided-reading-decision.webp', 'بقية المجالات ثم القرار'),
                    $this->image('t-queue-5c', '/docs-media/teacher/mockup-10-submission-review-skill-plan.webp', 'الخطط المهارية تبدأ بملخّص نتائج تقييم الطالب'),
                    $this->image('t-queue-5d', '/docs-media/teacher/mockup-11-submission-review-skill-plan-decision.webp', 'قسم التقويم والمتابعة ثم القرار'),
                    $this->image('t-queue-5e', '/docs-media/teacher/mockup-12-submission-review-community.webp', 'الملتقى المجتمعي: توقعات الطالب وتحليله للمجالات'),
                    $this->image('t-queue-5f', '/docs-media/teacher/mockup-13-submission-review-community-decision.webp', 'اختيار مستوى الاعتماد للملتقى المجتمعي'),
                    $this->image('t-queue-5g', '/docs-media/teacher/mockup-14-submission-review-knowledge-map.webp', 'خريطة المعرفة: المهارة وقيمتها ومبادئها وسلوكياتها'),
                    $this->image('t-queue-5h', '/docs-media/teacher/mockup-15-submission-review-compass.webp', 'البوصلة المهارية: توجّه الطالب ومساره المستقبلي'),

                    $this->callout('t-queue-6', 'warning', 'اعتماد **البوصلة المهارية** هو ما يُصدر جواز المعرفة للطالب في المجال الذي اختاره، فراجعها بعناية قبل اعتمادها.'),
                    $this->text('t-queue-7', <<<'MD'
### عندما تنتهي
حين لا يتبقّى شيء بانتظارك تظهر سلسلة المهام فارغة — وهذا يعني أن كل طلابك على المسار.
MD),
                    $this->image('t-queue-8', '/docs-media/teacher/mockup-16-task-queue-empty.webp', 'سلسلة المهام بعد إنهاء كل المراجعات'),
                    $this->callout('t-queue-9', 'warning', 'الاعتماد يحرّك تقدّم الطالب ونقاطه، فتحقّق من الإجابة قبل اعتمادها.'),
                ],
            ],
            [
                'slug' => 'teacher-journey',
                'section' => 'teacher-guide',
                'title' => 'متابعة الرحلة ومعاينتها',
                'summary' => 'اعرف أين وصل طلابك، واستعرض الرحلة كما يراها الطالب.',
                'audiences' => ['teachers'],
                'tags' => ['journey'],
                'blocks' => [
                    $this->text('t-jour-1', <<<'MD'
صفحة **الرحلة** تعرض محطات الرحلة وأنشطتها وحالة تقدّم طلابك فيها.
MD),
                    $this->image('t-jour-2', '/docs-media/teacher/mockup-01-journey-dashboard.webp', 'لوحة الرحلة: من حصل على الجواز والوسام، والتوزيع حسب المجال، وجدول تقدّم كل طالب'),
                    $this->text('t-jour-3', <<<'MD'
### معاينة الرحلة
تعرض لك **معاينة الرحلة** المسار كما يظهر للطالب تمامًا — مفيدة قبل شرح خطوة له، أو للتأكّد من ترتيب المحطات.
MD),
                    $this->image('t-jour-4', '/docs-media/teacher/roadmap.png', 'معاينة الرحلة كما يراها الطالب'),
                ],
            ],
            [
                'slug' => 'teacher-workshops',
                'section' => 'teacher-guide',
                'title' => 'المادة الإثرائية للميسّر',
                'summary' => 'المكتبة الداعمة المتاحة لك ولطلابك.',
                'audiences' => ['teachers'],
                'tags' => ['workshops'],
                'blocks' => [
                    $this->text('t-work-1', <<<'MD'
تتيح لك **المادة الإثرائية** الاطّلاع على المواد الداعمة نفسها المتاحة للطلاب، لتستخدمها في اللقاءات أو توجّه طلابك إليها.
MD),
                    $this->image('t-work-2', '/docs-media/teacher/workshops.png', 'المادة الإثرائية في حساب الميسّر'),
                ],
            ],
            [
                'slug' => 'teacher-messages',
                'section' => 'teacher-guide',
                'title' => 'المحادثات',
                'summary' => 'قناتك المباشرة مع كل طالب من طلابك.',
                'audiences' => ['teachers'],
                'tags' => ['messages'],
                'blocks' => [
                    $this->text('t-msg-1', <<<'MD'
لكل طالب من طلابك **محادثة خاصة** معك، تُنشأ تلقائيًا — لا تحتاج إلى إنشائها ولا يمكن حذفها. تفتح **المحادثات** من القائمة الجانبية أو من أيقونة المحادثة في الأعلى.

على اليمين قائمة طلابك مع آخر رسالة وعدد غير المقروء، وعليها مربّع بحث. اختر طالبًا لفتح محادثته.
MD),
                    $this->image('t-msg-2', '/docs-media/teacher/mockup-17-chat-no-conversation.webp', 'قائمة المحادثات قبل اختيار طالب — والطلاب الذين لم تبدأ محادثتهم بعد يظهرون في قسم مستقل'),
                    $this->text('t-msg-3', <<<'MD'
### داخل المحادثة
تكتب رسالة نصية، أو ترفق ملفًا أو صورة، أو تسجّل **رسالة صوتية**. تظهر أوقات الرسائل وعلامة الاستلام أمام رسائلك أنت.
MD),
                    $this->image('t-msg-4', '/docs-media/teacher/mockup-18-chat-conversation.webp', 'محادثة مفتوحة مع طالبة، وأسفلها صندوق الكتابة والمرفقات'),
                    $this->callout('t-msg-5', 'tip', 'زر **كتم كل الأصوات** أعلى الصفحة يوقف نغمات الرسائل دون أن يمنع وصولها.'),
                ],
            ],
            [
                'slug' => 'teacher-reports',
                'section' => 'teacher-guide',
                'title' => 'تقارير الميسّر',
                'summary' => 'صورة مجمّعة عن أداء مجموعتك.',
                'audiences' => ['teachers'],
                'tags' => ['reports'],
                'blocks' => [
                    $this->text('t-rep-1', <<<'MD'
تعرض **التقارير** أداء طلابك مجتمعين: نسب الإنجاز، الأنشطة المعتمدة، ونتائج التقييمات — لرصد من يحتاج متابعة إضافية.
MD),
                    $this->image('t-rep-2', '/docs-media/teacher/reports.png', 'تقارير الميسّر'),
                ],
            ],
            [
                'slug' => 'teacher-account',
                'section' => 'teacher-guide',
                'title' => 'الإشعارات وحساب الميسّر',
                'summary' => 'تنبيهاتك وبياناتك الشخصية.',
                'audiences' => ['teachers'],
                'tags' => ['notifications', 'account'],
                'blocks' => [
                    $this->text('t-acc-1', <<<'MD'
تصلك **إشعارات** عند إرسال طالب لنشاط جديد أو انضمام طالب إلى مجموعتك أو إسناد مهمة إليك.
MD),
                    $this->image('t-acc-2', '/docs-media/teacher/notifications.png', 'إشعارات الميسّر'),
                    $this->text('t-acc-3', <<<'MD'
ومن **الملف الشخصي** تحدّث بياناتك وتغيّر كلمة المرور.
MD),
                    $this->image('t-acc-4', '/docs-media/teacher/profile.png', 'الملف الشخصي للميسّر'),
                ],
            ],
        ];
    }

    /** @return array<int, array<string, mixed>> */
    private function managerDocuments(): array
    {
        return [
            [
                'slug' => 'manager-dashboard',
                'section' => 'manager-guide',
                'title' => 'لوحة المنسّق',
                'summary' => 'نظرة عامة على نطاق إشرافك.',
                'audiences' => ['managers'],
                'tags' => ['reports'],
                'blocks' => [
                    $this->text('m-dash-1', <<<'MD'
بعد الدخول من `/manager/login` تفتح لوحة المنسّق، وتلخّص نطاق إشرافك: المدارس والأقسام والميسّرين والطلاب.
MD),
                    $this->image('m-dash-2', '/docs-media/manager/dashboard.png', 'اللوحة الرئيسية للمنسّق'),
                ],
            ],
            [
                'slug' => 'manager-schools-departments',
                'section' => 'manager-guide',
                'title' => 'المدارس والأقسام',
                'summary' => 'إدارة البنية التعليمية ضمن نطاقك.',
                'audiences' => ['managers'],
                'tags' => ['schools'],
                'blocks' => [
                    $this->text('m-sch-1', <<<'MD'
من **المدارس** تضيف مدارس نطاقك وتعدّل بياناتها.
MD),
                    $this->image('m-sch-2', '/docs-media/manager/schools.png', 'إدارة المدارس'),
                    $this->text('m-sch-3', <<<'MD'
ومن **الأقسام** تنظّم الأقسام التابعة لإدارة التعليم.
MD),
                    $this->image('m-sch-4', '/docs-media/manager/departments.png', 'إدارة الأقسام'),
                    $this->callout('m-sch-5', 'info', 'ترتبط بيانات المدرسة والمنطقة بحسابات الميسّرين والطلاب، لذا يفضّل ضبطها قبل إضافة المستخدمين.'),
                ],
            ],
            [
                'slug' => 'manager-teachers',
                'section' => 'manager-guide',
                'title' => 'الميسّرون واعتماد حساباتهم',
                'summary' => 'إضافة الميسّرين ومتابعة مجموعاتهم.',
                'audiences' => ['managers'],
                'tags' => ['users'],
                'blocks' => [
                    $this->text('m-teach-1', <<<'MD'
تعرض صفحة **الميسّرون** كل ميسّر في نطاقك مع مدرسته وعدد طلابه. من هنا تضيف ميسّرًا جديدًا أو تعتمد حسابًا سجّل بنفسه، وتفعّل الحسابات أو توقفها.
MD),
                    $this->image('m-teach-2', '/docs-media/manager/teachers.png', 'إدارة الميسّرين'),
                    $this->callout('m-teach-3', 'warning', 'الميسّر غير المفعّل لا يستطيع الدخول ولا اعتماد أنشطة طلابه.'),
                ],
            ],
            [
                'slug' => 'manager-students',
                'section' => 'manager-guide',
                'title' => 'الطلاب في نطاقك',
                'summary' => 'متابعة الطلاب وإسنادهم إلى الميسّرين.',
                'audiences' => ['managers'],
                'tags' => ['users'],
                'blocks' => [
                    $this->text('m-stu-1', <<<'MD'
تجمع صفحة **الطلاب** كل طلاب نطاقك مع مدارسهم والميسّر المسؤول عن كل منهم، ويمكنك البحث فيهم وتعديل إسنادهم.
MD),
                    $this->image('m-stu-2', '/docs-media/manager/students.png', 'إدارة الطلاب'),
                ],
            ],
            [
                'slug' => 'manager-journey',
                'section' => 'manager-guide',
                'title' => 'متابعة الرحلة',
                'summary' => 'قراءة تقدّم الرحلة على مستوى النطاق.',
                'audiences' => ['managers'],
                'tags' => ['journey'],
                'blocks' => [
                    $this->text('m-jour-1', <<<'MD'
تعرض **الرحلة** حالة التقدّم على مستوى نطاقك بدل طالب واحد، لتعرف أي المدارس أو المجموعات تحتاج دعمًا.
MD),
                    $this->image('m-jour-2', '/docs-media/manager/journey.png', 'متابعة الرحلة من حساب المنسّق'),
                ],
            ],
            [
                'slug' => 'manager-reports',
                'section' => 'manager-guide',
                'title' => 'التقارير وروابط التقارير',
                'summary' => 'التقارير المجمّعة ومشاركتها.',
                'audiences' => ['managers'],
                'tags' => ['reports'],
                'blocks' => [
                    $this->text('m-rep-1', <<<'MD'
تعرض **التقارير** أداء نطاقك: الإنجاز، الأنشطة المعتمدة، ونتائج التقييمات.
MD),
                    $this->image('m-rep-2', '/docs-media/manager/reports.png', 'تقارير المنسّق'),
                    $this->text('m-rep-3', <<<'MD'
أما **روابط التقارير** فهي روابط جاهزة يضيفها المشرف للوصول السريع إلى لوحات أو ملفات خارجية مرتبطة بالبرنامج.
MD),
                    $this->image('m-rep-4', '/docs-media/manager/report-links.png', 'روابط التقارير'),
                ],
            ],
            [
                'slug' => 'manager-notifications',
                'section' => 'manager-guide',
                'title' => 'إشعارات المنسّق',
                'summary' => 'ما الذي تُنبَّه إليه.',
                'audiences' => ['managers'],
                'tags' => ['notifications'],
                'blocks' => [
                    $this->text('m-notif-1', <<<'MD'
تصلك إشعارات عند تسجيل ميسّر جديد بانتظار الاعتماد، وعند المستجدّات المتعلّقة بنطاقك.
MD),
                    $this->image('m-notif-2', '/docs-media/manager/notifications.png', 'إشعارات المنسّق'),
                ],
            ],
        ];
    }
}
