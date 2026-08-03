import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowRight, Plus, Pencil, Trash2, ChevronDown, ChevronRight, List, Award, Map } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { STEP_TYPE_LABELS } from './StepListPage';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useEnglishFields } from '@/hooks/useEnglishFields';

interface Phase {
  id: number;
  title_ar: string;
  title_en: string;
  order: number;
  duration_hours?: number | null;
  is_external: boolean;
  stations_count?: number;
  stations?: Station[];
}

interface Station {
  id: number;
  title_ar: string;
  title_en: string;
  order: number;
  duration_hours?: number | null;
  steps_count?: number;
}

interface Activity {
  id: number;
  title_ar: string;
  title_en: string;
  type: string;
  order: number;
}

interface Journey {
  id: number;
  title_ar: string;
  title_en: string;
  is_active: boolean;
}

const emptyPhaseForm = { title_ar: '', title_en: '', duration_hours: '', is_external: false };
const emptyStationForm = { title_ar: '', title_en: '', duration_hours: '' };

export default function JourneyEditorPage() {
  const { enabled: enFields } = useEnglishFields();
  const { journeyId } = useParams<{ journeyId: string }>();
  const navigate = useNavigate();
  const id = Number(journeyId);

  const [journey, setJourney] = useState<Journey | null>(null);
  const [phases, setPhases] = useState<Phase[]>([]);
  const [stationsMap, setStationsMap] = useState<Record<number, Station[]>>({});
  const [activitiesMap, setActivitiesMap] = useState<Record<number, Activity[]>>({});
  const [expandedPhases, setExpandedPhases] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);

  // Phase dialog
  const [phaseDialog, setPhaseDialog] = useState(false);
  const [editingPhase, setEditingPhase] = useState<Phase | null>(null);
  const [phaseForm, setPhaseForm] = useState(emptyPhaseForm);
  const [phaseErrors, setPhaseErrors] = useState<Record<string, string>>({});

  // Station dialog
  const [stationDialog, setStationDialog] = useState(false);
  const [editingStation, setEditingStation] = useState<Station | null>(null);
  const [stationPhaseId, setStationPhaseId] = useState<number | null>(null);
  const [stationForm, setStationForm] = useState(emptyStationForm);
  const [stationErrors, setStationErrors] = useState<Record<string, string>>({});

  const [deleteTarget, setDeleteTarget] = useState<{ type: 'phase' | 'station'; item: Phase | Station; phaseId?: number } | null>(null);
  const [saving, setSaving] = useState(false);

  const clearPhaseError = (f: string) => setPhaseErrors(p => { const n = { ...p }; delete n[f]; return n; });
  const clearStationError = (f: string) => setStationErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const loadJourney = useCallback(async () => {
    try {
      setLoading(true);
      const [jRes, pRes] = await Promise.all([
        adminApi.journeys.get(id),
        adminApi.journeyPhases.list(id),
      ]);
      const j = (jRes.data as { data: Journey }).data ?? jRes.data as Journey;
      const p = (pRes.data as { data: Phase[] }).data ?? pRes.data as Phase[];
      setJourney(j);
      setPhases(p.sort((a, b) => a.order - b.order));
    } catch {
      toast.error('فشل تحميل الرحلة');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { loadJourney(); }, [loadJourney]);

  const loadStations = async (phaseId: number) => {
    try {
      const res = await adminApi.journeyStations.list(phaseId);
      const stations = (res.data as { data: Station[] }).data ?? res.data as Station[];
      setStationsMap(prev => ({ ...prev, [phaseId]: stations.sort((a, b) => a.order - b.order) }));
    } catch {
      toast.error('فشل تحميل المحطات');
    }
  };

  const loadActivities = async (phaseId: number) => {
    try {
      const res = await adminApi.journeyActivities.list(id, phaseId);
      const activities = (res.data as { data: Activity[] }).data ?? res.data as Activity[];
      setActivitiesMap(prev => ({ ...prev, [phaseId]: activities.sort((a, b) => a.order - b.order) }));
    } catch {
      toast.error('فشل تحميل الأنشطة');
    }
  };

  const toggleExpand = (phaseId: number) => {
    setExpandedPhases(prev => {
      const next = new Set(prev);
      if (next.has(phaseId)) {
        next.delete(phaseId);
      } else {
        next.add(phaseId);
        if (!stationsMap[phaseId]) loadStations(phaseId);
        if (!activitiesMap[phaseId]) loadActivities(phaseId);
      }
      return next;
    });
  };

  // ── Phase CRUD ──────────────────────────────────────────────────────────────
  const openCreatePhase = () => {
    setEditingPhase(null);
    setPhaseForm(emptyPhaseForm);
    setPhaseErrors({});
    setPhaseDialog(true);
  };

  const openEditPhase = (p: Phase) => {
    setEditingPhase(p);
    setPhaseForm({ title_ar: p.title_ar, title_en: p.title_en, duration_hours: String(p.duration_hours ?? ''), is_external: p.is_external });
    setPhaseErrors({});
    setPhaseDialog(true);
  };

  const savePhase = async () => {
    setSaving(true);
    const payload = { ...phaseForm, duration_hours: phaseForm.duration_hours ? Number(phaseForm.duration_hours) : null };
    try {
      if (editingPhase) {
        await adminApi.journeyPhases.update(id, editingPhase.id, payload);
        toast.success('تم تحديث المرحلة');
      } else {
        await adminApi.journeyPhases.create(id, payload);
        toast.success('تمت إضافة المرحلة');
      }
      setPhaseDialog(false);
      loadJourney();
    } catch (err) {
      handleFormError(err, setPhaseErrors, 'فشل حفظ المرحلة');
    } finally {
      setSaving(false);
    }
  };

  // ── Station CRUD ────────────────────────────────────────────────────────────
  const openCreateStation = (phaseId: number) => {
    setEditingStation(null);
    setStationPhaseId(phaseId);
    setStationForm(emptyStationForm);
    setStationErrors({});
    setStationDialog(true);
  };

  const openEditStation = (s: Station, phaseId: number) => {
    setEditingStation(s);
    setStationPhaseId(phaseId);
    setStationForm({ title_ar: s.title_ar, title_en: s.title_en, duration_hours: String(s.duration_hours ?? '') });
    setStationErrors({});
    setStationDialog(true);
  };

  const saveStation = async () => {
    if (!stationPhaseId) return;
    setSaving(true);
    const payload = { ...stationForm, duration_hours: stationForm.duration_hours ? Number(stationForm.duration_hours) : null };
    try {
      if (editingStation) {
        await adminApi.journeyStations.update(stationPhaseId, editingStation.id, payload);
        toast.success('تم تحديث المحطة');
      } else {
        await adminApi.journeyStations.create(stationPhaseId, payload);
        toast.success('تمت إضافة المحطة');
      }
      setStationDialog(false);
      loadStations(stationPhaseId);
    } catch (err) {
      handleFormError(err, setStationErrors, 'فشل حفظ المحطة');
    } finally {
      setSaving(false);
    }
  };

  // ── Delete ──────────────────────────────────────────────────────────────────
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.type === 'phase') {
        await adminApi.journeyPhases.remove(id, deleteTarget.item.id);
        toast.success('تم حذف المرحلة');
        loadJourney();
      } else {
        await adminApi.journeyStations.remove(deleteTarget.phaseId!, deleteTarget.item.id);
        toast.success('تم حذف المحطة');
        loadStations(deleteTarget.phaseId!);
      }
      setDeleteTarget(null);
    } catch {
      toast.error('فشل الحذف');
    }
  };

  if (loading) {
    return <AdminLayout><div className="text-center py-20 text-muted-foreground">جارٍ التحميل…</div></AdminLayout>;
  }

  return (
    <AdminLayout>
      <div className="space-y-6" dir="rtl">
        {/* Header. Wraps: the breadcrumb, the journey title and two long-labelled
            actions cannot share one row below ~700px. */}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => navigate('/admin/journeys')}>
            <ArrowRight className="h-4 w-4 ml-1" />
            الرحلات
          </Button>
          <span className="text-muted-foreground">/</span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl sm:text-2xl font-bold">{journey?.title_ar}</h1>
            <p className="truncate text-sm text-muted-foreground">{journey?.title_en}</p>
          </div>
          <Button variant="outline" onClick={() => navigate(`/admin/journeys/${id}/map`)}>
            <Map className="h-4 w-4 ml-1" />
            معاينة تفاعلية
          </Button>
          <Button variant="outline" onClick={() => navigate(`/admin/journeys/${id}/passport-design`)}>
            <Award className="h-4 w-4 ml-1" />
            تصميم جواز المعرفة
          </Button>
        </div>

        {/* Phase list */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">المراحل</h2>
            <Button size="sm" onClick={openCreatePhase}>
              <Plus className="h-4 w-4 ml-1" />
              إضافة مرحلة
            </Button>
          </div>

          {phases.length === 0 && (
            <div className="text-center py-12 text-muted-foreground rounded-lg border border-dashed">
              لا توجد مراحل بعد — أضف مرحلة للبدء
            </div>
          )}

          {phases.map(phase => {
            const expanded = expandedPhases.has(phase.id);
            const stations = stationsMap[phase.id] ?? [];
            const activities = activitiesMap[phase.id] ?? [];
            return (
              <div key={phase.id} className="rounded-lg border bg-card">
                {/* Phase row. Wraps on a narrow screen: three actions plus a phase
                    title do not fit a phone row, and `shrink-0` next to a
                    non-truncating label pushed the buttons off the page edge. */}
                <div className="flex flex-wrap items-center gap-3 p-4">
                  <button
                    className="flex min-w-0 flex-1 items-center gap-2 text-right hover:opacity-80 transition-opacity"
                    onClick={() => toggleExpand(phase.id)}
                  >
                    {expanded ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
                    <div className="min-w-0">
                      <div className="font-semibold flex items-center gap-2">
                        <span className="truncate">{phase.title_ar}</span>
                        {phase.is_external && <Badge variant="outline" className="shrink-0 text-xs">خارجية</Badge>}
                      </div>
                      <div className="truncate text-xs text-muted-foreground pt-2">{phase.title_en} {phase.duration_hours ? `· ${phase.duration_hours} ساعة` : ''}</div>
                    </div>
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="ghost" onClick={() => navigate(`/admin/journeys/${id}/phases/${phase.id}/activities`)}>
                      <List className="h-3 w-3 ml-1" />
                      الأنشطة
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => openEditPhase(phase)}>
                      <Pencil className="h-3 w-3" />
                    </Button>
                    <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget({ type: 'phase', item: phase })}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>

                {/* Stations */}
                {expanded && (
                  <div className="border-t px-4 pb-4 pt-3 space-y-2">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-muted-foreground">المحطات</span>
                      <Button size="sm" variant="ghost" onClick={() => openCreateStation(phase.id)}>
                        <Plus className="h-3 w-3 ml-1" />
                        إضافة محطة
                      </Button>
                    </div>

                    {phase.is_external && (
                      <p className="text-xs text-muted-foreground pt-2pb-1">مرحلة خارجية — لا تظهر للطالب في المنصة ولا تُحتسب في تقدّمه.</p>
                    )}

                    {stations.map(station => (
                      <div key={station.id} className="flex flex-wrap items-center gap-3 rounded-md border bg-muted/30 px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium text-sm">{station.title_ar}</div>
                          <div className="truncate text-xs text-muted-foreground pt-2">{station.title_en} {station.duration_hours ? `· ${station.duration_hours} ساعة` : ''}</div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          <Button size="sm" variant="ghost" onClick={() => navigate(`/admin/journeys/${id}/stations/${station.id}/steps`)}>
                            <List className="h-3 w-3 ml-1" />
                            الأنشطة
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => openEditStation(station, phase.id)}>
                            <Pencil className="h-3 w-3" />
                          </Button>
                          <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget({ type: 'station', item: station, phaseId: phase.id })}>
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    ))}

                    {/* No stations → show phase-direct activities inline */}
                    {stations.length === 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-sm font-medium text-muted-foreground">الأنشطة</span>
                          <Button size="sm" variant="ghost" onClick={() => navigate(`/admin/journeys/${id}/phases/${phase.id}/activities`)}>
                            <Plus className="h-3 w-3 ml-1" />
                            إضافة نشاط
                          </Button>
                        </div>
                        {activities.length === 0 ? (
                          <div className="text-center py-4 text-muted-foreground text-sm rounded border border-dashed">
                            لا توجد محطات أو أنشطة
                          </div>
                        ) : (
                          activities.map(activity => (
                            <button
                              key={activity.id}
                              className="w-full text-right flex items-center gap-3 rounded-md border bg-muted/30 px-3 py-2 hover:bg-accent/50 transition-colors"
                              onClick={() => navigate(`/admin/journeys/${id}/phases/${phase.id}/activities`)}
                            >
                              <span className="w-6 h-6 rounded-full bg-muted flex items-center justify-center text-xs font-bold shrink-0">{activity.order}</span>
                              <div className="flex-1 min-w-0">
                                <div className="font-medium text-sm truncate">{activity.title_ar}</div>
                                <div className="text-xs text-muted-foreground pt-2">{STEP_TYPE_LABELS[activity.type] ?? activity.type}</div>
                              </div>
                              <List className="h-3 w-3 text-muted-foreground shrink-0" />
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Phase Dialog */}
      <Dialog open={phaseDialog} onOpenChange={setPhaseDialog}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingPhase ? 'تعديل المرحلة' : 'إضافة مرحلة'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>العنوان بالعربية *</Label>
              <Input
                className={cn(phaseErrors.title_ar && 'border-destructive')}
                value={phaseForm.title_ar}
                onChange={e => { clearPhaseError('title_ar'); setPhaseForm({ ...phaseForm, title_ar: e.target.value }); }}
              />
              <FieldError msg={phaseErrors.title_ar} />
            </div>
            {enFields && (
              <div className="space-y-1">
                <Label>العنوان بالإنجليزية</Label>
                <Input
                  className={cn(phaseErrors.title_en && 'border-destructive')}
                  value={phaseForm.title_en}
                  onChange={e => { clearPhaseError('title_en'); setPhaseForm({ ...phaseForm, title_en: e.target.value }); }}
                />
                <FieldError msg={phaseErrors.title_en} />
              </div>
            )}
            <div className="space-y-1">
              <Label>المدة (بالساعات)</Label>
              <Input
                type="number"
                min={0}
                value={phaseForm.duration_hours}
                onChange={e => setPhaseForm({ ...phaseForm, duration_hours: e.target.value })}
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                id="is_external"
                type="checkbox"
                checked={phaseForm.is_external}
                onChange={e => setPhaseForm({ ...phaseForm, is_external: e.target.checked })}
                className="h-4 w-4"
              />
              <Label htmlFor="is_external">مرحلة خارجية (لا تُتتبع في المنصة)</Label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setPhaseDialog(false)}>إلغاء</Button>
              <Button onClick={savePhase} disabled={saving}>{saving ? 'جارٍ الحفظ…' : 'حفظ'}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Station Dialog */}
      <Dialog open={stationDialog} onOpenChange={setStationDialog}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingStation ? 'تعديل المحطة' : 'إضافة محطة'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>العنوان بالعربية *</Label>
              <Input
                className={cn(stationErrors.title_ar && 'border-destructive')}
                value={stationForm.title_ar}
                onChange={e => { clearStationError('title_ar'); setStationForm({ ...stationForm, title_ar: e.target.value }); }}
              />
              <FieldError msg={stationErrors.title_ar} />
            </div>
            {enFields && (
              <div className="space-y-1">
                <Label>العنوان بالإنجليزية</Label>
                <Input
                  className={cn(stationErrors.title_en && 'border-destructive')}
                  value={stationForm.title_en}
                  onChange={e => { clearStationError('title_en'); setStationForm({ ...stationForm, title_en: e.target.value }); }}
                />
                <FieldError msg={stationErrors.title_en} />
              </div>
            )}
            <div className="space-y-1">
              <Label>المدة (بالساعات)</Label>
              <Input
                type="number"
                min={0}
                value={stationForm.duration_hours}
                onChange={e => setStationForm({ ...stationForm, duration_hours: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setStationDialog(false)}>إلغاء</Button>
              <Button onClick={saveStation} disabled={saving}>{saving ? 'جارٍ الحفظ…' : 'حفظ'}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <AlertDialog open={!!deleteTarget} onOpenChange={v => !v && setDeleteTarget(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>تأكيد الحذف</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من حذف "{deleteTarget?.item.title_ar}"؟ لا يمكن التراجع عن هذا الإجراء.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-row-reverse">
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive hover:bg-destructive/90">حذف</AlertDialogAction>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
