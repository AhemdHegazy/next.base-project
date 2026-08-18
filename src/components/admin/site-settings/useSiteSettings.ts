import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/services/adminApiService';
import { handleFormError } from '@/lib/handle-form-error';
import { toast } from 'sonner';

export interface SiteSettings {
  id: number;
  english_fields_enabled: boolean;
  teacher_registration_auto_approve: boolean;
  manager_registration_auto_approve: boolean;
  contact_email: string | null;
  contact_email_visible: boolean;
  contact_location_ar: string | null;
  contact_location_en: string | null;
  contact_location_url: string | null;
  contact_location_visible: boolean;
  contact_phone: string | null;
  contact_phone_visible: boolean;
  contact_whatsapp: string | null;
  contact_whatsapp_visible: boolean;
  social_x_url: string | null;
  social_x_visible: boolean;
  social_instagram_url: string | null;
  social_instagram_visible: boolean;
  social_linkedin_url: string | null;
  social_linkedin_visible: boolean;
  social_youtube_url: string | null;
  social_youtube_visible: boolean;
}

/**
 * Loads the settings singleton and saves a subset of it. Contact and social
 * live on the same row but save independently, so each tab sends only the
 * fields it owns — absent keys are left untouched by the API.
 */
export function useSiteSettings() {
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = useCallback((f: string) => {
    setFieldErrors(p => { const n = { ...p }; delete n[f]; return n; });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await adminApi.siteSettings.get();
      setSettings((r.data as { data?: SiteSettings }).data ?? (r.data as SiteSettings));
    } catch (err) {
      console.error(err);
      toast.error('فشل تحميل الإعدادات');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const patch = useCallback((changes: Partial<SiteSettings>) => {
    setSettings(prev => (prev ? { ...prev, ...changes } : prev));
  }, []);

  // Returns whether the save landed. `handleFormError` already toasts, so the
  // error isn't rethrown — but a caller that mirrors the value somewhere else
  // (the General tab pushes it into UiConfig) must not act on a rejected save.
  const save = useCallback(
    async (fields: Partial<SiteSettings>, successMsg: string): Promise<boolean> => {
      setSaving(true);
      setFieldErrors({});
      try {
        const r = await adminApi.siteSettings.update(fields as Record<string, unknown>);
        setSettings((r.data as { data?: SiteSettings }).data ?? (r.data as SiteSettings));
        toast.success(successMsg);
        return true;
      } catch (err) {
        console.error(err);
        handleFormError(err, setFieldErrors, 'فشل حفظ الإعدادات');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [],
  );

  return { settings, loading, saving, fieldErrors, clearFieldError, patch, save };
}
