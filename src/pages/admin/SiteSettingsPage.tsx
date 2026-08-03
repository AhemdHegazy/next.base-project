import { useSearchParams } from 'react-router-dom';
import { BarChart3, Handshake, HelpCircle, Phone, Settings2, Share2 } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { StatsTab } from '@/components/admin/site-settings/StatsTab';
import { PartnersTab } from '@/components/admin/site-settings/PartnersTab';
import { ContactTab } from '@/components/admin/site-settings/ContactTab';
import { SocialTab } from '@/components/admin/site-settings/SocialTab';
import { FaqsTab } from '@/components/admin/site-settings/FaqsTab';
import { GeneralTab } from '@/components/admin/site-settings/GeneralTab';

const TABS = ['general', 'stats', 'partners', 'contact', 'social', 'faqs'] as const;
type TabKey = (typeof TABS)[number];

const DEFAULT_TAB: TabKey = 'general';

/**
 * Everything the public landing page reads from the database: the "أرقام
 * تتحدث" cards, partner logos, the footer's contact details and social
 * links, and the FAQ list. Each tab owns its own load/save cycle.
 *
 * The active tab is mirrored into ?tab= so a tab can be linked to directly —
 * /admin/faqs redirects here as ?tab=faqs, which keeps the old bookmark working.
 */
export default function SiteSettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const requested = searchParams.get('tab') as TabKey | null;
  const active = requested && TABS.includes(requested) ? requested : DEFAULT_TAB;

  // replace: true so tab switching doesn't stack history entries the back button
  // would have to walk through one at a time.
  const handleChange = (value: string) => {
    setSearchParams(value === DEFAULT_TAB ? {} : { tab: value }, { replace: true });
  };

  return (
    <AdminLayout title="إعدادات الموقع">
      <Tabs value={active} onValueChange={handleChange} className="space-y-4">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="general" className="gap-2">
            <Settings2 className="h-4 w-4" />
            عام
          </TabsTrigger>
          <TabsTrigger value="stats" className="gap-2">
            <BarChart3 className="h-4 w-4" />
            الإحصائيات
          </TabsTrigger>
          <TabsTrigger value="partners" className="gap-2">
            <Handshake className="h-4 w-4" />
            الشركاء
          </TabsTrigger>
          <TabsTrigger value="contact" className="gap-2">
            <Phone className="h-4 w-4" />
            معلومات التواصل
          </TabsTrigger>
          <TabsTrigger value="social" className="gap-2">
            <Share2 className="h-4 w-4" />
            التواصل الاجتماعي
          </TabsTrigger>
          <TabsTrigger value="faqs" className="gap-2">
            <HelpCircle className="h-4 w-4" />
            الأسئلة الشائعة
          </TabsTrigger>
        </TabsList>

        <TabsContent value="general"><GeneralTab /></TabsContent>
        <TabsContent value="stats"><StatsTab /></TabsContent>
        <TabsContent value="partners"><PartnersTab /></TabsContent>
        <TabsContent value="contact"><ContactTab /></TabsContent>
        <TabsContent value="social"><SocialTab /></TabsContent>
        <TabsContent value="faqs"><FaqsTab /></TabsContent>
      </Tabs>
    </AdminLayout>
  );
}
