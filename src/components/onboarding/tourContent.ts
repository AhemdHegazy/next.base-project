import type { DriveStep } from 'driver.js';

/**
 * Content for the guided onboarding walkthrough.
 *
 * The walkthrough is a *continuous* tour that spans a role's main pages: it runs
 * the current page's steps, then navigates to the next page and continues, until
 * every page is covered. "Seen" is persisted once per account server-side
 * (users.onboarding_tour_seen_at) so it doesn't re-run on another device.
 *
 * Each page's first step is anchorless (centered), so a page always has at least
 * one visible step even when its element anchors are off-screen (e.g. the sidebar
 * on mobile). Anchored steps are dropped at runtime when their target isn't
 * on-screen — see `isStepVisible` in OnboardingProvider.
 */

export type UserRole = 'admin' | 'manager' | 'teacher' | 'student';

export interface TourPage {
  /** The route the walkthrough navigates to before running this page's steps. */
  route: string;
  /**
   * Optional selector to await before running the steps — lets a page that
   * fetches data (e.g. the journey) settle before we try to spotlight it.
   * Times out after a couple of seconds so a missing anchor never stalls the tour.
   */
  waitFor?: string;
  steps: DriveStep[];
}

/**
 * Inline SVG glyphs (lucide paths) rendered as icon badges in each step header.
 * Only the paths — size/stroke/color come from `.jt-badge svg` in index.css.
 * driver.js writes the popover title via innerHTML, so this HTML renders as-is.
 */
const ICON = {
  welcome:
    '<svg viewBox="0 0 24 24"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3z"/><path d="M5 3v4"/><path d="M19 17v4"/><path d="M3 5h4"/><path d="M17 19h4"/></svg>',
  home:
    '<svg viewBox="0 0 24 24"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
  progress:
    '<svg viewBox="0 0 24 24"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
  views:
    '<svg viewBox="0 0 24 24"><path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/></svg>',
  journey:
    '<svg viewBox="0 0 24 24"><path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/></svg>',
  workshops:
    '<svg viewBox="0 0 24 24"><path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/></svg>',
  notifications:
    '<svg viewBox="0 0 24 24"><path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/></svg>',
  theme:
    '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
  user:
    '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/></svg>',
  sidebar:
    '<svg viewBox="0 0 24 24"><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/></svg>',
  replay:
    '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>',
  school:
    '<svg viewBox="0 0 24 24"><path d="M14 22v-4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v4"/><path d="m18 10 4 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8l4-2"/><path d="M18 5v17"/><path d="m4 6 8-4 8 4"/><path d="M6 5v17"/></svg>',
  teachers:
    '<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  students:
    '<svg viewBox="0 0 24 24"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/></svg>',
  reports:
    '<svg viewBox="0 0 24 24"><path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/></svg>',
  reportLinks:
    '<svg viewBox="0 0 24 24"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/></svg>',
};

/** Builds the popover title HTML: an optional bleed hero image + icon badge + heading. */
function head(icon: string, title: string, hero?: string): string {
  const heroImg = hero ? `<img class="jt-hero" src="${hero}" alt="" />` : '';
  return `${heroImg}<span class="jt-head"><span class="jt-badge">${icon}</span><span class="jt-heading">${title}</span></span>`;
}

/** A centered (anchorless) step — always visible, so every page shows something. */
function intro(icon: string, title: string, description: string, hero?: string): DriveStep {
  return {
    // A step-level popoverClass REPLACES the global one in driver.js, so the shared
    // `journey-tour` skin must be repeated; jt-has-hero drops the top accent rail so
    // a banner image reads cleanly.
    popover: {
      popoverClass: hero ? 'journey-tour jt-has-hero' : 'journey-tour',
      title: head(icon, title, hero),
      description,
    },
  };
}

/** An anchored step — dropped at runtime if its target isn't on-screen. */
function spot(
  selector: string,
  icon: string,
  title: string,
  description: string,
  side: 'top' | 'bottom' | 'left' | 'right' = 'left',
  align: 'start' | 'center' | 'end' = 'start',
): DriveStep {
  return {
    element: selector,
    popover: { title: head(icon, title), description, side, align },
  };
}

/** The shared header chrome (present on every page) — toured once, on the home page. */
const CHROME_STEPS: DriveStep[] = [
  spot('[data-tour="tour-sidebar-toggle"]', ICON.sidebar, 'القائمة الجانبية', 'من هنا تفتح القائمة الجانبية أو تطويها لمساحة أوسع.', 'bottom', 'start'),
  spot('[data-tour="tour-notifications"]', ICON.notifications, 'الإشعارات', 'تصلك هنا آخر المستجدات والتنبيهات المهمة.', 'bottom', 'end'),
  spot('[data-tour="tour-theme"]', ICON.theme, 'المظهر', 'بدّل بين الوضع الفاتح والداكن حسب ما يريحك.', 'bottom', 'end'),
  spot('[data-tour="tour-user-menu"]', ICON.user, 'حسابك', 'ملفك الشخصي وتسجيل الخروج من هنا.', 'bottom', 'end'),
];

