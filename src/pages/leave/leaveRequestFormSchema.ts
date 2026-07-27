/**
 * Zod schema for the "Request leave" form (/leave/new).
 *
 * The attachment is deliberately NOT part of the schema — file inputs are
 * held as plain component state (File | null) in the page and merged into
 * the payload at submit time.
 */
import { z } from 'zod';

import type { SubmitLeaveRequestPayload } from '@/types/leave';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const leaveRequestFormSchema = z
  .object({
    leave_type_id: z.string().min(1, 'Leave type is required.'),
    start_date: z.string().regex(DATE_RE, 'Start date is required.'),
    end_date: z.string().regex(DATE_RE, 'End date is required.'),
    start_half_day: z.boolean(),
    end_half_day: z.boolean(),
    reason: z
      .string()
      .trim()
      .min(3, 'Reason must be at least 3 characters.')
      .max(2000, 'Reason must be 2000 characters or fewer.'),
  })
  .refine(v => !DATE_RE.test(v.start_date) || !DATE_RE.test(v.end_date) || v.end_date >= v.start_date, {
    message: 'End date must be on or after the start date.',
    path: ['end_date'],
  });

export type LeaveRequestFormValues = z.infer<typeof leaveRequestFormSchema>;

export const leaveRequestFormDefaults: LeaveRequestFormValues = {
  leave_type_id: '',
  start_date: '',
  end_date: '',
  start_half_day: false,
  end_half_day: false,
  reason: '',
};

export function formValuesToSubmitPayload(
  v: LeaveRequestFormValues,
  attachment: File | null,
): SubmitLeaveRequestPayload {
  return {
    leave_type_id: v.leave_type_id,
    start_date: v.start_date,
    end_date: v.end_date,
    start_half_day: v.start_half_day,
    end_half_day: v.end_half_day,
    reason: v.reason.trim(),
    attachment,
  };
}
