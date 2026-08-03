import { Languages, Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { useUiConfig } from '@/contexts/UiConfigContext';
import { useSiteSettings } from './useSiteSettings';

/**
 * Platform-wide display options. Saving the English switch also updates the
 * UiConfig context, so every open admin screen re-renders without a reload.
 */
export function GeneralTab() {
  const { settings, loading, saving, patch, save } = useSiteSettings();
  const { setEnglishEnabled } = useUiConfig();

  if (loading || !settings) {
    return <Skeleton className="h-40 w-full rounded-xl" />;
  }

  // Only push into the global context once the server has accepted the value —
  // otherwise a rejected save would still hide the English inputs everywhere.
  const submit = async () => {
    const ok = await save(
      { english_fields_enabled: settings.english_fields_enabled },
      'تم تحديث الإعدادات العامة',
    );
    if (ok) setEnglishEnabled(settings.english_fields_enabled);
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        إعدادات تسري على المنصة بالكامل ويراها جميع المستخدمين.
      </p>

      <Card>
        <CardContent className="space-y-3 pt-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Languages className="h-4 w-4" />
              </span>
              <span className="font-medium">الحقول الإنجليزية</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground pt-2">
                {settings.english_fields_enabled ? 'ظاهرة' : 'مخفية'}
              </span>
              <Switch
                checked={settings.english_fields_enabled}
                onCheckedChange={v => patch({ english_fields_enabled: v })}
              />
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">
            عند الإطفاء تُخفى جميع حقول الإدخال الإنجليزية وأعمدتها في كل شاشات
            المنصة، وتأخذ الحقول العربية العرض الكامل. البيانات الإنجليزية
            المحفوظة لا تُحذف، وتعود للظهور عند التشغيل مرة أخرى.
          </p>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={submit} disabled={saving}>
          {saving ? <Loader2 className="ml-1 h-4 w-4 animate-spin" /> : <Save className="ml-1 h-4 w-4" />}
          حفظ الإعدادات العامة
        </Button>
      </div>
    </div>
  );
}
