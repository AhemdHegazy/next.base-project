import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, PlusCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
import { adminApi } from '@/services/adminApiService';
import { toast } from 'sonner';

export type LevelBandType = 'assessment' | 'category';

interface LevelBand {
  id: number;
  name_ar: string;
  name_en?: string;
  min_score: number;
  max_score: number;
  color?: string | null;
  order: number;
}

interface Props {
  /** The scope to show. `null` keeps the sheet closed. */
  owner: { id: number; name: string } | null;
  type: LevelBandType;
  onClose: () => void;
  /** Fired after bands are generated, so the caller can refresh its counts. */
  onGenerated?: () => void;
}

/** type => the query param naming its owner. */
const OWNER_PARAM: Record<LevelBandType, 'assessment_id' | 'category_id'> = {
  assessment: 'assessment_id',
  category: 'category_id',
};

/** The ranges GenerateDefaultLevels will write, shown before the user commits. */
const PREVIEW: Record<LevelBandType, string> = {
  assessment: 'منخفض 40–93، متوسط 94–147، مرتفع 148–200',
  category: 'منخفض 10–23، متوسط 24–37، مرتفع 38–50',
};

/**
 * Read-only view of one scope's score bands, with a one-click generate for a
 * scope that has none.
 *
 * Editing lives on /admin/levels, which is already full CRUD — duplicating it
 * here would mean two places to keep in step. Shared by AssessmentsPage and
 * CategoriesPage, which need identical behaviour.
 */
export function LevelBandsSheet({ owner, type, onClose, onGenerated }: Props) {
  const [bands, setBands] = useState<LevelBand[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  const load = useCallback(async (ownerId: number) => {
    setLoading(true);
    try {
      const res = await adminApi.levels.list({ type, [OWNER_PARAM[type]]: ownerId });
      const payload = res.data as unknown as LevelBand[] | { data: LevelBand[] };
      const list = Array.isArray(payload) ? payload : payload?.data ?? [];
      setBands([...list].sort((a, b) => a.min_score - b.min_score));
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل المستويات');
      setBands([]);
    } finally { setLoading(false); }
  }, [type]);

  useEffect(() => {
    if (owner) load(owner.id);
    else setBands([]);
  }, [owner, load]);

  const generate = async () => {
    if (!owner) return;
    setGenerating(true);
    try {
      await adminApi.levels.generate({ type, owner_id: owner.id });
      toast.success('تم إنشاء المستويات');
      await load(owner.id);
      onGenerated?.();
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'فشل إنشاء المستويات');
    } finally { setGenerating(false); }
  };

  return (
    <Sheet open={!!owner} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="left" className="w-full sm:max-w-md overflow-y-auto" style={{ direction: 'rtl' }}>
        <SheetHeader className="text-right">
          <SheetTitle>المستويات — {owner?.name}</SheetTitle>
        </SheetHeader>

        {loading ? (
          <div className="mt-6 space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-14 rounded-lg border bg-muted animate-pulse" />
            ))}
          </div>
        ) : bands.length === 0 ? (
          <div className="mt-10 flex flex-col items-center gap-4 text-center">
            <p className="text-sm text-muted-foreground">لا توجد مستويات لهذا النطاق</p>
            <Button onClick={generate} disabled={generating}>
              {generating ? (
                <><Loader2 className="h-4 w-4 ml-2 animate-spin" /> جارٍ الإنشاء...</>
              ) : (
                <><PlusCircle className="h-4 w-4 ml-2" /> إنشاء المستويات الافتراضية</>
              )}
            </Button>
            <p className="text-xs text-muted-foreground">{PREVIEW[type]}</p>
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            {bands.map((band) => (
              <div key={band.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <span className="font-mono text-sm text-muted-foreground" dir="ltr">
                  {band.min_score} – {band.max_score}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm">{band.name_ar}</span>
                  <span
                    className="h-5 w-5 rounded-full border flex-shrink-0"
                    style={{ background: band.color ?? '#94a3b8' }}
                  />
                </div>
              </div>
            ))}
            <Button asChild variant="ghost" size="sm" className="w-full mt-2">
              <Link to="/admin/levels">
                <ArrowLeft className="h-4 w-4 ml-1" /> تعديل في صفحة المستويات
              </Link>
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
