import { useState } from 'react';
import { Eye, EyeOff, Save } from 'lucide-react';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { EgyptianPhoneInput } from '@/components/forms/EgyptianPhoneInput';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { handleFormError } from '@/lib/handle-form-error';
import { FieldError } from '@/components/ui/field-error';
import { createAdminUser } from '@/services/adminUsersGateway';

interface AddAdminUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
}

const emptyForm = { name: '', email: '', password: '', phone: '' };

export function AddAdminUserDialog({ open, onOpenChange, onCreated }: AddAdminUserDialogProps) {
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const clearFieldError = (f: string) => setFieldErrors((p) => { const n = { ...p }; delete n[f]; return n; });

  const reset = () => { setFormData(emptyForm); setFieldErrors({}); setShowPassword(false); };

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const generatePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    // Cryptographically secure RNG with rejection sampling to avoid modulo bias.
    const max = Math.floor(256 / chars.length) * chars.length;
    let password = '';
    while (password.length < 12) {
      const buf = new Uint8Array(12);
      crypto.getRandomValues(buf);
      for (let i = 0; i < buf.length && password.length < 12; i++) {
        if (buf[i] < max) password += chars.charAt(buf[i] % chars.length);
      }
    }
    clearFieldError('password');
    setShowPassword(true);
    setFormData((prev) => ({ ...prev, password }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.password) {
      toast.error('الاسم والبريد الإلكتروني وكلمة المرور حقول مطلوبة');
      return;
    }
    if (formData.password.length < 8) {
      toast.error('يجب أن تكون كلمة المرور 8 أحرف على الأقل');
      return;
    }

    setLoading(true);
    try {
      await createAdminUser({
        name: formData.name,
        email: formData.email,
        password: formData.password,
        phone: formData.phone || undefined,
      });
      toast.success('تم إنشاء المشرف بنجاح');
      reset();
      onOpenChange(false);
      onCreated?.();
    } catch (error: unknown) {
      console.error('Error creating admin user:', error);
      handleFormError(error, setFieldErrors, 'فشل إنشاء المشرف');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg" dir="rtl">
        <DialogHeader>
          <DialogTitle className="text-right">إضافة مشرف جديد</DialogTitle>
          <DialogDescription className="text-right">بيانات تسجيل الدخول للمشرف الجديد</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-2">
          <div className="space-y-2">
            <Label>الاسم *</Label>
            <Input
              className={cn(fieldErrors.name && 'border-destructive')}
              value={formData.name}
              onChange={(e) => { clearFieldError('name'); setFormData({ ...formData, name: e.target.value }); }}
              placeholder="مثال: محمد أحمد"
            />
            <FieldError msg={fieldErrors.name} />
          </div>

          <div className="space-y-2">
            <Label>البريد الإلكتروني *</Label>
            <Input
              type="email"
              dir="ltr"
              className={cn(fieldErrors.email && 'border-destructive')}
              value={formData.email}
              onChange={(e) => { clearFieldError('email'); setFormData({ ...formData, email: e.target.value }); }}
              placeholder="admin@example.com"
            />
            <FieldError msg={fieldErrors.email} />
          </div>

          <div className="space-y-2">
            <Label>كلمة المرور *</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  className={cn('pl-10', fieldErrors.password && 'border-destructive')}
                  value={formData.password}
                  onChange={(e) => { clearFieldError('password'); setFormData({ ...formData, password: e.target.value }); }}
                  placeholder="8 أحرف على الأقل"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <Button type="button" variant="outline" onClick={generatePassword}>
                توليد
              </Button>
            </div>
            <FieldError msg={fieldErrors.password} />
          </div>

          <EgyptianPhoneInput
            value={formData.phone}
            onChange={(value) => setFormData({ ...formData, phone: value })}
            label="الهاتف"
            id="phone"
          />

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={loading}>
              إلغاء
            </Button>
            <Button type="submit" disabled={loading}>
              <Save className="h-4 w-4 ml-2" />
              {loading ? 'جارٍ الإنشاء...' : 'إنشاء مشرف'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
