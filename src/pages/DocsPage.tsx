import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { SEO } from '@/components/SEO';
import { DocsBrowser } from '@/components/docs/DocsBrowser';
import { useAuth } from '@/contexts/AuthContext';
import { AchievementProvider } from '@/contexts/AchievementContext';
import { StudentLayout } from '@/components/student/StudentLayout';
import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { ManagerLayout } from '@/components/manager/ManagerLayout';
import { AdminLayout } from '@/components/admin/AdminLayout';

const PAGE_TITLE = 'دليل الاستخدام';
const SITE_NAME = 'رحلة المعرفة بمهارات المستقبل';

/**
 * One URL for the docs centre, whoever is reading.
 *
 * The route is deliberately unguarded: a guest gets the public documents in a
 * plain shell, and a signed-in reader gets their role's documents inside their
 * own layout. That keeps a single shareable link working from the landing page,
 * from every sidebar, and from a link pasted into a chat.
 */
export default function DocsPage() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-[#38a093]" />
      </div>
    );
  }

  const signedIn = Boolean(user);
  const browser = <DocsBrowser signedIn={signedIn} />;

  const seo = <SEO title={PAGE_TITLE} description="دليل استخدام المنصة للطلاب والميسّرين والمنسّقين." />;

  const inLayout = (layout: ReactNode) => (
    <>
      {seo}
      {layout}
    </>
  );

  if (user?.role === 'student') {
    // StudentLayout reads passport/badge state from AchievementContext, which is
    // normally provided by StudentRouteGuard — this route has no guard.
    return inLayout(
      <AchievementProvider>
        <StudentLayout title={PAGE_TITLE}>{browser}</StudentLayout>
      </AchievementProvider>,
    );
  }

  if (user?.role === 'teacher') {
    return inLayout(<TeacherLayout title={PAGE_TITLE}>{browser}</TeacherLayout>);
  }

  if (user?.role === 'manager') {
    return inLayout(<ManagerLayout title={PAGE_TITLE}>{browser}</ManagerLayout>);
  }

  if (user?.role === 'admin') {
    return inLayout(<AdminLayout title={PAGE_TITLE}>{browser}</AdminLayout>);
  }

  return (
    <>
      {seo}
      <div dir="rtl" className="min-h-screen bg-gradient-to-b from-[#f7faf9] to-background">
        <header className="border-b border-[#38a093]/20 bg-card/80 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
            <Link to="/" className="flex items-center gap-3">
              <img src="/branding/logo.png" alt={SITE_NAME} className="h-11 object-contain dark:hidden" />
              <img src="/branding/logo-w.png" alt={SITE_NAME} className="hidden h-11 object-contain dark:block" />
              <span className="hidden text-sm font-bold text-[#244450] sm:block dark:text-foreground">
                {SITE_NAME}
              </span>
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              العودة للرئيسية
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-8">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-[#244450] sm:text-3xl dark:text-foreground">{PAGE_TITLE}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              كل ما تحتاج معرفته عن المنصة — ابحث أو تصفّح الأقسام.
            </p>
          </div>
          {browser}
        </main>
      </div>
    </>
  );
}
