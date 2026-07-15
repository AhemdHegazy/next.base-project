import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Compass, ChevronLeft } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface DomainRow {
  id: number;
  name_ar: string;
  name_en: string;
  color?: string | null;
  paths_count: number;
  roles_count: number;
  related_values_count: number;
}

/**
 * The skill domains, each drilling into its own paths & roles CRUD.
 *
 * Domains are global (one shared set) — before that was true this page listed
 * one row per assessment copy, i.e. the same four names twice over.
 */
export default function CareerPathsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<DomainRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.careerPaths.categories();
      const payload = res.data as unknown as DomainRow[] | { data: DomainRow[] };
      setItems(Array.isArray(payload) ? payload : payload?.data ?? []);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل المجالات');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <AdminLayout title="المسارات والأدوار">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          اختر المجال لإدارة المسارات المهنية المستقبلية والأدوار المتوقعة الخاصة به.
        </p>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-xl border bg-card animate-pulse h-36" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border bg-card py-12 text-center text-muted-foreground">لا توجد مجالات</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(`/admin/career-paths/${item.id}`)}
                className="rounded-xl border bg-card overflow-hidden text-right admin-row-in hover:border-primary/40 hover:bg-muted/30 transition-colors flex flex-col"
                style={{ animationDelay: `${idx * 40}ms` }}
              >
                <span className="h-1.5 w-full" style={{ background: item.color ?? 'hsl(var(--primary))' }} />
                <span className="flex-1 p-4 flex flex-col gap-3">
                  {/* RTL flex-start = right: the icon leads, the name trails to its left */}
                  <span className="flex items-center gap-2">
                    <span
                      className="p-2 rounded-lg flex-shrink-0"
                      style={{ background: `${item.color ?? '#6366f1'}1a` }}
                    >
                      <Compass className="h-4 w-4" style={{ color: item.color ?? undefined }} />
                    </span>
                    <span className="font-semibold text-sm truncate">{item.name_ar}</span>
                  </span>

                  <span className="flex items-center justify-between mt-auto pt-2 border-t">
                    <ChevronLeft className="h-4 w-4 text-muted-foreground" />
                    <span className="flex items-center gap-1.5 flex-wrap">
                      <Badge variant="outline" className="text-xs">
                        <span dir="ltr">{item.paths_count ?? 0}</span>&nbsp;مسار
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        <span dir="ltr">{item.roles_count ?? 0}</span>&nbsp;دور
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        <span dir="ltr">{item.related_values_count ?? 0}</span>&nbsp;قيمة مرتبطة
                      </Badge>
                    </span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
