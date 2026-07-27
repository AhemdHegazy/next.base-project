/**
 * Security section — change your own password.
 *
 * The authenticated "verify current password → set new one" flow, shown
 * on the profile page's Security tab for every role. Distinct from the
 * unauthenticated OTP reset used on the login screen. The current session
 * stays signed in after a successful change.
 */

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { FormPassword } from '@/components/form';
import { LaravelApiError } from '@/integrations/laravel/client';
import { useChangeMyPassword } from '@/hooks/useProfile';
import { changePasswordSchema, type ChangePasswordValues } from './profileSchemas';

export function ChangePasswordCard() {
  const changePassword = useChangeMyPassword();

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      current_password: '',
      password: '',
      password_confirmation: '',
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await changePassword.mutateAsync({
        current_password: values.current_password,
        password: values.password,
        password_confirmation: values.password_confirmation,
      });
      toast.success('Password changed.');
      reset();
    } catch (err) {
      // The backend returns a field-scoped 422 when the current password
      // is wrong (code INVALID_CURRENT_PASSWORD) or the new one fails a
      // rule — map both back onto the right input.
      if (err instanceof LaravelApiError && err.details && typeof err.details === 'object') {
        let mapped = false;
        for (const [field, messages] of Object.entries(err.details)) {
          if (field !== 'current_password' && field !== 'password' && field !== 'password_confirmation') {
            continue;
          }
          const message = Array.isArray(messages) ? String(messages[0]) : String(messages);
          setError(field as keyof ChangePasswordValues, { type: 'server', message });
          mapped = true;
        }
        if (mapped) return;
      }
      toast.error(err instanceof Error ? err.message : 'Could not change your password.');
    }
  });

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
          <CardTitle className="text-base">Password</CardTitle>
        </div>
        <CardDescription>
          Choose a strong password you don&apos;t use anywhere else. You&apos;ll stay signed in on
          this device after changing it.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <FormPassword
            id="current_password"
            label="Current password"
            autoComplete="current-password"
            error={errors.current_password?.message}
            showError={!!errors.current_password}
            {...register('current_password')}
          />
          <FormPassword
            id="password"
            label="New password"
            autoComplete="new-password"
            helperText="At least 8 characters."
            error={errors.password?.message}
            showError={!!errors.password}
            {...register('password')}
          />
          <FormPassword
            id="password_confirmation"
            label="Confirm new password"
            autoComplete="new-password"
            error={errors.password_confirmation?.message}
            showError={!!errors.password_confirmation}
            {...register('password_confirmation')}
          />

          <div className="flex justify-end">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Update password
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
