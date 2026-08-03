import { useCallback, useEffect, useState } from 'react';
import * as Icons from 'lucide-react';
import { Loader2, Save } from 'lucide-react';
import { adminApi } from '@/services/adminApiService';
import { FieldError } from '@/components/ui/field-error';
import { handleFormError } from '@/lib/handle-form-error';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { useEnglishFields } from '@/hooks/useEnglishFields';

export interface LandingStat {
  id: number;
  key: string;
  label_ar: string;
  label_en: string | null;
  value: number;
  auto_source: string | null;
  icon_key: string;
  color: string;
  order: number;
  is_active: boolean;
}

/** Mirrors LandingStat::AUTO_SOURCES on the backend. */
const AUTO_SOURCE_LABELS: Record<string, string> = {
  students: 'عدد الطلاب النشطين',
  teachers: 'عدد الميسرين النشطين',
  schools: 'عدد المدارس',
  areas: 'عدد المناطق',
  activities: 'عدد الأنشطة',
};

/** Renders a lucide icon by name, falling back when the key is unknown. */
function StatIcon({ name, className }: { name: string; className?: string }) {
  const Cmp = (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[name];
  const Fallback = Icons.ClipboardList;
  const Resolved = Cmp ?? Fallback;
  return <Resolved className={className} />;
}

export function StatsTab() {
  const { enabled: enFields, arLabel } = useEnglishFields();
  const [stats, setStats] = useState<LandingStat[]>([]);
  const [icons, setIcons] = useState<string[]>([]);
  const [autoSources, setAutoSources] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (f: string) =>
    setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await adminApi.landingStats.list();
      const payload = r.data as { stats?: LandingStat[]; icons?: string[]; auto_sources?: string[] };
      setStats(payload.stats ?? []);
      setIcons(payload.icons ?? []);
      setAutoSources(payload.auto_sources ?? []);
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الإحصائيات');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const patch = (id: number, changes: Partial<LandingStat>) =>
    setStats(prev => prev.map(s => (s.id === id ? { ...s, ...changes } : s)));

  const save = async () => {
    setSaving(true);
    setFieldErrors({});
    try {
      await adminApi.landingStats.update(stats as unknown as Record<string, unknown>[]);
      toast.success('تم تحديث الإحصائيات');
      await load();
    } catch (err) {
      console.error(err);
      handleFormError(err, setFieldErrors, 'فشل حفظ الإحصائيات');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-64 w-full rounded-xl" />)}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        بطاقات قسم «أرقام تتحدث» في الصفحة الرئيسية. فعّل «حساب تلقائي» ليعرض الرقم من قاعدة البيانات مباشرة بدلاً من القيمة المكتوبة.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        {stats.map((stat, i) => {
          const err = (f: string) => fieldErrors[`stats.${i}.${f}`];
          const auto = stat.auto_source !== null;

          return (
            <Card key={stat.id} className={cn(!stat.is_active && 'opacity-60')}>
              <CardContent className="pt-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${stat.color}1a`, color: stat.color }}
                    >
                      <StatIcon name={stat.icon_key} className="h-5 w-5" />
                    </span>
                    <div className="text-2xl font-bold tabular-nums">
                      {auto ? '—' : stat.value.toLocaleString('ar-EG')}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Label className="text-xs text-muted-foreground pt-2">ظاهر</Label>
                    <Switch
                      checked={stat.is_active}
                      onCheckedChange={v => patch(stat.id, { is_active: v })}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">{arLabel('التسمية')}</Label>
                  <Input
                    className={cn(err('label_ar') && 'border-destructive')}
                    value={stat.label_ar}
                    onChange={e => { clearFieldError(`stats.${i}.label_ar`); patch(stat.id, { label_ar: e.target.value }); }}
                  />
                  <FieldError msg={err('label_ar')} />
                </div>

                {enFields && (
                  <div className="space-y-1">
                    <Label className="text-xs">التسمية (إنجليزي)</Label>
                    <Input
                      dir="ltr"
                      className={cn(err('label_en') && 'border-destructive')}
                      value={stat.label_en ?? ''}
                      onChange={e => { clearFieldError(`stats.${i}.label_en`); patch(stat.id, { label_en: e.target.value }); }}
                    />
                    <FieldError msg={err('label_en')} />
                  </div>
                )}

                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <Label className="text-xs font-medium">حساب تلقائي</Label>
                    <p className="text-[11px] text-muted-foreground">اعرض الرقم من قاعدة البيانات</p>
                  </div>
                  <Switch
                    checked={auto}
                    onCheckedChange={v =>
                      patch(stat.id, { auto_source: v ? (autoSources[0] ?? 'students') : null })
                    }
                  />
                </div>

                {auto ? (
                  <div className="space-y-1">
                    <Label className="text-xs">مصدر الرقم</Label>
                    <Select
                      value={stat.auto_source ?? ''}
                      onValueChange={v => { clearFieldError(`stats.${i}.auto_source`); patch(stat.id, { auto_source: v }); }}
                    >
                      <SelectTrigger><SelectValue placeholder="اختر المصدر" /></SelectTrigger>
                      <SelectContent>
                        {autoSources.map(s => (
                          <SelectItem key={s} value={s}>{AUTO_SOURCE_LABELS[s] ?? s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError msg={err('auto_source')} />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Label className="text-xs">الرقم</Label>
                    <Input
                      type="number"
                      min={0}
                      dir="ltr"
                      className={cn(err('value') && 'border-destructive')}
                      value={stat.value}
                      onChange={e => { clearFieldError(`stats.${i}.value`); patch(stat.id, { value: Number(e.target.value) || 0 }); }}
                    />
                    <FieldError msg={err('value')} />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">الأيقونة</Label>
                    <Select
                      value={stat.icon_key}
                      onValueChange={v => { clearFieldError(`stats.${i}.icon_key`); patch(stat.id, { icon_key: v }); }}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {icons.map(name => (
                          <SelectItem key={name} value={name}>
                            <span className="flex items-center gap-2">
                              <StatIcon name={name} className="h-4 w-4" />
                              {name}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError msg={err('icon_key')} />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">اللون</Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        aria-label="لون البطاقة"
                        value={stat.color}
                        onChange={e => { clearFieldError(`stats.${i}.color`); patch(stat.id, { color: e.target.value }); }}
                        className="h-9 w-12 cursor-pointer rounded border bg-transparent p-1"
                      />
                      <Input
                        dir="ltr"
                        className={cn('flex-1', err('color') && 'border-destructive')}
                        value={stat.color}
                        onChange={e => { clearFieldError(`stats.${i}.color`); patch(stat.id, { color: e.target.value }); }}
                      />
                    </div>
                    <FieldError msg={err('color')} />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="flex justify-end">
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="ml-1 h-4 w-4 animate-spin" /> : <Save className="ml-1 h-4 w-4" />}
          حفظ الإحصائيات
        </Button>
      </div>
    </div>
  );
}
