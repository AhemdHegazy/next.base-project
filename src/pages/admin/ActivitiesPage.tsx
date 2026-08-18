import { useCallback, useEffect, useState } from 'react';
import { Pencil, X, Check } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface RubricEntry { label: string; description: string }
interface Activity {
  id: number;
  title_ar: string;
  title_en: string;
  station: number;
  duration_minutes: number;
  min_score: number;
  max_score: number;
  rubric_json: Record<string, RubricEntry>;
}

export default function AdminActivitiesPage() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);

  const [editingScoreId, setEditingScoreId] = useState<number | null>(null);
  const [minScore, setMinScore] = useState<number>(0);
  const [maxScore, setMaxScore] = useState<number>(10);

  const [editingRubricId, setEditingRubricId] = useState<number | null>(null);
  const [rubricText, setRubricText] = useState('');
  const [rubricError, setRubricError] = useState('');

  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.activities.list();
      const payload = res.data as { data: Activity[] };
      setActivities(payload.data ?? []);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الأنشطة');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const startEditScore = (act: Activity) => {
    setEditingScoreId(act.id);
    setMinScore(act.min_score);
    setMaxScore(act.max_score);
  };

  const saveScore = async (id: number) => {
    if (minScore >= maxScore) {
      toast.error('الحد الأدنى يجب أن يكون أقل من الحد الأقصى');
      return;
    }
    setSaving(true);
    try {
      await adminApi.activities.update(id, { min_score: minScore, max_score: maxScore });
      toast.success('تم تحديث نطاق الدرجات');
      setEditingScoreId(null);
      await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل تحديث الدرجات');
    } finally { setSaving(false); }
  };

  const startEditRubric = (act: Activity) => {
    setEditingRubricId(act.id);
    setRubricText(JSON.stringify(act.rubric_json, null, 2));
    setRubricError('');
  };

  const saveRubric = async (id: number) => {
    setRubricError('');
    let parsed;
    try {
      parsed = JSON.parse(rubricText);
    } catch {
      setRubricError('تنسيق JSON غير صحيح');
      return;
    }
    setSaving(true);
    try {
      await adminApi.activities.update(id, { rubric_json: parsed });
      toast.success('تم تحديث معيار التقييم');
      setEditingRubricId(null);
      await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل تحديث معيار التقييم');
    } finally { setSaving(false); }
  };

  const stations = [1, 2, 3];

  return (
    <AdminLayout title="الأنشطة">
      <div className="space-y-6">
        {loading ? (
          Array.from({ length: 3 }).map((_, si) => (
            <div key={si} className="space-y-2 admin-card-in" style={{ animationDelay: `${si * 80}ms` }}>
              <div className="admin-shimmer-row" style={{ width: '120px' }} />
              <div className="rounded-lg border overflow-hidden">
                {Array.from({ length: 4 }).map((_, ri) => (
                  <div key={ri} className="px-4 py-3 border-b last:border-b-0">
                    <div className="admin-shimmer-row" style={{ animationDelay: `${(si * 4 + ri) * 60}ms` }} />
                  </div>
                ))}
              </div>
            </div>
          ))
        ) : (
          stations.map((station, si) => {
            const stationActs = activities.filter((a) => a.station === station);
            return (
              <div key={station} className="space-y-2 admin-card-in" style={{ animationDelay: `${si * 100}ms` }}>
                <h2 className="text-lg font-semibold text-muted-foreground">محطة <span dir="ltr">{station}</span></h2>
                <div className="rounded-lg border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                      <tr>
                        <th className="px-4 py-3 text-right font-medium text-muted-foreground">العنوان</th>
                        <th className="px-4 py-3 text-right font-medium text-muted-foreground">المدة</th>
                        <th className="px-4 py-3 text-right font-medium text-muted-foreground">الحد الأدنى / الأقصى</th>
                        <th className="px-4 py-3 text-right font-medium text-muted-foreground">معيار التقييم</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stationActs.map((act, ri) => (
                        <tr key={act.id} className="border-t hover:bg-muted/30 transition-colors admin-row-in" style={{ animationDelay: `${(si * 4 + ri) * 35}ms` }}>
                          <td className="px-4 py-3">
                            <div>{act.title_en}</div>
                            <div className="text-xs text-muted-foreground pt-2">{act.title_ar}</div>
                          </td>
                          <td className="px-4 py-3"><span dir="ltr">{act.duration_minutes}</span> دقيقة</td>
                          <td className="px-4 py-3">
                            {editingScoreId === act.id ? (
                              <div className="flex items-end gap-2">
                                <div className="w-20">
                                  <Input type="number" min={0} max={10} value={minScore}
                                    onChange={(e) => setMinScore(Number(e.target.value))} />
                                </div>
                                <div className="w-20">
                                  <Input type="number" min={0} max={10} value={maxScore}
                                    onChange={(e) => setMaxScore(Number(e.target.value))} />
                                </div>
                                <Button size="sm" onClick={() => saveScore(act.id)} disabled={saving}>
                                  <Check className="h-4 w-4" />
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => setEditingScoreId(null)}>
                                  <X className="h-4 w-4" />
                                </Button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <Badge variant="outline">{act.min_score} – {act.max_score}</Badge>
                                <Button size="icon" variant="ghost" onClick={() => startEditScore(act)}>
                                  <Pencil className="h-3 w-3" />
                                </Button>
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {editingRubricId === act.id ? (
                              <div className="space-y-1">
                                <textarea
                                  className="w-full text-xs font-mono border rounded p-2 min-h-[120px] bg-background"
                                  value={rubricText}
                                  onChange={(e) => setRubricText(e.target.value)}
                                />
                                {rubricError && (
                                  <p className="text-xs text-destructive">{rubricError}</p>
                                )}
                                <div className="flex gap-1">
                                  <Button size="sm" onClick={() => saveRubric(act.id)} disabled={saving}>
                                    <Check className="h-3 w-3" />
                                  </Button>
                                  <Button size="sm" variant="ghost" onClick={() => setEditingRubricId(null)}>
                                    <X className="h-3 w-3" />
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <Button size="sm" variant="outline" onClick={() => startEditRubric(act)}>
                                <Pencil className="h-3 w-3 mr-1" /> تعديل
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {stationActs.length === 0 && (
                        <tr><td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">لا توجد أنشطة</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })
        )}
      </div>
    </AdminLayout>
  );
}
