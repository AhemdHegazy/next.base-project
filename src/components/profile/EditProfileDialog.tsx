/**
 * Self-service "Edit profile" dialog.
 *
 * Reachable from every role's profile page. Edits the personal fields a
 * user is allowed to change themselves — avatar, name(s), email, phone,
 * and (for employees) address. Employment/HR fields stay read-only on the
 * profile page and are never in this form.
 *
 * Shape-shifts on whether the caller has an employee record:
 *   - employee  → bilingual names + address (the backend keeps the login
 *                 `name` in sync with the English name)
 *   - no record → a single `name` (accountants, unprovisioned accounts)
 *
 * The avatar uploads immediately on pick (its own mutation); the text
 * fields are saved together on submit.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ClickableImageInput } from '@/components/common/ClickableImageInput';
import { LaravelApiError, apiErrorMessage } from '@/integrations/laravel/client';
import {
  useDeleteMyAvatar,
  useUpdateMyProfile,
  useUploadMyAvatar,
} from '@/hooks/useProfile';
import type { UpdateProfilePayload } from '@/services/profileGateway';
import { buildProfileSchema, type ProfileFormValues } from './profileSchemas';
import type { User as AuthUser } from '@/contexts/AuthContext';
import type { Employee } from '@/types/employee';

interface EditProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: AuthUser;
  employee: Employee | null;
}

/** The backend field keys we can map a 422 error back onto in the form. */
const SERVER_FIELDS: (keyof ProfileFormValues)[] = [
  'name',
  'email',
  'phone',
  'full_name_en',
  'full_name_ar',
  'address',
];

export function EditProfileDialog({
  open,
  onOpenChange,
  user,
  employee,
}: EditProfileDialogProps) {
  const hasEmployee = employee !== null;

  const updateProfile = useUpdateMyProfile();
  const uploadAvatar = useUploadMyAvatar();
  const deleteAvatar = useDeleteMyAvatar();

  // Avatar has its own inline error slot (it uploads on pick, separate
  // from the text form's field errors).
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const defaults: ProfileFormValues = {
    name: user.name ?? '',
    full_name_en: employee?.full_name_en ?? '',
    full_name_ar: employee?.full_name_ar ?? '',
    email: user.email ?? '',
    // Seed from the same priority the profile page displays, so an
    // employee phone stored on the employee row (not the user) isn't shown
    // blank and cleared on save — the save writes it back to both.
    phone: (employee?.phone ?? user.phone) ?? '',
    address: employee?.address ?? '',
  };

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(buildProfileSchema(hasEmployee)),
    defaultValues: defaults,
  });

  // Re-seed the form only when the dialog OPENS — reading the latest
  // user/employee at that moment. We deliberately don't re-seed on every
  // user change: an avatar upload updates the auth user mid-edit, and
  // re-seeding then would wipe the text the user is in the middle of
  // typing.
  useEffect(() => {
    if (open) {
      reset(defaults);
      setAvatarError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const currentAvatar = user.avatar_url ?? employee?.avatar_url ?? null;

  const handleAvatarUpload = async (file: File) => {
    setAvatarError(null);
    try {
      await uploadAvatar.mutateAsync(file);
      toast.success('Photo updated.');
    } catch (err) {
      // Show the reason under the avatar rather than a generic toast. The
      // usual cause is an unsupported format (e.g. AVIF/GIF/SVG) that
      // passed the browser's "is an image?" check but not the server's
      // jpg/png/webp allow-list.
      setAvatarError(
        err instanceof LaravelApiError && isImageValidationError(err)
          ? 'That file isn’t a supported image. Use a JPG, PNG, or WebP under 4 MB.'
          : apiErrorMessage(err, 'Could not upload the photo. Please try again.'),
      );
    }
  };

  const handleAvatarRemove = async () => {
    setAvatarError(null);
    try {
      await deleteAvatar.mutateAsync();
      toast.success('Photo removed.');
    } catch (err) {
      setAvatarError(apiErrorMessage(err, 'Could not remove the photo.'));
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    // Build the payload from just the fields this variant edits.
    const payload: UpdateProfilePayload = {
      email: values.email.trim(),
      phone: values.phone.trim() === '' ? null : values.phone.trim(),
    };
    if (hasEmployee) {
      payload.full_name_en = values.full_name_en.trim();
      payload.full_name_ar = values.full_name_ar.trim();
      payload.address = values.address.trim() === '' ? null : values.address.trim();
    } else {
      payload.name = values.name.trim();
    }

    try {
      await updateProfile.mutateAsync(payload);
      toast.success('Profile updated.');
      onOpenChange(false);
    } catch (err) {
      if (err instanceof LaravelApiError && err.details && typeof err.details === 'object') {
        let mapped = false;
        for (const [field, messages] of Object.entries(err.details)) {
          if (!SERVER_FIELDS.includes(field as keyof ProfileFormValues)) continue;
          const message = Array.isArray(messages) ? String(messages[0]) : String(messages);
          setError(field as keyof ProfileFormValues, { type: 'server', message });
          mapped = true;
        }
        if (mapped) return;
      }
      toast.error(err instanceof Error ? err.message : 'Could not update your profile.');
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto scrollbar-thin sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit profile</DialogTitle>
          <DialogDescription>
            Update your personal details. Employment information is managed by HR.
          </DialogDescription>
        </DialogHeader>

        {/* Avatar — uploads immediately, outside the text form submit. */}
        <div className="flex flex-col items-center gap-2 py-2">
          <ClickableImageInput
            value={currentAvatar}
            onUpload={handleAvatarUpload}
            onRemove={currentAvatar ? handleAvatarRemove : undefined}
            shape="circle"
            className="h-24 w-24"
            label="Upload profile photo"
            fallback={<span className="text-lg font-semibold">{initialsOf(defaults)}</span>}
          />
          {avatarError ? (
            <p className="max-w-xs text-center text-xs font-medium text-destructive" role="alert">
              {avatarError}
            </p>
          ) : (
            <span className="text-xs text-muted-foreground">JPG, PNG or WebP · up to 4&nbsp;MB</span>
          )}
        </div>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {hasEmployee ? (
            <>
              <Field label="Full name (English)" error={errors.full_name_en?.message}>
                <Input {...register('full_name_en')} autoComplete="name" />
              </Field>
              <Field label="Full name (Arabic)" error={errors.full_name_ar?.message}>
                <Input {...register('full_name_ar')} dir="rtl" />
              </Field>
            </>
          ) : (
            <Field label="Full name" error={errors.name?.message}>
              <Input {...register('name')} autoComplete="name" />
            </Field>
          )}

          <Field label="Email" error={errors.email?.message}>
            <Input type="email" {...register('email')} autoComplete="email" />
          </Field>

          <Field
            label="Phone"
            error={errors.phone?.message}
            hint="Include the country code, e.g. +201000000000"
          >
            <Input type="tel" {...register('phone')} autoComplete="tel" placeholder="+20…" />
          </Field>

          {hasEmployee && (
            <Field label="Address" error={errors.address?.message}>
              <Textarea rows={2} {...register('address')} />
            </Field>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className={error ? 'text-destructive' : undefined}>{label}</Label>
      {children}
      {error ? (
        <p className="text-sm font-medium text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/** Did the server reject the upload because the file isn't an allowed image? */
function isImageValidationError(err: LaravelApiError): boolean {
  return (
    err.status === 422 &&
    !!err.details &&
    typeof err.details === 'object' &&
    'image' in (err.details as Record<string, unknown>)
  );
}

function initialsOf(values: ProfileFormValues): string {
  const source = values.full_name_en || values.name || values.email || '?';
  return source
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();
}