/** The closing step — points at the replay button so users know how to see it again. */
const REPLAY_STEP: DriveStep = spot(
  '[data-tour="tour-replay"]',
  ICON.replay,
  'يمكنك إعادة الجولة',
  'انتهت الجولة! تقدر تعيدها في أي وقت من هذا الزر.',
  'bottom',
  'end',
);

// ─── Student ─────────────────────────────────────────────────────────────────
const STUDENT_PAGES: TourPage[] = [
  {
    route: '/dashboard',
    steps: [
      intro(ICON.welcome, 'مرحباً بك 👋', 'خلّونا نأخذ جولة سريعة نتعرف فيها على المنصة وكيف تبدأ رحلتك.'),
      spot('[data-tour="nav-home"]', ICON.home, 'الرئيسية', 'نقطة انطلاقك — نظرة عامة سريعة على حالتك وأنشطتك.', 'left'),
      ...CHROME_STEPS,
    ],
  },
  {
    route: '/journey',
    waitFor: '[data-tour="journey-progress"]',
    steps: [
      intro(ICON.journey, 'رحلتك التعليمية', 'هذه هي الرحلة — تتنقّل بين محطاتك وأنشطتك حتى تصل لجواز المعرفة وشارة المؤثر.', '/journey/map/worldmap-title.png'),
      spot('[data-tour="nav-journey"]', ICON.journey, 'الرحلة', 'تعود إلى صفحة رحلتك من هنا في أي وقت.', 'left'),
      spot('[data-tour="journey-progress"]', ICON.progress, 'تقدّمك', 'هنا تتابع نقاطك وتقدّمك نحو جواز المعرفة وشارة المؤثر.', 'bottom', 'start'),
      spot('[data-tour="journey-views"]', ICON.views, 'طرق العرض', 'بدّل بين الخريطة والمسار والقائمة حسب ما يناسبك لتصفح محطاتك.', 'bottom', 'start'),
    ],
  },
  {
    route: '/workshops',
    steps: [
      intro(ICON.workshops, 'المادة الإثرائية', 'مرفقات مساندة تدعم رحلتك — ورش ومصادر إضافية تجدها كلها هنا.'),
      spot('[data-tour="nav-workshops"]', ICON.workshops, 'المادة الإثرائية', 'تصل إلى المادة الإثرائية والمصادر المساندة من هذا الرابط.', 'left'),
      REPLAY_STEP,
    ],
  },
];

// ─── Manager ─────────────────────────────────────────────────────────────────
const MANAGER_PAGES: TourPage[] = [
  {
    route: '/manager',
    steps: [
      intro(ICON.welcome, 'مرحباً بك 👋', 'جولة سريعة نتعرّف فيها على لوحة الإدارة وكيف تتابع منطقتك.'),
      spot('[data-tour="nav-home"]', ICON.home, 'الرئيسية', 'نظرة عامة على المدارس والميسرين والطلاب في منطقتك.', 'left'),
      ...CHROME_STEPS,
    ],
  },
  {
    route: '/manager/schools',
    steps: [
      intro(ICON.school, 'المدارس', 'تستعرض هنا المدارس التابعة لك وتتابع بياناتها.'),
      spot('[data-tour="nav-schools"]', ICON.school, 'المدارس', 'إدارة ومتابعة المدارس من هذا الرابط.', 'left'),
    ],
  },
  {
    route: '/manager/teachers',
    steps: [
      intro(ICON.teachers, 'الميسرون', 'قائمة الميسرين ومتابعة نشاطهم وإسناد الطلاب لهم.'),
      spot('[data-tour="nav-teachers"]', ICON.teachers, 'الميسرون', 'إدارة الميسرين من هنا.', 'left'),
    ],
  },
  {
    route: '/manager/students',
    steps: [
      intro(ICON.students, 'الطلاب', 'تستعرض هنا طلاب منطقتك وتتابع تقدّمهم في الرحلة.'),
      spot('[data-tour="nav-students"]', ICON.students, 'الطلاب', 'قائمة الطلاب ومتابعتهم من هنا.', 'left'),
    ],
  },
  {
    route: '/manager/journey',
    steps: [
      intro(ICON.journey, 'الرحلة', 'متابعة تقدّم الرحلة على مستوى منطقتك ومدارسك.'),
      spot('[data-tour="nav-journey"]', ICON.journey, 'الرحلة', 'نظرة شاملة على مسار الرحلة من هنا.', 'left'),
    ],
  },
  {
    route: '/manager/reports',
    steps: [
      intro(ICON.reports, 'التقارير', 'تقارير وإحصاءات تساعدك على قراءة الأداء واتخاذ القرار.'),
      spot('[data-tour="nav-reports"]', ICON.reports, 'التقارير', 'الوصول إلى التقارير والإحصاءات من هنا.', 'left'),
    ],
  },
  {
    route: '/manager/report-links',
    steps: [
      intro(ICON.reportLinks, 'روابط التقارير', 'روابط تقارير قابلة للمشاركة مع الجهات المعنية.'),
      spot('[data-tour="nav-report-links"]', ICON.reportLinks, 'روابط التقارير', 'إنشاء ومشاركة روابط التقارير من هنا.', 'left'),
    ],
  },
  {
    route: '/manager/notifications',
    steps: [
      intro(ICON.notifications, 'الإشعارات', 'كل التنبيهات والمستجدات المتعلقة بمنطقتك في مكان واحد.'),
      spot('[data-tour="nav-notifications"]', ICON.notifications, 'الإشعارات', 'مركز الإشعارات من هنا.', 'left'),
      REPLAY_STEP,
    ],
  },
];

