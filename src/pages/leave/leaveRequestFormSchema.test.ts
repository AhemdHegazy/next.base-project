import { describe, expect, it } from 'vitest';

import {
  formValuesToSubmitPayload,
  leaveRequestFormDefaults,
  leaveRequestFormSchema,
  type LeaveRequestFormValues,
} from './leaveRequestFormSchema';

const valid: LeaveRequestFormValues = {
  leave_type_id: 'b7a4c9e2-1111-4222-8333-444455556666',
  start_date: '2026-08-02',
  end_date: '2026-08-06',
  start_half_day: false,
  end_half_day: false,
  reason: 'Family vacation.',
};

describe('leaveRequestFormSchema — validation', () => {
  it('accepts a valid request', () => {
    expect(leaveRequestFormSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects the empty defaults', () => {
    const result = leaveRequestFormSchema.safeParse(leaveRequestFormDefaults);
    expect(result.success).toBe(false);
  });

  it('requires end date on or after start date', () => {
    const result = leaveRequestFormSchema.safeParse({
      ...valid,
      start_date: '2026-08-06',
      end_date: '2026-08-02',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find(i => i.path.join('.') === 'end_date');
      expect(issue?.message).toBe('End date must be on or after the start date.');
    }
  });

  it('accepts a single-day (start === end) request', () => {
    expect(
      leaveRequestFormSchema.safeParse({ ...valid, end_date: valid.start_date }).success,
    ).toBe(true);
  });

  it('requires a reason of at least 3 characters', () => {
    expect(leaveRequestFormSchema.safeParse({ ...valid, reason: 'no' }).success).toBe(false);
  });

  it('rejects non-ISO date strings', () => {
    expect(leaveRequestFormSchema.safeParse({ ...valid, start_date: '02/08/2026' }).success).toBe(
      false,
    );
  });
});

describe('formValuesToSubmitPayload', () => {
  it('trims the reason and carries the attachment through', () => {
    const file = new File(['x'], 'doc.pdf', { type: 'application/pdf' });
    const payload = formValuesToSubmitPayload({ ...valid, reason: '  Family vacation.  ' }, file);

    expect(payload.reason).toBe('Family vacation.');
    expect(payload.attachment).toBe(file);
    expect(payload.start_half_day).toBe(false);
  });

  it('passes null when no attachment is chosen', () => {
    expect(formValuesToSubmitPayload(valid, null).attachment).toBeNull();
  });
});
