<?php

namespace Database\Seeders;

use App\Models\Faq;
use Illuminate\Database\Seeder;

/**
 * The six questions the landing page shipped with as hard-coded `faq.q*` / `faq.a*`
 * i18n keys. Seeding them keeps the public accordion identical the moment it starts
 * reading from the database instead of the translation table.
 */
class FaqSeeder extends Seeder
{
    public function run(): void
    {
        foreach ($this->data() as $i => $row) {
            Faq::updateOrCreate(
                ['question_ar' => $row['question_ar']],
                [
                    'question_en' => $row['question_en'],
                    'answer_ar'   => $row['answer_ar'],
                    'answer_en'   => $row['answer_en'],
                    'order'       => $i + 1,
                    'is_active'   => true,
                ],
            );
        }

        $this->command?->info('FAQs seeded.');
    }

    /** @return array<int, array{question_ar: string, question_en: string, answer_ar: string, answer_en: string}> */
    private function data(): array
    {
        return [
            [
                'question_ar' => 'من يستطيع الانضمام للرحلة؟',
                'question_en' => 'Who can join the journey?',
                'answer_ar'   => 'الطلاب الموهوبون في المرحلة الثانوية بالمملكة العربية السعودية المُرشَّحون من مدارسهم وإداراتهم التعليمية.',
                'answer_en'   => 'Gifted secondary school students in Saudi Arabia nominated by their schools and educational departments.',
            ],
            [
                'question_ar' => 'كم تستغرق الرحلة؟',
                'question_en' => 'How long does the journey take?',
                'answer_ar'   => '35 ساعة موزعة على ثلاث محطات تعليمية متكاملة — الاكتشاف (4 ساعات)، والاكتساب (14 ساعة)، والتأثير (17 ساعة).',
                'answer_en'   => '35 hours distributed across three integrated learning stations — Discovery (4h), Acquisition (14h), and Impact (17h).',
            ],
            [
                'question_ar' => 'هل البرنامج مجاني؟',
                'question_en' => 'Is the program free?',
                'answer_ar'   => 'نعم، البرنامج مقدَّم بالكامل بدون أي رسوم للطلاب المقبولين. نحن نؤمن بأن الموهبة لا ثمن لها.',
                'answer_en'   => 'Yes, the program is completely free for accepted students. We believe talent is priceless.',
            ],
            [
                'question_ar' => 'ما المهارات التي سأكتسبها؟',
                'question_en' => 'What skills will I gain?',
                'answer_ar'   => 'ستكتسب أربع مهارات محورية: التواصل والتأثير، التفكير الناقد وحل المشكلات، العمل الجماعي والقيادة، والإبداع والابتكار.',
                'answer_en'   => 'You will gain four core skills: Communication & Influence, Critical Thinking & Problem Solving, Collaboration & Leadership, and Creativity & Innovation.',
            ],
            [
                'question_ar' => 'كيف يُقيَّم الطالب في الرحلة؟',
                'question_en' => 'How are students assessed?',
                'answer_ar'   => 'يُقيَّم الطالب عبر قياس مهاري قبلي وبعدي، وتقييم الأنشطة التفاعلية بمقياس من 8 إلى 10، بإشراف مباشر من الميسر.',
                'answer_en'   => 'Students are assessed through pre and post skill assessments, and interactive activity evaluations on a scale of 8-10, under direct facilitator supervision.',
            ],
            [
                'question_ar' => 'هل يمكنني التواصل مع الميسر؟',
                'question_en' => 'Can I communicate with my facilitator?',
                'answer_ar'   => 'بالتأكيد! كل طالب مرتبط بميسر متخصص يُرافقه طوال رحلته ويجيب على استفساراته عبر المنصة.',
                'answer_en'   => 'Absolutely! Every student is linked to a specialized facilitator who accompanies them throughout their journey.',
            ],
        ];
    }
}