// ─── Teacher (ميسّر) ─────────────────────────────────────────────────────────
const TEACHER_PAGES: TourPage[] = [
  {
    route: '/teacher',
    steps: [
      intro(ICON.welcome, 'مرحباً بك 👋', 'جولة سريعة نتعرّف فيها على أدواتك في متابعة طلابك.'),
      spot('[data-tour="nav-home"]', ICON.home, 'الرئيسية', 'نظرة عامة على طلابك والمهام التي تحتاج انتباهك.', 'left'),
      ...CHROME_STEPS,
    ],
  },
  {
    route: '/teacher/students',
    steps: [
      intro(ICON.students, 'الطلاب', 'قائمة طلابك — تدخل لكل طالب لمتابعة تقدّمه واعتماد أنشطته.'),
      spot('[data-tour="nav-students"]', ICON.students, 'الطلاب', 'الوصول إلى طلابك ومتابعتهم من هنا.', 'left'),
    ],
  },
  {
    route: '/teacher/journey',
    steps: [
      intro(ICON.journey, 'الرحلة', 'متابعة الرحلة واعتماد أنشطة الطلاب ومراجعة ما ينتظر منك.'),
      spot('[data-tour="nav-journey"]', ICON.journey, 'الرحلة', 'لوحة الرحلة وطابور الاعتمادات من هنا.', 'left'),
    ],
  },
  {
    route: '/teacher/reports',
    steps: [
      intro(ICON.reports, 'التقارير', 'تقارير أداء طلابك تساعدك على متابعة تقدّمهم.'),
      spot('[data-tour="nav-reports"]', ICON.reports, 'التقارير', 'الوصول إلى تقارير طلابك من هنا.', 'left'),
    ],
  },
  {
    route: '/teacher/notifications',
    steps: [
      intro(ICON.notifications, 'الإشعارات', 'تنبيهات التسليمات الجديدة وكل ما يحتاج متابعتك.'),
      spot('[data-tour="nav-notifications"]', ICON.notifications, 'الإشعارات', 'مركز الإشعارات من هنا.', 'left'),
      REPLAY_STEP,
    ],
  },
];

/** The ordered walkthrough pages for a role, or `[]` for roles with no tour (admin). */
export function pagesForRole(role: UserRole | undefined): TourPage[] {
  switch (role) {
    case 'student': return STUDENT_PAGES;
    case 'manager': return MANAGER_PAGES;
    case 'teacher': return TEACHER_PAGES;
    default:        return [];
  }
}

/**
 * Whether the current path is inside the role's authenticated app area. Used to
 * gate the first-run auto-start so the walkthrough never fires on a login/public
 * page (it kicks in only once the user has actually landed inside the app).
 */
export function isInRoleArea(role: UserRole | undefined, pathname: string): boolean {
  if (pathname.endsWith('/login')) return false;
  switch (role) {
    case 'manager': return pathname.startsWith('/manager');
    case 'teacher': return pathname.startsWith('/teacher');
    case 'student':
      return (
        pathname === '/dashboard' ||
        pathname.startsWith('/journey') ||
        pathname.startsWith('/workshops') ||
        pathname.startsWith('/assessment') ||
        pathname === '/grades' ||
        pathname === '/notifications' ||
        pathname === '/profile' ||
        pathname === '/my-teacher' ||
        pathname === '/my-assessments'
      );
    default: return false;
  }
}
