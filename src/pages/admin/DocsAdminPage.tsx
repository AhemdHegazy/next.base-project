import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { BookOpen, GripVertical, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminTableShell } from '@/components/admin/ui/AdminTableShell';
import { AdminShimmer } from '@/components/admin/ui/AdminShimmer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FieldError } from '@/components/ui/field-error';
import { handleFormError } from '@/lib/handle-form-error';
import { cn } from '@/lib/utils';
import { adminApi } from '@/services/adminApiService';

/** The client unwraps one envelope, not always both. */
function unwrapList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  const inner = (payload as { data?: T[] })?.data;
  return Array.isArray(inner) ? inner : [];
}

interface AdminDoc {
  id: number;
  slug: string | null;
  title_ar: string | null;
  summary_ar: string | null;
  section_id: number | null;
  order: number | null;
  is_published: boolean;
  visible_to_public: boolean;
  visible_to_students: boolean;
  visible_to_teachers: boolean;
  visible_to_managers: boolean;
  blocks?: unknown[];
  section?: { id: number; title_ar: string | null } | null;
}

interface AdminSection {
  id: number;
  title_ar: string | null;
  slug: string | null;
  icon: string | null;
  order: number | null;
  is_published: boolean;
  docs_count?: number;
}

interface AdminTag {
  id: number;
  name_ar: string | null;
  slug: string | null;
  color: string | null;
}

const AUDIENCES = [
  { key: 'visible_to_public', label: 'عام' },
  { key: 'visible_to_students', label: 'طلاب' },
  { key: 'visible_to_teachers', label: 'ميسّرون' },
  { key: 'visible_to_managers', label: 'منسّقون' },
] as const;

const NO_SECTION = 'none';

const emptyDoc = {
  title_ar: '',
  summary_ar: '',
  section_id: null as number | null,
  is_published: true,
  visible_to_public: false,
  visible_to_students: true,
  visible_to_teachers: false,
  visible_to_managers: false,
};

