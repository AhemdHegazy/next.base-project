import { Loader2, Mail, MapPin, MessageCircle, Phone, Save } from 'lucide-react';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { useSiteSettings } from './useSiteSettings';
import { useEnglishFields } from '@/hooks/useEnglishFields';

export function ContactTab() {
  const { settings, loading, saving, fieldErrors, clearFieldError, patch, save } = useSiteSettings();
  const { enabled: enFields, pairGrid } = useEnglishFields();

  if (loading || !settings) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-32 w-full rounded-xl" />)}
      </div>
    );
  }

  const submit = () =>
    save(
      {
        contact_email: settings.contact_email,
        contact_email_visible: settings.contact_email_visible,
        contact_location_ar: settings.contact_location_ar,
        contact_location_en: settings.contact_location_en,
        contact_location_url: settings.contact_location_url,
        contact_location_visible: settings.contact_location_visible,
        contact_phone: settings.contact_phone,
        contact_phone_visible: settings.contact_phone_visible,
        contact_whatsapp: settings.contact_whatsapp,
        contact_whatsapp_visible: settings.contact_whatsapp_visible,
      },
      'تم تحديث معلومات التواصل',
    );

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        تظهر هذه المعلومات في تذييل الصفحة الرئيسية. أطفئ المفتاح لإخفاء أي عنصر دون حذف قيمته.
      </p>

      {/* Email */}
      <Card>
        <CardContent className="space-y-3 pt-6">
          <Row
            icon={<Mail className="h-4 w-4" />}
            title="البريد الإلكتروني"
            visible={settings.contact_email_visible}
            onVisibleChange={v => patch({ contact_email_visible: v })}
          />
          <div className="space-y-1">
            <Input
              dir="ltr"
              type="email"
              placeholder="info@futureskills.sa"
              className={cn(fieldErrors.contact_email && 'border-destructive')}
              value={settings.contact_email ?? ''}
              onChange={e => { clearFieldError('contact_email'); patch({ contact_email: e.target.value }); }}
            />
            <FieldError msg={fieldErrors.contact_email} />
          </div>
        </CardContent>
      </Card>

      {/* Location */}
      <Card>
        <CardContent className="space-y-3 pt-6">
          <Row
            icon={<MapPin className="h-4 w-4" />}
            title="الموقع"
            visible={settings.contact_location_visible}
            onVisibleChange={v => patch({ contact_location_visible: v })}
          />
          <div className={pairGrid}>
            <div className="space-y-1">
              {/* With only one language on screen the "عربي" label is noise —
                  the card heading already says this is the location. */}
              {enFields && <Label className="text-xs">عربي</Label>}
              <Input
                placeholder="المملكة العربية السعودية"
                className={cn(fieldErrors.contact_location_ar && 'border-destructive')}
                value={settings.contact_location_ar ?? ''}
                onChange={e => { clearFieldError('contact_location_ar'); patch({ contact_location_ar: e.target.value }); }}
              />
              <FieldError msg={fieldErrors.contact_location_ar} />
            </div>
            {enFields && (
              <div className="space-y-1">
                <Label className="text-xs">إنجليزي</Label>
                <Input
                  dir="ltr"
                  placeholder="Kingdom of Saudi Arabia"
                  className={cn(fieldErrors.contact_location_en && 'border-destructive')}
                  value={settings.contact_location_en ?? ''}
                  onChange={e => { clearFieldError('contact_location_en'); patch({ contact_location_en: e.target.value }); }}
                />
                <FieldError msg={fieldErrors.contact_location_en} />
              </div>
            )}
          </div>
          <div className="space-y-1">
            <Label className="text-xs">رابط الخريطة (اختياري)</Label>
            <Input
              dir="ltr"
              type="url"
              placeholder="https://maps.app.goo.gl/…"
              className={cn(fieldErrors.contact_location_url && 'border-destructive')}
              value={settings.contact_location_url ?? ''}
              onChange={e => { clearFieldError('contact_location_url'); patch({ contact_location_url: e.target.value }); }}
            />
            <p className="text-[11px] text-muted-foreground">
              عند إضافته يصبح الموقع في التذييل رابطًا يفتح في تبويب جديد. اتركه فارغًا ليظهر كنص فقط.
            </p>
            <FieldError msg={fieldErrors.contact_location_url} />
          </div>
        </CardContent>
      </Card>

      {/* Phone */}
      <Card>
        <CardContent className="space-y-3 pt-6">
          <Row
            icon={<Phone className="h-4 w-4" />}
            title="رقم الهاتف"
            visible={settings.contact_phone_visible}
            onVisibleChange={v => patch({ contact_phone_visible: v })}
          />
          <div className="space-y-1">
            <Input
              dir="ltr"
              placeholder="+966 11 000 0000"
              className={cn(fieldErrors.contact_phone && 'border-destructive')}
              value={settings.contact_phone ?? ''}
              onChange={e => { clearFieldError('contact_phone'); patch({ contact_phone: e.target.value }); }}
            />
            <FieldError msg={fieldErrors.contact_phone} />
          </div>
        </CardContent>
      </Card>

      {/* WhatsApp */}
      <Card>
        <CardContent className="space-y-3 pt-6">
          <Row
            icon={<MessageCircle className="h-4 w-4" />}
            title="واتساب"
            visible={settings.contact_whatsapp_visible}
            onVisibleChange={v => patch({ contact_whatsapp_visible: v })}
          />
          <div className="space-y-1">
            <Input
              dir="ltr"
              inputMode="numeric"
              placeholder="966500000000"
              className={cn(fieldErrors.contact_whatsapp && 'border-destructive')}
              value={settings.contact_whatsapp ?? ''}
              onChange={e => { clearFieldError('contact_whatsapp'); patch({ contact_whatsapp: e.target.value }); }}
            />
            <p className="text-[11px] text-muted-foreground">
              أرقام فقط بالصيغة الدولية بدون «+» أو مسافات — يُستخدم في رابط wa.me
            </p>
            <FieldError msg={fieldErrors.contact_whatsapp} />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={submit} disabled={saving}>
          {saving ? <Loader2 className="ml-1 h-4 w-4 animate-spin" /> : <Save className="ml-1 h-4 w-4" />}
          حفظ معلومات التواصل
        </Button>
      </div>
    </div>
  );
}

function Row({
  icon, title, visible, onVisibleChange,
}: {
  icon: React.ReactNode;
  title: string;
  visible: boolean;
  onVisibleChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          {icon}
        </span>
        <span className="font-medium">{title}</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground pt-2">{visible ? 'ظاهر' : 'مخفي'}</span>
        <Switch checked={visible} onCheckedChange={onVisibleChange} />
      </div>
    </div>
  );
}
