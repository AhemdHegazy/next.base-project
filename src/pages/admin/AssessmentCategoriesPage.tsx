import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  MoreVertical, Trash2, HelpCircle, ChevronRight, Link2,
  SlidersHorizontal, PlusCircle, Pencil, Info, Settings2,
} from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { adminApi } from '@/services/adminApiService';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import type { SkillDomain } from './CategoriesPage';
import { useEnglishFields } from '@/hooks/useEnglishFields';

interface Assessment { id: number; title_ar: string; title_en: string }

interface CatOption { id: number; text_ar: string; text_en?: string; weight: number; type: 'positive' | 'negative'; order: number }
interface CatOptForm { text_ar: string; text_en: string; weight: string; type: 'positive' | 'negative' }
const emptyCatOptForm: CatOptForm = { text_ar: '', text_en: '', weight: '1', type: 'positive' };

function unwrapList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  const d = (payload as { data?: T[] })?.data;
  return Array.isArray(d) ? d : [];
}

/**
 * Which global skill domains an assessment tests.
 *
 * The domains themselves are created and edited in CategoriesPage — here you
 * only link/unlink them, and the question counts shown are THIS assessment's.
 */
export default function AssessmentCategoriesPage() {
  const { enabled: enFields, arLabel, pairGrid } = useEnglishFields();
  const { assessmentId } = useParams<{ assessmentId: string }>();
  const navigate = useNavigate();
  const id = Number(assessmentId);

  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [items, setItems] = useState<SkillDomain[]>([]);
  const [allDomains, setAllDomains] = useState<SkillDomain[]>([]);
  const [loading, setLoading] = useState(true);
  const [linking, setLinking] = useState(false);
  const [linkSelection, setLinkSelection] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [detachItem, setDetachItem] = useState<SkillDomain | null>(null);
  const [detaching, setDetaching] = useState(false);

  // Domain options sheet state (options are per assessment + domain)
  const [optCategory, setOptCategory] = useState<SkillDomain | null>(null);
  const [optItems, setOptItems] = useState<CatOption[]>([]);
  const [optLoading, setOptLoading] = useState(false);
  const [asmHasOptions, setAsmHasOptions] = useState(false);
  const [optCreatingType, setOptCreatingType] = useState<'positive' | 'negative' | null>(null);
  const [optEditing, setOptEditing] = useState<CatOption | null>(null);
  const [optDeleteId, setOptDeleteId] = useState<number | null>(null);
  const [optForm, setOptForm] = useState<CatOptForm>(emptyCatOptForm);
  const [optSaving, setOptSaving] = useState(false);
  const [optDeleting, setOptDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [linkedRes, allRes, asmRes] = await Promise.all([
        adminApi.assessmentCategories.list(id),
        adminApi.categories.list(),
        adminApi.assessments.get(id),
      ]);
      setItems(unwrapList<SkillDomain>(linkedRes.data));
      setAllDomains(unwrapList<SkillDomain>(allRes.data));

      const asm = asmRes.data as unknown as Assessment | { data: Assessment };
      setAssessment('id' in (asm as Assessment) ? asm as Assessment : (asm as { data: Assessment }).data ?? null);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل المجالات');
    } finally { setLoading(false); }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const openLink = () => {
    setLinkSelection(new Set(items.map(i => i.id)));
    setLinking(true);
  };

  const toggleLink = (categoryId: number) =>
    setLinkSelection(prev => {
      const next = new Set(prev);
      if (next.has(categoryId)) next.delete(categoryId); else next.add(categoryId);
      return next;
    });

  const submitLink = async () => {
    const toAttach = [...linkSelection].filter(cid => !items.some(i => i.id === cid));

    if (toAttach.length === 0) {
      setLinking(false);
      return;
    }

    setSaving(true);
    try {
      await adminApi.assessmentCategories.attach(id, toAttach);
      toast.success('تم ربط المجالات');
      setLinking(false); await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل ربط المجالات');
    } finally { setSaving(false); }
  };

  const submitDetach = async () => {
    if (!detachItem) return;
    setDetaching(true);
    try {
      await adminApi.assessmentCategories.detach(id, detachItem.id);
      toast.success('تم إلغاء ربط المجال');
      setDetachItem(null); await load();
    } catch (err) {
      console.error(err);
      // Refused (422) while this assessment still has questions in the domain.
      toast.error(err instanceof Error ? err.message : 'فشل إلغاء الربط');
    } finally { setDetaching(false); }
  };

  const reloadCatOpts = async (catId: number) => {
    const res = await adminApi.categoryOptions.list(id, catId);
    setOptItems(unwrapList<CatOption>(res.data));
  };

  const openOptionsSheet = async (cat: SkillDomain) => {
    setOptCategory(cat);
    setOptLoading(true);
    try {
      const [catRes, asmRes] = await Promise.all([
        adminApi.categoryOptions.list(id, cat.id),
        adminApi.assessmentOptions.list(id),
      ]);
      setOptItems(unwrapList<CatOption>(catRes.data));
      setAsmHasOptions(unwrapList<CatOption>(asmRes.data).length > 0);
    } catch { setOptItems([]); setAsmHasOptions(false); }
    finally { setOptLoading(false); }
  };

  const openOptCreate = (type: 'positive' | 'negative') => {
    setOptForm({ ...emptyCatOptForm, type });
    setOptCreatingType(type);
  };

  const openOptEdit = (opt: CatOption) => {
    setOptForm({ text_ar: opt.text_ar, text_en: opt.text_en ?? '', weight: String(opt.weight), type: opt.type });
    setOptEditing(opt);
  };

  const submitOptCreate = async () => {
    if (!optCategory || !optCreatingType || !optForm.text_ar.trim()) return;
    setOptSaving(true);
    try {
      await adminApi.categoryOptions.create(id, optCategory.id, { text_ar: optForm.text_ar, text_en: optForm.text_en || null, weight: Number(optForm.weight), type: optForm.type });
      setOptCreatingType(null);
      await reloadCatOpts(optCategory.id);
    } catch {
      toast.error('فشل إضافة الخيار');
    } finally { setOptSaving(false); }
  };

  const submitOptUpdate = async () => {
    if (!optCategory || !optEditing) return;
    setOptSaving(true);
    try {
      await adminApi.categoryOptions.update(id, optCategory.id, optEditing.id, { text_ar: optForm.text_ar, text_en: optForm.text_en || null, weight: Number(optForm.weight), type: optForm.type });
      setOptEditing(null);
      await reloadCatOpts(optCategory.id);
    } catch {
      toast.error('فشل تحديث الخيار');
    } finally { setOptSaving(false); }
  };

  const submitOptDelete = async () => {
    if (!optCategory || optDeleteId === null) return;
    setOptDeleting(true);
    try {
      await adminApi.categoryOptions.remove(id, optCategory.id, optDeleteId);
      setOptDeleteId(null);
      await reloadCatOpts(optCategory.id);
    } catch {
      toast.error('فشل حذف الخيار');
    } finally { setOptDeleting(false); }
  };

  const ActionMenu = ({ item }: { item: SkillDomain }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" style={{ direction: 'rtl' }}>
        <DropdownMenuItem onClick={() => navigate(`/admin/assessments/${id}/categories/${item.id}/questions`)}>
          <HelpCircle className="ml-2 h-4 w-4" /> إدارة الأسئلة
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openOptionsSheet(item)}>
          <SlidersHorizontal className="ml-2 h-4 w-4" /> خيارات المجال
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate('/admin/categories')}>
          <Settings2 className="ml-2 h-4 w-4" /> تعديل المجال (عام)
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-destructive" onClick={() => setDetachItem(item)}>
          <Trash2 className="ml-2 h-4 w-4" /> إلغاء الربط
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <AdminLayout title="مجالات الاختبار">
      <div className="space-y-4">
        <nav className="flex items-center gap-1 text-sm text-muted-foreground flex-row-reverse">
          <Link to="/admin/assessments" className="hover:text-foreground">الاختبارات</Link>
          <ChevronRight className="h-4 w-4" />
          <span className="text-foreground font-medium">{assessment?.title_ar ?? '...'}</span>
          <ChevronRight className="h-4 w-4" />
          <span>المجالات</span>
        </nav>

        <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
          <Info className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <p>المجالات مشتركة بين جميع الاختبارات. هنا تختار المجالات التي يقيسها هذا الاختبار فقط — لتعديل أسماء المجالات أو إضافة مجال جديد، افتح <Link to="/admin/categories" className="underline font-medium">مجالات المهارات</Link>.</p>
        </div>

        <div className="flex items-center justify-end">
          <Button onClick={openLink}><Link2 className="h-4 w-4 ml-2" /> ربط المجالات</Button>
        </div>

        <AdminTableShell>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">الترتيب</TableHead>
                <TableHead className="text-right">المجال</TableHead>
                <TableHead className="text-right">الوزن</TableHead>
                <TableHead className="text-right">أسئلة هذا الاختبار</TableHead>
                <TableHead className="text-right">الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <AdminShimmer cols={5} rows={4} />
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                    لا توجد مجالات مرتبطة بهذا الاختبار — اضغط «ربط المجالات».
                  </TableCell>
                </TableRow>
              ) : (
                [...items].sort((a, b) => a.order - b.order).map((item, idx) => (
                  <TableRow key={item.id} className="admin-table-row admin-row-in" style={{ animationDelay: `${idx * 25}ms` }}>
                    <TableCell className="text-right"><span dir="ltr">{item.order}</span></TableCell>
                    <TableCell className="text-right font-medium">
                      <span className="flex items-center gap-2 justify-start">
                        {item.color && <span className="w-3 h-3 rounded-full border flex-shrink-0" style={{ background: item.color }} />}
                        {item.name_ar}
                      </span>
                    </TableCell>
                    <TableCell className="text-right"><Badge variant="outline"><span dir="ltr">{item.weight}</span></Badge></TableCell>
                    <TableCell className="text-right"><Badge variant="outline"><span dir="ltr">{item.questions_count ?? 0}</span></Badge></TableCell>
                    <TableCell className="text-right"><ActionMenu item={item} /></TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </AdminTableShell>

        {/* Link domains */}
        <Dialog open={linking} onOpenChange={(o) => !o && setLinking(false)}>
          <DialogContent className="max-w-md" style={{ direction: 'rtl' }}>
            <DialogHeader><DialogTitle>ربط المجالات بهذا الاختبار</DialogTitle></DialogHeader>
            <div className="space-y-2 mt-3 max-h-80 overflow-y-auto">
              {allDomains.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">لا توجد مجالات. أضِف مجالاً أولاً.</p>
              )}
              {[...allDomains].sort((a, b) => a.order - b.order).map((d) => {
                const alreadyLinked = items.some(i => i.id === d.id);
                return (
                  <label
                    key={d.id}
                    className="flex items-center gap-3 rounded-lg border p-3 cursor-pointer hover:bg-muted/40 transition-colors"
                  >
                    <Checkbox
                      checked={linkSelection.has(d.id)}
                      // Unlinking is a guarded action (questions would be orphaned), so it
                      // goes through the row menu rather than this checkbox.
                      disabled={alreadyLinked}
                      onCheckedChange={() => toggleLink(d.id)}
                    />
                    {d.color && <span className="w-3 h-3 rounded-full border flex-shrink-0" style={{ background: d.color }} />}
                    <span className="flex-1 text-sm font-medium">{d.name_ar}</span>
                    {alreadyLinked && <Badge variant="outline" className="text-xs">مرتبط</Badge>}
                  </label>
                );
              })}
            </div>
            <DialogFooter>
              <Button onClick={submitLink} disabled={saving} className="w-full mt-3">
                {saving ? 'جارٍ الحفظ...' : 'حفظ'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={!!detachItem} onOpenChange={(o) => !o && setDetachItem(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>إلغاء ربط المجال؟</AlertDialogTitle>
              <AlertDialogDescription>
                لن يُحذف المجال — سيبقى متاحاً للاختبارات الأخرى. سيُرفض الإلغاء إذا كان هذا
                الاختبار يحتوي على أسئلة في هذا المجال.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={detaching}>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={submitDetach} disabled={detaching}>{detaching ? 'جارٍ...' : 'إلغاء الربط'}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Domain options sheet (per assessment + domain) */}
        <Sheet open={!!optCategory} onOpenChange={(o) => !o && setOptCategory(null)}>
          <SheetContent side="left" className="w-full sm:max-w-lg overflow-y-auto" style={{ direction: 'rtl' }}>
            <SheetHeader className="text-right">
              <SheetTitle>خيارات المجال — {optCategory?.name_ar}</SheetTitle>
            </SheetHeader>

            <div className="mt-4 flex items-start gap-2 rounded-lg border border-muted bg-muted/40 p-3 text-xs text-muted-foreground pt-2">
              <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
              <p>هذه الخيارات تخص هذا الاختبار في هذا المجال فقط، ولا تؤثر على الاختبارات الأخرى التي تستخدم المجال نفسه.</p>
            </div>

            {asmHasOptions && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                <Info className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <p>هذا الاختبار يحتوي على خيارات عامة — خيارات المجال ستأخذ الأولوية عليها عند وجودها.</p>
              </div>
            )}

            {optLoading ? (
              <div className="mt-6 space-y-2">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-12 rounded-lg border bg-muted animate-pulse" />)}</div>
            ) : (
              <div className="mt-4 space-y-6">
                {(['positive', 'negative'] as const).map((type) => {
                  const label = type === 'positive' ? 'إيجابية (تصاعدي)' : 'سلبية (تنازلي)';
                  const grouped = optItems.filter((o) => o.type === type).sort((a, b) => a.order - b.order);
                  return (
                    <div key={type}>
                      <div className="flex items-center justify-between border-b pb-2 mb-3">
                        <Button size="sm" variant="outline" onClick={() => openOptCreate(type)}>
                          <PlusCircle className="h-3.5 w-3.5 ml-1" /> إضافة
                        </Button>
                        <p className="text-sm font-semibold">{label} ({grouped.length})</p>
                      </div>
                      {grouped.length === 0 ? (
                        <p className="text-xs text-muted-foreground pt-2text-center py-3">لا توجد خيارات</p>
                      ) : (
                        <div className="space-y-2">
                          {grouped.map((opt) => (
                            <div key={opt.id} className="flex items-center justify-between gap-2 rounded-lg border p-2.5">
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => openOptEdit(opt)}>
                                  <Pencil className="h-3 w-3" />
                                </Button>
                                <Button size="icon" variant="ghost" className="h-6 w-6 text-destructive hover:text-destructive" onClick={() => setOptDeleteId(opt.id)}>
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                              <div className="flex items-center gap-3 flex-1 justify-end">
                                <Badge variant="outline" className="text-xs" dir="ltr">w={opt.weight}</Badge>
                                <span className="text-sm font-medium">{opt.text_ar}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </SheetContent>
        </Sheet>

        <Dialog open={!!optCreatingType || !!optEditing} onOpenChange={(o) => { if (!o) { setOptCreatingType(null); setOptEditing(null); } }}>
          <DialogContent className="max-w-sm" style={{ direction: 'rtl' }}>
            <DialogHeader><DialogTitle>{optEditing ? 'تعديل خيار' : 'إضافة خيار'}</DialogTitle></DialogHeader>
            <div className="space-y-3 mt-2">
              <div className="space-y-1"><Label>{arLabel('النص')}</Label><Input value={optForm.text_ar} onChange={(e) => setOptForm({ ...optForm, text_ar: e.target.value })} /></div>
              {enFields && <div className="space-y-1"><Label>النص (إنجليزي)</Label><Input value={optForm.text_en} onChange={(e) => setOptForm({ ...optForm, text_en: e.target.value })} /></div>}
              <div className="space-y-1"><Label>الوزن (1–10)</Label><Input type="number" min={0} max={10} value={optForm.weight} onChange={(e) => setOptForm({ ...optForm, weight: e.target.value })} /></div>
            </div>
            <DialogFooter>
              <Button onClick={optEditing ? submitOptUpdate : submitOptCreate} disabled={optSaving} className="w-full mt-3">
                {optSaving ? 'جارٍ الحفظ...' : 'حفظ'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={optDeleteId !== null} onOpenChange={(o) => !o && setOptDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>حذف الخيار؟</AlertDialogTitle>
              <AlertDialogDescription>لا يمكن التراجع.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={optDeleting}>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={submitOptDelete} disabled={optDeleting}>{optDeleting ? 'جارٍ الحذف...' : 'حذف'}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}
