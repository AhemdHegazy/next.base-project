import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FileText } from 'lucide-react';
import { ManagerLayout } from '@/components/manager/ManagerLayout';
import { managerApi } from '@/services/managerApiService';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface ReportLink {
  id: number;
  title: string;
  link: string;
  description?: string;
  is_active: boolean;
}

export default function ManagerReportLinksPage() {
  const [items, setItems] = useState<ReportLink[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await managerApi.reportLinks.list();
      const payload = res.data as unknown as ReportLink[] | { data: ReportLink[] };
      setItems(Array.isArray(payload) ? payload : (payload as { data: ReportLink[] }).data ?? []);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل روابط التقارير');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <ManagerLayout title="روابط التقارير">
      <div dir="rtl" className="space-y-4">
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-xl border bg-card animate-pulse h-40" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4 text-center px-6 rounded-lg border border-border bg-card">
            <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center">
              <FileText className="h-8 w-8 text-muted-foreground" />
            </div>
            <div>
              <p className="text-base font-medium text-foreground">لا توجد تقارير</p>
              <p className="text-sm text-muted-foreground mt-1"  style="min-height: 35px;">ستظهر روابط التقارير هنا عند إضافتها</p>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <div key={item.id} className="rounded-xl border bg-card p-5 flex flex-col gap-3">
                <div className="flex items-start gap-2">
                  <FileText className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
                  <h3 className="font-semibold text-sm leading-tight text-right flex-1">{item.title}</h3>
                </div>
                {item.description && (
                  <p className="text-xs text-muted-foreground leading-relaxed text-right">{item.description}</p>
                )}
                <Button asChild className="w-full mt-auto" size="sm">
                  <a href={item.link} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4 ml-2" />
                    فتح التقرير
                  </a>
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ManagerLayout>
  );
}
