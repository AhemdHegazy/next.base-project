/**
 * Zod schemas for the self-service profile forms.
 *
 * The edit form is shape-shifting: users WITH an employee record edit
 * their bilingual HR names + address; users WITHOUT one (accountants and
 * not-yet-provisioned accounts) edit a single `name`. Rather than two
 * form types, we keep one flat value object and toggle which fields are
 * required via `buildProfileSchema(hasEmployee)` — the form renders only
 * the relevant inputs and the dialog builds the API payload accordingly.
 */

import { z } from 'zod';

/** E.164-ish: leading + then 1–15 digits (empty allowed — phone is optional). */
const phoneField = z
  .string()
  .trim()
  .refine(
    (v) => v === '' || /^\+[1-9]\d{1,14}$/.test(v),
    'Use international format, e.g. +201000000000',
  );

export interface ProfileFormValues {
  /** Login/display name — edited directly only when there's no employee. */
  name: string;
  /** Employee English name — edited when a record exists (syncs `name`). */
  full_name_en: string;
  full_name_ar: string;
  email: string;
  phone: string;
  address: string;
}

/**
 * Build the resolver for the profile edit form. When `hasEmployee` is
 * true the bilingual names are required and `name` is a passthrough;
 * otherwise `name` is required and the employee-only fields are ignored.
 */
export function buildProfileSchema(hasEmployee: boolean): z.ZodType<ProfileFormValues> {
  return z.object({
    name: hasEmployee
      ? z.string()
      : z.string().trim().min(1, 'Name is required').max(255, 'Too long'),
    full_name_en: hasEmployee
      ? z.string().trim().min(1, 'Name is required').max(255, 'Too long')
      : z.string(),
    full_name_ar: hasEmployee
      ? z.string().trim().min(1, 'Arabic name is required').max(255, 'Too long')
      : z.string(),
    email: z.string().trim().min(1, 'Email is required').email('Enter a valid email'),
    phone: phoneField,
    address: z.string().trim().max(1000, 'Too long'),
  }) as z.ZodType<ProfileFormValues>;
}

export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, 'Enter your current password'),
    password: z
      .string()
      .min(8, 'At least 8 characters')
      .max(128, 'At most 128 characters'),
    password_confirmation: z.string().min(1, 'Confirm your new password'),
  })
  .refine((d) => d.password === d.password_confirmation, {
    message: 'Passwords do not match',
    path: ['password_confirmation'],
  })
  .refine((d) => d.password !== d.current_password, {
    message: 'New password must differ from your current one',
    path: ['password'],
  });

export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
