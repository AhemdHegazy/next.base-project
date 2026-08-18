export type Lang = 'ar' | 'en'

export const translations: Record<Lang, Record<string, string>> = {
  ar: {
    // Navbar
    'nav.login': 'تسجيل الدخول',
    'nav.lang': 'English',

    // Hero
    'hero.title': 'رحلة المعرفة بمهارات المستقبل',
    'hero.subtitle': 'برنامج 35 ساعة للطلاب الموهوبين — اكتشف، تعلّم، وأثّر في مجتمعك',
    'hero.cta': 'ابدأ رحلتك الآن',
    'hero.learn': 'تعرّف أكثر',

    // About
    'about.title': 'عن البرنامج',
    'about.body': 'منصة رحلة المعرفة بمهارات المستقبل تُمكّن الطلاب الموهوبين في المملكة من اكتساب مهارات المستقبل عبر رحلة تعليمية منظمة من 35 ساعة، بإشراف ميسرين متخصصين وبدعم من منسقي الإدارات التعليمية. الرحلة مصمَّمة لتحويل الطالب الموهوب إلى مؤثر مهاري حقيقي داخل مجتمعه.',
    'about.hours': 'ساعة تدريبية',
    'about.stations': 'محطات تعليمية',
    'about.skills': 'مهارات أساسية',

    // Journey
    'journey.title': 'محطات الرحلة',
    'journey.subtitle': 'ثلاث محطات متكاملة تأخذك من الاكتشاف إلى التأثير',
    'journey.s1.title': 'الاكتشاف والحافزية',
    'journey.s1.desc': 'انطلق في رحلتك باكتشاف إمكانياتك وقياس مهاراتك الحالية، وتعرّف على سفراء النجاح الذين سبقوك في هذا الطريق.',
    'journey.s1.hours': '4 ساعات',
    'journey.s2.title': 'الفهم والاكتساب',
    'journey.s2.desc': 'تعمّق في المحتوى المعرفي لمهارات المستقبل عبر قراءات موجهة وورش تأهيلية تفاعلية مع نخبة من الميسرين المتخصصين.',
    'journey.s2.hours': '14 ساعة',
    'journey.s3.title': 'الانعكاس والتأثير',
    'journey.s3.desc': 'طبّق ما تعلمته في مجتمعات التطبيق المهاري، وأنتج محتوى معرفياً يعكس نضجك وتأثيرك الحقيقي.',
    'journey.s3.hours': '17 ساعة',

    // Skills Carousel
    'skills.title': 'مهارات المستقبل',
    'skills.subtitle': 'أربع مهارات محورية تبنيها خلال رحلتك',
    'skills.s1.title': 'التواصل والتأثير',
    'skills.s1.desc': 'مهارات إيصال الأفكار، الإقناع، والاستماع الفاعل — كن صوتاً يُسمع ويُؤثّر.',
    'skills.s2.title': 'التفكير الناقد وحل المشكلات',
    'skills.s2.desc': 'تحليل الأدلة، اتخاذ القرار القائم على البيانات، وتصميم الحلول الإبداعية.',
    'skills.s3.title': 'العمل الجماعي والقيادة',
    'skills.s3.desc': 'العمل ضمن فريق، إدارة الذات، وقيادة الأقران نحو هدف مشترك بثقة واحتراف.',
    'skills.s4.title': 'الإبداع والابتكار',
    'skills.s4.desc': 'توليد الأفكار الجديدة، التجريب الجريء، وتحويل المعرفة إلى منتج مهاري ملموس.',

    // Stats
    'stats.title': 'أرقام تتحدث',
    'stats.subtitle': 'رحلة المعرفة بمهارات المستقبل بالأرقام',
    'stats.students': 'طالب موهوب',
    'stats.schools': 'مدرسة مشاركة',
    'stats.areas': 'منطقة تعليمية',
    'stats.activities': 'نشاط تعليمي',

    // How it works
    'how.title': 'كيف تعمل الرحلة؟',
    'how.subtitle': 'أربع خطوات تأخذك من البداية إلى التأثير',
    'how.s1.title': 'سجّل وانطلق',
    'how.s1.desc': 'أنشئ حسابك وابدأ رحلتك في ثوانٍ بمجرد قبولك في البرنامج.',
    'how.s2.title': 'اكتشف مهاراتك',
    'how.s2.desc': 'قيّم نقاط قوتك عبر أدوات قياس مهارية علمية متخصصة.',
    'how.s3.title': 'تعلّم وتفاعل',
    'how.s3.desc': 'شارك في ورش حية وقراءات موجهة مع نخبة من الميسرين المتخصصين.',
    'how.s4.title': 'أثّر وأبدع',
    'how.s4.desc': 'طبّق ما اكتسبته وشارك منتجاتك المعرفية مع مجتمعك وتميّز.',

    // FAQ — questions/answers are admin-managed and come from /public/faqs.
    'faq.title': 'الأسئلة الشائعة',
    'faq.subtitle': 'كل ما تريد معرفته عن رحلة المعرفة بمهارات المستقبل',

    // Footer
    'footer.rights': 'جميع الحقوق محفوظة.',
    'footer.home': 'الرئيسية',
    'footer.journey': 'الرحلة',
    'footer.contact': 'تواصل معنا',
    'footer.login': 'تسجيل الدخول',
  },
  en: {
    'nav.login': 'Sign In',
    'nav.lang': 'العربية',

    'hero.title': 'Skill Influencer Journey',
    'hero.subtitle': 'A 35-hour program for gifted students — discover, learn, and make an impact',
    'hero.cta': 'Start Your Journey',
    'hero.learn': 'Learn More',

    'about.title': 'About the Program',
    'about.body': 'The Skill Influencer Journey platform empowers gifted students in Saudi Arabia to acquire future skills through a structured 35-hour educational journey, supervised by specialized facilitators and supported by educational coordinators.',
    'about.hours': 'Training Hours',
    'about.stations': 'Learning Stations',
    'about.skills': 'Core Skills',

    'journey.title': 'Journey Stations',
    'journey.subtitle': 'Three integrated stations take you from discovery to impact',
    'journey.s1.title': 'Discovery & Motivation',
    'journey.s1.desc': 'Begin your journey by discovering your potential, assessing your current skills, and learning from successful skill ambassadors.',
    'journey.s1.hours': '4 hours',
    'journey.s2.title': 'Understanding & Acquisition',
    'journey.s2.desc': 'Deepen your knowledge through guided readings and interactive qualification workshops led by specialized facilitators.',
    'journey.s2.hours': '14 hours',
    'journey.s3.title': 'Reflection & Impact',
    'journey.s3.desc': 'Apply what you have learned in skill application communities and create knowledge products that reflect your growth.',
    'journey.s3.hours': '17 hours',

    'skills.title': 'Future Skills',
    'skills.subtitle': 'Four core skills you will build throughout your journey',
    'skills.s1.title': 'Communication & Influence',
    'skills.s1.desc': 'Skills in communicating ideas, persuasion, and active listening — become a voice that is heard and impactful.',
    'skills.s2.title': 'Critical Thinking & Problem Solving',
    'skills.s2.desc': 'Analysis of evidence, data-driven decision making, and creative solution design.',
    'skills.s3.title': 'Collaboration & Leadership',
    'skills.s3.desc': 'Teamwork, self-management, and leading peers toward shared goals with confidence.',
    'skills.s4.title': 'Creativity & Innovation',
    'skills.s4.desc': 'Generating new ideas, bold experimentation, and transforming knowledge into tangible skill products.',

    'stats.title': 'Numbers Speak',
    'stats.subtitle': 'The Skill Influencer Journey in numbers',
    'stats.students': 'Gifted Students',
    'stats.schools': 'Participating Schools',
    'stats.areas': 'Educational Areas',
    'stats.activities': 'Learning Activities',

    'how.title': 'How Does the Journey Work?',
    'how.subtitle': 'Four steps take you from start to impact',
    'how.s1.title': 'Register & Start',
    'how.s1.desc': 'Create your account and begin your journey in seconds once accepted into the program.',
    'how.s2.title': 'Discover Your Skills',
    'how.s2.desc': 'Assess your strengths through specialized scientific skill assessment tools.',
    'how.s3.title': 'Learn & Interact',
    'how.s3.desc': 'Participate in live workshops and guided readings with top specialized facilitators.',
    'how.s4.title': 'Impact & Create',
    'how.s4.desc': 'Apply what you have learned and share your knowledge products with your community.',

    'faq.title': 'Frequently Asked Questions',
    'faq.subtitle': 'Everything you need to know about the Skill Influencer Journey',

    'footer.rights': 'All rights reserved.',
    'footer.home': 'Home',
    'footer.journey': 'Journey',
    'footer.contact': 'Contact',
    'footer.login': 'Sign In',
  },
}
