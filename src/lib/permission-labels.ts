// Bilingual display labels for permissions.
// English label: nicely cased from the slug (e.g. "grade-students" -> "Grade-Students").
// Arabic label: explicit translation from the map below.

const AR_LABELS: Record<string, string> = {
  'manage-areas': 'إدارة المناطق',
  'manage-districts': 'إدارة الأحياء',
  'manage-departments': 'إدارة الإدارات التعليمية',
  'manage-schools': 'إدارة المدارس',
  'manage-teachers': 'إدارة الميسرين',
  'manage-students': 'إدارة الطلاب',
  'manage-managers': 'إدارة المنسقين',
  'manage-admins': 'إدارة المشرفين',
  'manage-assignments': 'إدارة التعيينات',
  'manage-activities': 'إدارة الأنشطة',
  'manage-roles': 'إدارة الأدوار والصلاحيات',
  'manage-assessments': 'إدارة منظومة التقييم',
  'manage-journeys': 'إدارة الرحلات',
  'manage-tasks': 'إدارة المهام',
  'manage-settings': 'إدارة إعدادات النظام',
  'view-logs': 'عرض السجلات',
  'view-reports': 'عرض التقارير',
  'view-own-profile': 'عرض الملف الشخصي',
  'grade-students': 'تقييم الطلاب',
  'view-students': 'عرض الطلاب',
  'view-own-grades': 'عرض الدرجات الخاصة',
};

/** "grade-students" -> "Grade-Students" */
export function permissionEnLabel(name: string): string {
  return name
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join('-');
}

/** Arabic label, falling back to the English-cased slug if unmapped. */
export function permissionArLabel(name: string): string {
  return AR_LABELS[name] ?? permissionEnLabel(name);
}

export interface PermissionLabel {
  en: string;
  ar: string;
}

export function permissionLabel(name: string): PermissionLabel {
  return { en: permissionEnLabel(name), ar: permissionArLabel(name) };
}