export default function DocsAdminPage() {
  const navigate = useNavigate();

  const [docs, setDocs] = useState<AdminDoc[]>([]);
  const [sections, setSections] = useState<AdminSection[]>([]);
  const [tags, setTags] = useState<AdminTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const clearFieldError = (f: string) =>
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[f];
      return next;
    });

  const [docDialog, setDocDialog] = useState(false);
  const [docForm, setDocForm] = useState(emptyDoc);

  const [sectionDialog, setSectionDialog] = useState(false);
  const [sectionForm, setSectionForm] = useState<{ id?: number; title_ar: string; icon: string; is_published: boolean }>({
    title_ar: '', icon: 'BookOpen', is_published: true,
  });

  const [tagDialog, setTagDialog] = useState(false);
  const [tagForm, setTagForm] = useState<{ id?: number; name_ar: string; color: string }>({
    name_ar: '', color: '#38a093',
  });

  const [deleting, setDeleting] = useState<{ kind: 'doc' | 'section' | 'tag'; id: number; label: string } | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [docsRes, sectionsRes, tagsRes] = await Promise.all([
        adminApi.docs.list(),
        adminApi.docSections.list(),
        adminApi.docTags.list(),
      ]);
      setDocs(unwrapList<AdminDoc>(docsRes.data));
      setSections(unwrapList<AdminSection>(sectionsRes.data));
      setTags(unwrapList<AdminTag>(tagsRes.data));
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل مركز التوثيق');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sectionName = useMemo(() => {
    const map = new Map<number, string>();
    sections.forEach((s) => map.set(s.id, s.title_ar ?? '—'));
    return map;
  }, [sections]);

  /* ── Documents ─────────────────────────────────────────────────────── */

  const openCreateDoc = () => {
    setDocForm(emptyDoc);
    setFieldErrors({});
    setDocDialog(true);
  };

  const createDoc = async () => {
    setSaving(true);
    try {
      const res = await adminApi.docs.create({ ...docForm });
      const created = (res.data as { data?: AdminDoc })?.data ?? (res.data as AdminDoc);
      toast.success('تم إنشاء المستند');
      setDocDialog(false);
      // Straight into the block builder — an empty document is not useful yet.
      navigate(`/admin/docs/${created.id}`);
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل إنشاء المستند');
    } finally {
      setSaving(false);
    }
  };

  const toggleDocFlag = async (doc: AdminDoc, key: string, value: boolean) => {
    setDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, [key]: value } : d)));
    try {
      await adminApi.docs.update(doc.id, { [key]: value });
    } catch (err) {
      console.error(err);
      toast.error('فشل تحديث الظهور');
      load();
    }
  };

  /* HTML5 drag — this repo has no drag library and should not gain one here. */
  const handleDragOver = (event: React.DragEvent, targetId: number) => {
    event.preventDefault();
    if (draggingId === null || draggingId === targetId) return;
    setDocs((prev) => {
      const from = prev.findIndex((d) => d.id === draggingId);
      const to = prev.findIndex((d) => d.id === targetId);
      if (from === -1 || to === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const handleDragEnd = async () => {
    const dragged = draggingId;
    setDraggingId(null);
    if (dragged === null) return;
    try {
      await adminApi.docs.reorder(docs.map((d) => d.id));
      toast.success('تم حفظ الترتيب');
    } catch (err) {
      console.error(err);
      toast.error('فشل حفظ الترتيب');
      load();
    }
  };

  /* ── Sections & tags ───────────────────────────────────────────────── */

  const openSection = (section?: AdminSection) => {
    setSectionForm(
      section
        ? { id: section.id, title_ar: section.title_ar ?? '', icon: section.icon ?? 'BookOpen', is_published: section.is_published }
        : { title_ar: '', icon: 'BookOpen', is_published: true },
    );
    setFieldErrors({});
    setSectionDialog(true);
  };

  const saveSection = async () => {
    setSaving(true);
    try {
      const payload = { title_ar: sectionForm.title_ar, icon: sectionForm.icon, is_published: sectionForm.is_published };
      if (sectionForm.id) await adminApi.docSections.update(sectionForm.id, payload);
      else await adminApi.docSections.create(payload);
      toast.success('تم حفظ القسم');
      setSectionDialog(false);
      await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل حفظ القسم');
    } finally {
      setSaving(false);
    }
  };

  const openTag = (tag?: AdminTag) => {
    setTagForm(tag ? { id: tag.id, name_ar: tag.name_ar ?? '', color: tag.color ?? '#38a093' } : { name_ar: '', color: '#38a093' });
    setFieldErrors({});
    setTagDialog(true);
  };

  const saveTag = async () => {
    setSaving(true);
    try {
      const payload = { name_ar: tagForm.name_ar, color: tagForm.color };
      if (tagForm.id) await adminApi.docTags.update(tagForm.id, payload);
      else await adminApi.docTags.create(payload);
      toast.success('تم حفظ الوسم');
      setTagDialog(false);
      await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل حفظ الوسم');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      if (deleting.kind === 'doc') await adminApi.docs.remove(deleting.id);
      if (deleting.kind === 'section') await adminApi.docSections.remove(deleting.id);
      if (deleting.kind === 'tag') await adminApi.docTags.remove(deleting.id);
      toast.success('تم الحذف');
      setDeleting(null);
      await load();
    } catch (err) {
      console.error(err);
      toast.error('فشل الحذف');
    }
  };

  return (
    <AdminLayout title="مركز التوثيق">
      <div dir="rtl" className="space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BookOpen className="h-6 w-6 text-[#38a093]" />
            <div>
              <h1 className="text-2xl font-bold">مركز التوثيق</h1>
              <p className="mt-0.5 text-sm text-muted-foreground">
                أدلة الاستخدام للطلاب والميسّرين والمنسّقين — تظهر للقراء في /docs
              </p>
            </div>
          </div>
          <Button variant="outline" onClick={() => window.open('/docs', '_blank')}>
            معاينة مركز التوثيق
          </Button>
        </div>

        <Tabs defaultValue="docs" dir="rtl">
          <TabsList>
            <TabsTrigger value="docs">المستندات ({docs.length})</TabsTrigger>
            <TabsTrigger value="sections">الأقسام ({sections.length})</TabsTrigger>
            <TabsTrigger value="tags">الوسوم ({tags.length})</TabsTrigger>
          </TabsList>

          {/* ── Documents ───────────────────────────────────────────── */}
          <TabsContent value="docs" className="mt-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">اسحب الصفوف لإعادة الترتيب</p>
              <Button onClick={openCreateDoc}>
                <Plus className="ml-1 h-4 w-4" />
                مستند جديد
              </Button>
            </div>
            <AdminTableShell>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10" />
                    <TableHead>العنوان</TableHead>
                    <TableHead>القسم</TableHead>
                    <TableHead>الجمهور</TableHead>
                    <TableHead className="w-24">منشور</TableHead>
                    <TableHead className="w-28">إجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <AdminShimmer cols={6} rows={4} />
                  ) : docs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                        لا توجد مستندات بعد.
                      </TableCell>
                    </TableRow>
                  ) : (
                    docs.map((doc) => (
                      <TableRow
                        key={doc.id}
                        draggable
                        onDragStart={() => setDraggingId(doc.id)}
                        onDragOver={(e) => handleDragOver(e, doc.id)}
                        onDragEnd={handleDragEnd}
                        className={cn('cursor-grab transition-opacity active:cursor-grabbing', draggingId === doc.id && 'opacity-50')}
                      >
                        <TableCell><GripVertical className="h-4 w-4 text-muted-foreground" /></TableCell>
                        <TableCell className="font-medium">{doc.title_ar}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {doc.section_id ? sectionName.get(doc.section_id) ?? '—' : 'بدون قسم'}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {AUDIENCES.filter((a) => doc[a.key]).map((a) => (
                              <span key={a.key} className="rounded-full bg-[#38a093]/12 px-2 py-0.5 text-[11px] text-[#2b7d72]">
                                {a.label}
                              </span>
                            ))}
                            {AUDIENCES.every((a) => !doc[a.key]) ? (
                              <span className="text-[11px] text-muted-foreground">لا أحد</span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={doc.is_published}
                            onCheckedChange={(v) => toggleDocFlag(doc, 'is_published', v)}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button variant="ghost" size="icon" onClick={() => navigate(`/admin/docs/${doc.id}`)} aria-label="تعديل">
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleting({ kind: 'doc', id: doc.id, label: doc.title_ar ?? '' })}
                              aria-label="حذف"
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </AdminTableShell>
          </TabsContent>

          {/* ── Sections ────────────────────────────────────────────── */}
          <TabsContent value="sections" className="mt-4 space-y-3">
            <div className="flex justify-end">
              <Button onClick={() => openSection()}>
                <Plus className="ml-1 h-4 w-4" />
                قسم جديد
              </Button>
            </div>
            <AdminTableShell>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>القسم</TableHead>
                    <TableHead className="w-28">عدد المستندات</TableHead>
                    <TableHead className="w-24">منشور</TableHead>
                    <TableHead className="w-28">إجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <AdminShimmer cols={4} rows={3} />
                  ) : sections.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">لا توجد أقسام بعد.</TableCell>
                    </TableRow>
                  ) : (
                    sections.map((section) => (
                      <TableRow key={section.id}>
                        <TableCell className="font-medium">{section.title_ar}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{section.docs_count ?? 0}</TableCell>
                        <TableCell>{section.is_published ? 'نعم' : 'لا'}</TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button variant="ghost" size="icon" onClick={() => openSection(section)} aria-label="تعديل">
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleting({ kind: 'section', id: section.id, label: section.title_ar ?? '' })}
                              aria-label="حذف"
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </AdminTableShell>
          </TabsContent>

          {/* ── Tags ────────────────────────────────────────────────── */}
          <TabsContent value="tags" className="mt-4 space-y-3">
            <div className="flex justify-end">
              <Button onClick={() => openTag()}>
                <Plus className="ml-1 h-4 w-4" />
                وسم جديد
              </Button>
            </div>
            <AdminTableShell>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>الوسم</TableHead>
                    <TableHead className="w-24">اللون</TableHead>
                    <TableHead className="w-28">إجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <AdminShimmer cols={3} rows={3} />
                  ) : tags.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="py-10 text-center text-muted-foreground">لا توجد وسوم بعد.</TableCell>
                    </TableRow>
                  ) : (
                    tags.map((tag) => (
                      <TableRow key={tag.id}>
                        <TableCell className="font-medium">{tag.name_ar}</TableCell>
                        <TableCell>
                          <span className="inline-block h-4 w-8 rounded" style={{ backgroundColor: tag.color ?? '#38a093' }} />
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button variant="ghost" size="icon" onClick={() => openTag(tag)} aria-label="تعديل">
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleting({ kind: 'tag', id: tag.id, label: tag.name_ar ?? '' })}
                              aria-label="حذف"
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </AdminTableShell>
          </TabsContent>
        </Tabs>
      </div>

      {/* ── Create-document dialog ──────────────────────────────────── */}
      <Dialog open={docDialog} onOpenChange={setDocDialog}>
        <DialogContent dir="rtl" className="max-w-lg">
          <DialogHeader><DialogTitle>مستند جديد</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>العنوان</Label>
              <Input
                className={cn(fieldErrors.title_ar && 'border-destructive')}
                value={docForm.title_ar}
                onChange={(e) => { clearFieldError('title_ar'); setDocForm({ ...docForm, title_ar: e.target.value }); }}
              />
              <FieldError msg={fieldErrors.title_ar} />
            </div>
            <div className="space-y-2">
              <Label>الملخص</Label>
              <Textarea
                rows={2}
                className={cn(fieldErrors.summary_ar && 'border-destructive')}
                value={docForm.summary_ar}
                onChange={(e) => { clearFieldError('summary_ar'); setDocForm({ ...docForm, summary_ar: e.target.value }); }}
              />
              <FieldError msg={fieldErrors.summary_ar} />
            </div>
            <div className="space-y-2">
              <Label>القسم</Label>
              <Select
                value={docForm.section_id ? String(docForm.section_id) : NO_SECTION}
                onValueChange={(v) => setDocForm({ ...docForm, section_id: v === NO_SECTION ? null : Number(v) })}
              >
                <SelectTrigger><SelectValue placeholder="بدون قسم" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_SECTION}>بدون قسم</SelectItem>
                  {sections.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>{s.title_ar}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError msg={fieldErrors.section_id} />
            </div>
            <div className="space-y-2">
              <Label>الجمهور</Label>
              <div className="grid grid-cols-2 gap-2">
                {AUDIENCES.map((a) => (
                  <label key={a.key} className="flex items-center gap-2 rounded-lg border border-border p-2 text-sm">
                    <Switch
                      checked={docForm[a.key]}
                      onCheckedChange={(v) => setDocForm({ ...docForm, [a.key]: v })}
                    />
                    {a.label}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDocDialog(false)}>إلغاء</Button>
            <Button onClick={createDoc} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'إنشاء ومتابعة التحرير'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Section dialog ──────────────────────────────────────────── */}
      <Dialog open={sectionDialog} onOpenChange={setSectionDialog}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader><DialogTitle>{sectionForm.id ? 'تعديل القسم' : 'قسم جديد'}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>اسم القسم</Label>
              <Input
                className={cn(fieldErrors.title_ar && 'border-destructive')}
                value={sectionForm.title_ar}
                onChange={(e) => { clearFieldError('title_ar'); setSectionForm({ ...sectionForm, title_ar: e.target.value }); }}
              />
              <FieldError msg={fieldErrors.title_ar} />
            </div>
            <div className="space-y-2">
              <Label>الأيقونة (اسم lucide)</Label>
              <Input
                className={cn(fieldErrors.icon && 'border-destructive')}
                value={sectionForm.icon}
                onChange={(e) => { clearFieldError('icon'); setSectionForm({ ...sectionForm, icon: e.target.value }); }}
                placeholder="BookOpen"
              />
              <FieldError msg={fieldErrors.icon} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Switch
                checked={sectionForm.is_published}
                onCheckedChange={(v) => setSectionForm({ ...sectionForm, is_published: v })}
              />
              منشور
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSectionDialog(false)}>إلغاء</Button>
            <Button onClick={saveSection} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'حفظ'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Tag dialog ──────────────────────────────────────────────── */}
      <Dialog open={tagDialog} onOpenChange={setTagDialog}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader><DialogTitle>{tagForm.id ? 'تعديل الوسم' : 'وسم جديد'}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>اسم الوسم</Label>
              <Input
                className={cn(fieldErrors.name_ar && 'border-destructive')}
                value={tagForm.name_ar}
                onChange={(e) => { clearFieldError('name_ar'); setTagForm({ ...tagForm, name_ar: e.target.value }); }}
              />
              <FieldError msg={fieldErrors.name_ar} />
            </div>
            <div className="space-y-2">
              <Label>اللون</Label>
              <Input
                type="color"
                className="h-10 w-24 p-1"
                value={tagForm.color}
                onChange={(e) => { clearFieldError('color'); setTagForm({ ...tagForm, color: e.target.value }); }}
              />
              <FieldError msg={fieldErrors.color} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTagDialog(false)}>إلغاء</Button>
            <Button onClick={saveTag} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'حفظ'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>تأكيد الحذف</AlertDialogTitle>
            <AlertDialogDescription>
              سيتم حذف «{deleting?.label}».
              {deleting?.kind === 'section' ? ' المستندات بداخله لن تُحذف — ستنتقل إلى «بدون قسم».' : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>حذف</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
