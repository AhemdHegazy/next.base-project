import { Instagram, Linkedin, Loader2, Save, Youtube } from 'lucide-react';
import { FieldError } from '@/components/ui/field-error';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { useSiteSettings, type SiteSettings } from './useSiteSettings';

/** X has no lucide glyph, so it ships as the same mark the landing footer uses. */
function XIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('fill-current', className)} aria-hidden>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.253 5.622 5.911-5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

const PLATFORMS: {
  key: 'x' | 'instagram' | 'linkedin' | 'youtube';
  label: string;
  placeholder: string;
  icon: React.ReactNode;
}[] = [
  { key: 'x', label: 'X (تويتر)', placeholder: 'https://x.com/username', icon: <XIcon className="h-4 w-4" /> },
  { key: 'instagram', label: 'إنستغرام', placeholder: 'https://instagram.com/username', icon: <Instagram className="h-4 w-4" /> },
  { key: 'linkedin', label: 'لينكدإن', placeholder: 'https://linkedin.com/company/name', icon: <Linkedin className="h-4 w-4" /> },
  { key: 'youtube', label: 'يوتيوب', placeholder: 'https://youtube.com/@channel', icon: <Youtube className="h-4 w-4" /> },
];

export function SocialTab() {
  const { settings, loading, saving, fieldErrors, clearFieldError, patch, save } = useSiteSettings();

  if (loading || !settings) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 w-full rounded-xl" />)}
      </div>
    );
  }

  const submit = () =>
    save(
      PLATFORMS.reduce((acc, p) => {
        const urlKey = `social_${p.key}_url` as keyof SiteSettings;
        const visKey = `social_${p.key}_visible` as keyof SiteSettings;
        return { ...acc, [urlKey]: settings[urlKey], [visKey]: settings[visKey] };
      }, {} as Partial<SiteSettings>),
      'تم تحديث روابط التواصل الاجتماعي',
    );

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        أيقونات التواصل الاجتماعي في تذييل الصفحة. الأيقونة لا تظهر إلا إذا كان المفتاح مفعّلاً والرابط مكتوباً.
      </p>

      {PLATFORMS.map(p => {
        const urlKey = `social_${p.key}_url` as const;
        const visKey = `social_${p.key}_visible` as const;
        const url = (settings[urlKey] as string | null) ?? '';
        const visible = settings[visKey] as boolean;

        return (
          <Card key={p.key}>
            <CardContent className="space-y-3 pt-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    {p.icon}
                  </span>
                  <span className="font-medium">{p.label}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground pt-2">{visible ? 'ظاهر' : 'مخفي'}</span>
                  <Switch checked={visible} onCheckedChange={v => patch({ [visKey]: v } as Partial<SiteSettings>)} />
                </div>
              </div>

              <div className="space-y-1">
                <Input
                  dir="ltr"
                  placeholder={p.placeholder}
                  className={cn(fieldErrors[urlKey] && 'border-destructive')}
                  value={url}
                  onChange={e => {
                    clearFieldError(urlKey);
                    patch({ [urlKey]: e.target.value } as Partial<SiteSettings>);
                  }}
                />
                <FieldError msg={fieldErrors[urlKey]} />
              </div>
            </CardContent>
          </Card>
        );
      })}

      <div className="flex justify-end">
        <Button onClick={submit} disabled={saving}>
          {saving ? <Loader2 className="ml-1 h-4 w-4 animate-spin" /> : <Save className="ml-1 h-4 w-4" />}
          حفظ روابط التواصل
        </Button>
      </div>
    </div>
  );
}
