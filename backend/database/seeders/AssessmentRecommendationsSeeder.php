<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class AssessmentRecommendationsSeeder extends Seeder
{
    // Old type mapping: assessment/category → map by level_id; practical → same level
    // level_id 1=منخفض → improvement | 2=متوسط → maintenance | 3=مرتفع → excellence
    private function mapType(int $levelId): string
    {
        return match ($levelId) {
            1 => 'improvement',
            2 => 'maintenance',
            3 => 'excellence',
            default => 'improvement',
        };
    }

    public function run(): void
    {
        $rows = [
            ['id' =>  1, 'level_id' => 1, 'assessment_id' => 1, 'category_id' => null, 'skill_id' => null,
             'title_ar' => 'لدى الطالب محدودية في مهارات المستقبل', 'title_en' => 'Student has limited future skills',
             'body_ar' => 'لدى الطالب محدودية في امتلاك مهارات المستقبل، حيث يواجه صعوبات واضحة في اكتساب مهارات المستقبل الأساسية وتوظيفها. كما يظهر محدودية في التكيف مع المستجدات، والتفكير التحليلي أو الإبداعي، وضعفًا في التفاعل الاجتماعي والرقمي، ويمكن له تنمية مهاراته من خلال العمل على المجالات التي يظهر قصورًا واضحًا فيها.',
             'created_at' => '2025-09-13 17:44:29', 'updated_at' => '2025-09-13 19:29:40'],
            ['id' =>  2, 'level_id' => 1, 'assessment_id' => 1, 'category_id' => 1, 'skill_id' => null,
             'title_ar' => 'ضعف في التحليل النقدي وحل المشكلات', 'title_en' => 'Weakness in critical thinking and problem solving',
             'body_ar' => 'يظهر الطالب محدودية في التحليل وحل المشكلات، ويميل إلى الاعتماد على حلول جاهزة بدلاً من توليد أفكار جديدة. يعاني من صعوبة في تقييم المعلومات نقديًا أو التمييز بين الحجج القوية والضعيفة؛ مما قد يقوده إلى اتخاذ قرارات متسرعة أو غير مدروسة.',
             'created_at' => '2025-09-13 19:30:10', 'updated_at' => '2025-09-13 19:30:10'],
            ['id' =>  3, 'level_id' => 1, 'assessment_id' => 1, 'category_id' => 2, 'skill_id' => null,
             'title_ar' => 'ضعف في المهارات الرقمية', 'title_en' => 'Weakness in digital skills',
             'body_ar' => 'يظهر الطالب ضعفًا في التعامل مع التقنية وإدارة البيانات والمعلومات، وقد يفتقر إلى الوعي بالاستخدام الآمن والمسؤول للتقنية. يقتصر توظيفه للأدوات الرقمية على الاستخدام الترفيهي أو البسيط، من دون استثمارها في التعلم أو الإنتاجية.',
             'created_at' => '2025-09-13 19:30:20', 'updated_at' => '2025-09-13 19:30:20'],
            ['id' =>  4, 'level_id' => 1, 'assessment_id' => 1, 'category_id' => 3, 'skill_id' => null,
             'title_ar' => 'ضعف في المهارات الشخصية', 'title_en' => 'Weakness in personal skills',
             'body_ar' => 'يظهر الطالب ضعفًا في المرونة والانضباط، وقد يفتقر إلى الدافعية الذاتية أو المبادرة في المواقف التعليمية. يتعامل مع التعلم المستمر كواجب أكثر منه فرصة للتطوير؛ مما يحدّ من استعداده لمتطلبات المستقبل.',
             'created_at' => '2025-09-13 19:30:30', 'updated_at' => '2025-09-13 19:30:30'],
            ['id' =>  5, 'level_id' => 1, 'assessment_id' => 1, 'category_id' => 4, 'skill_id' => null,
             'title_ar' => 'ضعف في المهارات الاجتماعية', 'title_en' => 'Weakness in social skills',
             'body_ar' => 'يظهر الطالب صعوبة في التواصل الفعال أو التعبير الواضح عن الأفكار، كما يواجه تحديات في التعاون والعمل ضمن فريق. يميل إلى العزلة أو ضعف بناء العلاقات الإيجابية؛ مما يحدّ من ممارسته لأدوار قيادية.',
             'created_at' => '2025-09-13 19:30:35', 'updated_at' => '2025-09-13 19:30:35'],
            ['id' =>  6, 'level_id' => 1, 'assessment_id' => 1, 'category_id' => null, 'skill_id' => null,
             'title_ar' => 'برامج إرشادية للمستوى المنخفض', 'title_en' => 'Remedial guidance programs',
             'body_ar' => 'تقديم برامج إرشادية وتدريبية مركزة لبناء المهارات الأساسية خطوة بخطوة.',
             'created_at' => '2025-09-13 19:30:52', 'updated_at' => '2025-09-13 19:44:37'],
            ['id' =>  7, 'level_id' => 1, 'assessment_id' => 1, 'category_id' => null, 'skill_id' => null,
             'title_ar' => 'أنشطة تعزز التفكير النقدي والإبداعي', 'title_en' => 'Activities to develop critical and creative thinking',
             'body_ar' => 'تصميم أنشطة صفية ولا صفية تعزز التفكير النقدي والإبداعي (مثل حل مشكلات حياتية واقعية).',
             'created_at' => '2025-09-13 19:31:03', 'updated_at' => '2025-09-13 19:42:47'],
            ['id' =>  8, 'level_id' => 1, 'assessment_id' => 1, 'category_id' => null, 'skill_id' => null,
             'title_ar' => 'تهيئة بيئة رقمية آمنة', 'title_en' => 'Provide a safe digital environment',
             'body_ar' => 'تهيئة بيئة رقمية آمنة للتدريب على استخدام التقنية.',
             'created_at' => '2025-09-13 19:31:19', 'updated_at' => '2025-09-13 19:31:19'],
            ['id' =>  9, 'level_id' => 2, 'assessment_id' => 1, 'category_id' => null, 'skill_id' => null,
             'title_ar' => 'الطالب يمتلك أساسيات مهارات المستقبل', 'title_en' => 'Student has basic future skills',
             'body_ar' => 'يمتلك الطالب أساسيات مهارات المستقبل لكن بشكل متباين، أي أن بعض المجالات أقوى من الأخرى. يظهر استعدادًا للتطور لكنه يحتاج إلى تعزيز وصقل في عدة أبعاد. ويظهر هذا المستوى حاجة إلى تنمية المهارات لتصل إلى الهدف المنشود.',
             'created_at' => '2025-09-13 19:54:42', 'updated_at' => '2025-09-13 19:54:42'],
            ['id' => 10, 'level_id' => 2, 'assessment_id' => 1, 'category_id' => 1, 'skill_id' => null,
             'title_ar' => 'قدرة متوسطة في التحليل وحل المشكلات', 'title_en' => 'Average analytical and problem-solving skills',
             'body_ar' => 'يظهر الطالب قدرة متوسطة على التحليل وحل المشكلات الروتينية، لكنه قد يواجه صعوبة في التعامل مع المواقف المعقدة أو غير المألوفة. يستخدم التفكير النقدي أحيانًا، إلا أن عمقه وابتكاره ما زالا بحاجة إلى تعزيز.',
             'created_at' => '2025-09-13 19:55:24', 'updated_at' => '2025-09-13 19:55:24'],
            ['id' => 11, 'level_id' => 2, 'assessment_id' => 1, 'category_id' => 2, 'skill_id' => null,
             'title_ar' => 'قدرة متوسطة في المهارات الرقمية', 'title_en' => 'Average digital skills',
             'body_ar' => 'يظهر الطالب قدرة على استخدام التقنية في بعض جوانب التعلم والإنتاجية، إلا أن ممارساته قد لا تكون دائمًا منظمة أو آمنة. لديه وعي أوَّلي بالمواطنة الرقمية، لكنه يحتاج إلى تعزيز مهارات الإدارة والتحليل الرقمي بشكل أعمق.',
             'created_at' => '2025-09-13 19:55:35', 'updated_at' => '2025-09-13 19:56:07'],
            ['id' => 12, 'level_id' => 2, 'assessment_id' => 1, 'category_id' => 3, 'skill_id' => null,
             'title_ar' => 'قدرة متوسطة في المهارات الشخصية', 'title_en' => 'Average personal skills',
             'body_ar' => 'يظهر الطالب قدرًا معقولاً من الانضباط والقدرة على التكيف، إلا أن استجابته للتحديات قد تكون متذبذبة. يبادر أحيانًا، ويظهر اهتمامًا بالتعلم المستمر، لكنه يحتاج إلى المزيد من الالتزام والاتساق لبناء عادات شخصية قوية.',
             'created_at' => '2025-09-13 19:55:51', 'updated_at' => '2025-09-13 19:55:51'],
            ['id' => 13, 'level_id' => 2, 'assessment_id' => 1, 'category_id' => 4, 'skill_id' => null,
             'title_ar' => 'قدرة متوسطة في المهارات الاجتماعية', 'title_en' => 'Average social skills',
             'body_ar' => 'يظهر الطالب قدرة على التواصل والتعاون في مواقف مألوفة، إلا أن كفاءته قد تقل في البيئات الجديدة أو تحت الضغط. يشارك أحيانًا في العمل الجماعي، لكنه يحتاج إلى تطوير إستراتيجيات أعمق لبناء علاقات إيجابية وممارسة القيادة.',
             'created_at' => '2025-09-13 19:56:23', 'updated_at' => '2025-09-13 19:56:23'],
            ['id' => 14, 'level_id' => 2, 'assessment_id' => 1, 'category_id' => null, 'skill_id' => null,
             'title_ar' => 'تطوير نقاط القوة للمستوى المتوسط', 'title_en' => 'Develop strengths for average level',
             'body_ar' => 'التركيز على تطوير نقاط القوة وتعزيز الجوانب الأضعف عبر أنشطة موجهة (مثل ورش التفكير التصميمي Design Thinking أو التدريب على العرض والإقناع).',
             'created_at' => '2025-09-13 19:57:44', 'updated_at' => '2025-09-13 19:57:44'],
            ['id' => 15, 'level_id' => 2, 'assessment_id' => 1, 'category_id' => null, 'skill_id' => null,
             'title_ar' => 'التعلم الذاتي عبر منصات رقمية', 'title_en' => 'Self-learning via digital platforms',
             'body_ar' => 'توفير فرص للتعلم الذاتي عبر منصات رقمية مع متابعة وتغذية راجعة',
             'created_at' => '2025-09-13 19:58:06', 'updated_at' => '2025-09-13 19:58:06'],
            ['id' => 16, 'level_id' => 2, 'assessment_id' => 1, 'category_id' => null, 'skill_id' => null,
             'title_ar' => 'أدوار قيادية تدريجية', 'title_en' => 'Gradual leadership roles',
             'body_ar' => 'إسناد أدوار قيادية صغيرة في الفرق الدراسية لتجريب القيادة التدريجية.',
             'created_at' => '2025-09-13 19:58:16', 'updated_at' => '2025-09-13 19:58:16'],
            ['id' => 17, 'level_id' => 2, 'assessment_id' => 1, 'category_id' => null, 'skill_id' => null,
             'title_ar' => 'خطة شخصية للتعلم المستمر', 'title_en' => 'Personal plan for continuous learning',
             'body_ar' => 'تشجيع الطالب على وضع خطة شخصية للتعلم المستمر وتنمية المهارات الرقمية.',
             'created_at' => '2025-09-13 19:58:26', 'updated_at' => '2025-09-13 19:58:26'],
            ['id' => 18, 'level_id' => 3, 'assessment_id' => 1, 'category_id' => null, 'skill_id' => null,
             'title_ar' => 'الطالب يمتلك مستوى متقدمًا من مهارات المستقبل', 'title_en' => 'Student has advanced future skills',
             'body_ar' => 'يمتلك الطالب مستوى متقدمًا من مهارات المستقبل، ويظهر أنه قادر على التكيف مع متغيرات القرن 21 بكفاءة عالية. حيث يجمع بين التفكير النقدي والإبداعي، والمرونة الشخصية، والكفاءة الرقمية، والفاعلية الاجتماعية.',
             'created_at' => '2025-09-13 19:58:47', 'updated_at' => '2025-09-13 19:58:47'],
            ['id' => 19, 'level_id' => 3, 'assessment_id' => 1, 'category_id' => 1, 'skill_id' => null,
             'title_ar' => 'تمكن عالٍ في التحليل وحل المشكلات', 'title_en' => 'High proficiency in analytical thinking',
             'body_ar' => 'يظهر الطالب تمكنًا في التحليل وحل المشكلات، حيث يوازن بين التفكير النقدي والإبداعي، ويتخذ قرارات رشيدة مبنية على شواهد. يتميز بالمرونة في مواجهة مواقف جديدة، وبقدرة على ابتكار حلول مبتكرة ومتنوعة.',
             'created_at' => '2025-09-13 19:58:57', 'updated_at' => '2025-09-13 19:58:57'],
            ['id' => 20, 'level_id' => 3, 'assessment_id' => 1, 'category_id' => 2, 'skill_id' => null,
             'title_ar' => 'تمكن عالٍ في المهارات الرقمية', 'title_en' => 'High proficiency in digital skills',
             'body_ar' => 'يظهر الطالب تمكنًا في استخدام التقنية بكفاءة عالية، مع قدرة على إدارة البيانات والمعلومات بفاعلية. يطبق مبادئ المواطنة الرقمية، ويحرص على الاستخدام الآمن والأخلاقي للتقنية. يوظف الأدوات الرقمية بمرونة في التعلم والإنتاجية والابتكار.',
             'created_at' => '2025-09-13 19:59:07', 'updated_at' => '2025-09-13 19:59:07'],
            ['id' => 21, 'level_id' => 3, 'assessment_id' => 1, 'category_id' => 3, 'skill_id' => null,
             'title_ar' => 'تمكن عالٍ في المهارات الشخصية', 'title_en' => 'High proficiency in personal skills',
             'body_ar' => 'يظهر الطالب مرونة عالية وانضباطًا ذاتيًا متميزًا، مع ميل واضح للمبادرة وتحمل المسؤولية. يتبنى التعلم المستمر كنهج دائم، ويسعى إلى تطوير ذاته باستمرار؛ مما يعكس نضجًا شخصيًا يجعله مؤهلًا للتفوق في بيئات متنوعة.',
             'created_at' => '2025-09-13 19:59:16', 'updated_at' => '2025-09-13 19:59:16'],
            ['id' => 22, 'level_id' => 3, 'assessment_id' => 1, 'category_id' => 4, 'skill_id' => null,
             'title_ar' => 'تمكن عالٍ في المهارات الاجتماعية', 'title_en' => 'High proficiency in social skills',
             'body_ar' => 'يظهر الطالب تمكنًا في التواصل الفعال والقدرة على الإقناع، ويتعاون بروح إيجابية ضمن الفريق. يتميز بقدرة على بناء علاقات داعمة ومثمرة، ويقود الآخرين بفاعلية؛ مما يعكس نضجًا اجتماعيًا يهيئه لأدوار قيادية مستقبلية.',
             'created_at' => '2025-09-13 19:59:27', 'updated_at' => '2025-09-13 19:59:27'],
            ['id' => 23, 'level_id' => 3, 'assessment_id' => 1, 'category_id' => null, 'skill_id' => null,
             'title_ar' => 'برامج إثرائية متقدمة', 'title_en' => 'Advanced enrichment programs',
             'body_ar' => 'توفير برامج إثرائية متقدمة (STEM، البحث العلمي، ريادة الأعمال).',
             'created_at' => '2025-09-13 19:59:43', 'updated_at' => '2025-09-13 19:59:43'],
            ['id' => 24, 'level_id' => 3, 'assessment_id' => 1, 'category_id' => null, 'skill_id' => null,
             'title_ar' => 'المشاركة في مسابقات القيادة والإبداع', 'title_en' => 'Participation in leadership competitions',
             'body_ar' => 'تشجيعه على المشاركة في مسابقات محلية ودولية تعزز مهارات القيادة والإبداع.',
             'created_at' => '2025-09-13 19:59:49', 'updated_at' => '2025-09-13 19:59:49'],
            ['id' => 25, 'level_id' => 3, 'assessment_id' => 1, 'category_id' => null, 'skill_id' => null,
             'title_ar' => 'التطوع والمبادرات المجتمعية التقنية', 'title_en' => 'Tech-based community volunteering',
             'body_ar' => 'تهيئة فرص للتطوع والمبادرات المجتمعية التي توظف التقنية لخدمة قضايا عامة.',
             'created_at' => '2025-09-13 19:59:59', 'updated_at' => '2025-09-13 19:59:59'],
            ['id' => 26, 'level_id' => 3, 'assessment_id' => 1, 'category_id' => null, 'skill_id' => null,
             'title_ar' => 'بناء شبكة علاقات أكاديمية ومهنية', 'title_en' => 'Build professional network',
             'body_ar' => 'توجيهه نحو بناء شبكة علاقات أكاديمية ومهنية أوسع لزيادة الأثر المستقبلي.',
             'created_at' => '2025-09-13 20:00:08', 'updated_at' => '2025-09-13 20:00:08'],
        ];

        foreach ($rows as &$row) {
            $row['type']      = $this->mapType($row['level_id']);
            // body_en is NOT NULL with no default. Omitting it let insertOrIgnore
            // downgrade the error to a warning and store an empty string, so mirror
            // the Arabic until real translations exist (same convention as text_en).
            $row['body_en']   = $row['body_ar'];
            $row['min_score'] = 0;
            $row['max_score'] = 100;
            $row['is_active'] = 1;
        }
        unset($row);

        DB::table('recommendations')->insertOrIgnore($rows);
    }
}
