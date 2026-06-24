/**
 * Zod schema for the employee create / edit form.
 *
 * Mirrors `StoreEmployeeRequest` on the backend so the user sees the
 * same validation messages locally before the request is even sent.
 *
 * Money is captured as **EGP (number with two decimals)** in the form
 * and converted to **piasters (integer)** at submit time — never store
 * EGP in the API payload.
 */

import { z } from 'zod';
import { EMPLOYEE_DEPARTMENTS } from '@/types/employee';

const employmentTypes = ['full_time', 'part_time', 'contract'] as const;
const employeeStatuses = ['active', 'inactive', 'terminated'] as const;
const accountRoles = ['user', 'manager', 'admin', 'accountant'] as const;

export const employeeFormSchema = z
  .object({
    employee_code: z.string().trim().max(32).optional().or(z.literal('')),
    full_name_en: z.string().trim().min(1, 'English name is required').max(255),
    full_name_ar: z.string().trim().min(1, 'Arabic name is required').max(255),

    department: z.enum(EMPLOYEE_DEPARTMENTS, {
      errorMap: () => ({ message: 'Pick a department.' }),
    }),
    // Position is now a FK to the `positions` reference table.
    // Empty string = "not set" (nullable on the backend).
    position_id: z
      .string()
      .trim()
      .refine(
        v => v === '' || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v),
        { message: 'Invalid position.' },
      )
      .optional()
      .or(z.literal('')),

    employment_type: z.enum(employmentTypes, {
      errorMap: () => ({ message: 'Pick an employment type.' }),
    }),

    hire_date: z
      .string()
      .min(1, 'Hire date is required')
      .refine(value => !Number.isNaN(Date.parse(value)), 'Invalid date'),

    graduation_date: z
      .string()
      .refine(value => !value || !Number.isNaN(Date.parse(value)), 'Invalid date')
      .optional()
      .or(z.literal('')),

    /**
     * Captured in EGP. Decimal values are allowed (e.g. 12,500.50).
     * Converted to integer piasters at submit time.
     */
    basic_salary_egp: z
      .number({ invalid_type_error: 'Basic salary must be a number.' })
      .nonnegative('Basic salary cannot be negative.'),

    /**
     * Per-employee hourly rate in EGP. Option B: HR enters this
     * directly, it is not derived from basic salary on save. The
     * form offers a helper button that *suggests* a value computed
     * from the current work rules (basic_salary / days / hours),
     * but the stored value is always what the user typed.
     */
    hourly_rate_egp: z
      .number({ invalid_type_error: 'Hourly rate must be a number.' })
      .nonnegative('Hourly rate cannot be negative.'),

    phone: z.string().trim().max(32).optional().or(z.literal('')),
    address: z.string().trim().optional().or(z.literal('')),
    national_id: z.string().trim().max(32).optional().or(z.literal('')),

    status: z.enum(employeeStatuses).optional(),

    manager_id: z.string().uuid().optional().or(z.literal('')),

    notes: z.string().optional().or(z.literal('')),

    /** Optional account block — only used in create mode. */
    create_account: z.boolean().default(false),
    account_email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
    account_role: z.enum(accountRoles).optional(),
    account_password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .max(128)
      .optional()
      .or(z.literal('')),
  })
  .superRefine((data, ctx) => {
    if (!data.create_account) return;

    if (!data.account_email) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['account_email'],
        message: 'Email is required when creating an account.',
      });
    }
    if (!data.account_role) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['account_role'],
        message: 'Pick a role for the account.',
      });
    }
  });

export type EmployeeFormValues = z.infer<typeof employeeFormSchema>;

/**
 * Convert form values into the payload the API expects.
 *
 * Handles:
 *  - EGP → integer piasters
 *  - empty strings → null for nullable fields
 *  - the optional `account` block (only when `create_account` is true)
 */
export function formValuesToCreatePayload(values: EmployeeFormValues) {
  const base = {
    employee_code: values.employee_code || undefined,
    full_name_en: values.full_name_en,
    full_name_ar: values.full_name_ar,
    department: values.department,
    position_id: values.position_id || null,
    employment_type: values.employment_type,
    hire_date: values.hire_date,
    graduation_date: values.graduation_date || null,
    basic_salary: Math.round(values.basic_salary_egp * 100),
    hourly_rate_piasters: Math.round(values.hourly_rate_egp * 100),
    phone: values.phone || null,
    address: values.address || null,
    national_id: values.national_id || null,
    status: values.status,
    manager_id: values.manager_id || null,
    notes: values.notes || null,
  };

  if (!values.create_account) {
    return base;
  }

  return {
    ...base,
    account: {
      email: values.account_email!,
      role: values.account_role!,
      password: values.account_password || undefined,
    },
  };
}

/** Same conversion for the update endpoint — strips the account block. */
export function formValuesToUpdatePayload(values: EmployeeFormValues) {
  const payload = formValuesToCreatePayload(values);
  // Remove `account` if it crept in — updates use a dedicated endpoint.
  if ('account' in payload) {
    const { account: _account, ...rest } = payload;
    return rest;
  }
  return payload;
}
