/**
 * Zod schema for the employee create / edit form.
 */

import { z } from 'zod';
import { EMPLOYEE_DEPARTMENTS } from '@/types/employee';

const paySchemes = ['full_time', 'part_time', 'freelance'] as const;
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
    position_id: z
      .string()
      .trim()
      .refine(
        v => v === '' || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v),
        { message: 'Invalid position.' },
      )
      .optional()
      .or(z.literal('')),

    employee_type_id: z
      .string()
      .trim()
      .min(1, 'Pick an employment type.')
      .uuid('Pick an employment type.'),

    /** Derived from the selected employment type — drives conditional fields. */
    pay_scheme: z.enum(paySchemes).optional(),

    hire_date: z
      .string()
      .min(1, 'Hire date is required')
      .refine(value => !Number.isNaN(Date.parse(value)), 'Invalid date'),

    graduation_date: z
      .string()
      .refine(value => !value || !Number.isNaN(Date.parse(value)), 'Invalid date')
      .optional()
      .or(z.literal('')),

    basic_salary_egp: z
      .number({ invalid_type_error: 'Basic salary must be a number.' })
      .nonnegative('Basic salary cannot be negative.'),

    hourly_rate_egp: z
      .number({ invalid_type_error: 'Hourly rate must be a number.' })
      .nonnegative('Hourly rate cannot be negative.'),

    phone: z.string().trim().max(32).optional().or(z.literal('')),
    address: z.string().trim().optional().or(z.literal('')),
    national_id: z.string().trim().max(32).optional().or(z.literal('')),

    status: z.enum(employeeStatuses).optional(),
    manager_id: z.string().uuid().optional().or(z.literal('')),
    notes: z.string().optional().or(z.literal('')),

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
    if (data.pay_scheme === 'full_time' && data.basic_salary_egp <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['basic_salary_egp'],
        message: 'Basic salary is required for full-time employees.',
      });
    }

    if (data.pay_scheme && data.pay_scheme !== 'full_time' && data.hourly_rate_egp <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['hourly_rate_egp'],
        message: 'Hourly rate is required for this employment type.',
      });
    }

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

export function formValuesToCreatePayload(values: EmployeeFormValues) {
  const base = {
    employee_code: values.employee_code || undefined,
    full_name_en: values.full_name_en,
    full_name_ar: values.full_name_ar,
    department: values.department,
    position_id: values.position_id || null,
    employee_type_id: values.employee_type_id,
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

export function formValuesToUpdatePayload(values: EmployeeFormValues) {
  const payload = formValuesToCreatePayload(values);
  if ('account' in payload) {
    const { account: _account, ...rest } = payload;
    return rest;
  }
  return payload;
}
