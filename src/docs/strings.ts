/**
 * Bilingual UI-chrome strings for the docs feature.
 *
 * The docs **content** is bilingual inside each Markdown file; these
 * strings cover the docs chrome itself (search placeholder, section
 * labels, "On this page", AR/EN toggle, empty/error states) so the docs
 * shell is fully localised with no hard-coded Arabic or English in JSX.
 *
 * Arabic is the primary/default.
 */
import type { DocsLang } from './lib/types';

export interface DocsStrings {
  docsTitle: string;
  searchPlaceholder: string;
  searchThisSection: string;
  searchAllDocs: string;
  onThisPage: string;
  notTranslated: string;
  pageNotFound: string;
  pageNotFoundHint: string;
  backToDocs: string;
  roleGuide: string;
  generalSection: string;
  featuresSection: string;
  yourRoleSection: string;
  noResults: string;
  noResultsHint: string;
  toggleToArabic: string;
  toggleToEnglish: string;
  openMenu: string;
  closeMenu: string;
  clearSearch: string;
  popularPages: string;
}

const AR: DocsStrings = {
  docsTitle: 'التوثيق',
  searchPlaceholder: 'ابحث في التوثيق…',
  searchThisSection: 'بحث في هذا القسم فقط',
  searchAllDocs: 'بحث في كل التوثيق',
  onThisPage: 'في هذه الصفحة',
  notTranslated: 'هذه الصفحة غير مترجمة بعد — يُعرض المحتوى باللغة الأخرى.',
  pageNotFound: 'الصفحة غير موجودة في التوثيق',
  pageNotFoundHint: 'راجع الفهرس الجانبي أو ابحث عمّا تريد.',
  backToDocs: 'العودة إلى التوثيق',
  roleGuide: 'دليل دورك',
  generalSection: 'عام',
  featuresSection: 'الميزات',
  yourRoleSection: 'دورك',
  noResults: 'لا توجد نتائج',
  noResultsHint: 'جرّب كلمة أخرى.',
  toggleToArabic: 'العربية',
  toggleToEnglish: 'English',
  openMenu: 'فتح القائمة',
  closeMenu: 'إغلاق القائمة',
  clearSearch: 'مسح',
  popularPages: 'صفحات مختارة',
};

const EN: DocsStrings = {
  docsTitle: 'Documentation',
  searchPlaceholder: 'Search the docs…',
  searchThisSection: 'Search this section only',
  searchAllDocs: 'Search all docs',
  onThisPage: 'On this page',
  notTranslated: 'This page is not translated yet — showing the other language.',
  pageNotFound: 'Page not found in the docs',
  pageNotFoundHint: 'Try the sidebar index or search for what you need.',
  backToDocs: 'Back to docs',
  roleGuide: 'Your role guide',
  generalSection: 'General',
  featuresSection: 'Features',
  yourRoleSection: 'Your role',
  noResults: 'No results',
  noResultsHint: 'Try a different word.',
  toggleToArabic: 'العربية',
  toggleToEnglish: 'English',
  openMenu: 'Open menu',
  closeMenu: 'Close menu',
  clearSearch: 'Clear',
  popularPages: 'Popular pages',
};

const TABLE: Record<DocsLang, DocsStrings> = { ar: AR, en: EN };

/** Resolve the docs chrome strings for the active language. */
export function docsStrings(lang: DocsLang): DocsStrings {
  return TABLE[lang];
}
