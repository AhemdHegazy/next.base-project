/**
 * Tests for the employee form schema.
 *
 * The most important assertions in this file are about the
 * EGP → piasters conversion in `formValuesToCreatePayload`. Money
 * lives as integer piasters everywhere on the wire, but the form
 * captures it as a decimal EGP value — getting that conversion wrong
 * would silently corrupt salaries by a factor of 100.
 */

import { describe, expect, it } from 'vitest';
import {
  employeeFormSchema,
  formValuesToCreatePayload,
  formValuesToUpdatePayload,
  type EmployeeFormValues,
} from './employeeFormSchema';

const VALID_BASE: EmployeeFormValues = {
  employee_code: '',
  full_name_en: 'Ahmed Hegazy',
  full_name_ar: 'أحمد حجازي',
  department: 'Engineering',
  position_id: '',
  employee_type_id: '11111111-1111-1111-1111-111111111111',
  pay_scheme: 'full_time',
  hire_date: '2024-01-15',
  graduation_date: '',
  basic_salary_egp: 12_500,
  hourly_rate_egp: 0,
  phone: '',
  address: '',
  national_id: '',
  status: 'active',
  manager_id: '',
  notes: '',
  create_account: false,
  account_email: '',
  account_role: 'user',
  account_password: '',
};

describe('employeeFormSchema — validation', () => {
  it('accepts a valid base form', () => {
    const result = employeeFormSchema.safeParse(VALID_BASE);
    expect(result.success).toBe(true);
  });

  it('rejects a missing English name', () => {
    const result = employeeFormSchema.safeParse({
      ...VALID_BASE,
      full_name_en: '',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find(i => i.path[0] === 'full_name_en');
      expect(issue?.message).toBe('English name is required');
    }
  });

  it('rejects a missing Arabic name', () => {
    const result = employeeFormSchema.safeParse({
      ...VALID_BASE,
      full_name_ar: '   ', // whitespace only
    });
    expect(result.success).toBe(false);
  });

  it('rejects an unknown department', () => {
    const result = employeeFormSchema.safeParse({
      ...VALID_BASE,
      department: 'Marketing' as never,
    });
    expect(result.success).toBe(false);
  });

  it('rejects an invalid hire_date', () => {
    const result = employeeFormSchema.safeParse({
      ...VALID_BASE,
      hire_date: 'not-a-date',
    });
    expect(result.success).toBe(false);
  });

  it('rejects negative salaries', () => {
    const result = employeeFormSchema.safeParse({
      ...VALID_BASE,
      basic_salary_egp: -1,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find(i => i.path[0] === 'basic_salary_egp');
      expect(issue?.message).toBe('Basic salary cannot be negative.');
    }
  });

  it('rejects zero salary for full-time employment types', () => {
    const result = employeeFormSchema.safeParse({
      ...VALID_BASE,
      pay_scheme: 'full_time',
      basic_salary_egp: 0,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find(i => i.path[0] === 'basic_salary_egp');
      expect(issue?.message).toMatch(/salary/i);
    }
  });

  describe('account block conditional validation', () => {
    it('does not require account fields when create_account is false', () => {
      const result = employeeFormSchema.safeParse({
        ...VALID_BASE,
        create_account: false,
        account_email: '',
        account_role: undefined,
      });
      expect(result.success).toBe(true);
    });

    it('requires email when create_account is true', () => {
      const result = employeeFormSchema.safeParse({
        ...VALID_BASE,
        create_account: true,
        account_email: '',
        account_role: 'user',
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find(i => i.path[0] === 'account_email');
        expect(issue?.message).toBe('Email is required when creating an account.');
      }
    });

    it('requires role when create_account is true', () => {
      const result = employeeFormSchema.safeParse({
        ...VALID_BASE,
        create_account: true,
        account_email: 'eng@regd.local',
        account_role: undefined,
      });
      expect(result.success).toBe(false);
      if (!result.success) {
        const issue = result.error.issues.find(i => i.path[0] === 'account_role');
        expect(issue?.message).toBe('Pick a role for the account.');
      }
    });

    it('rejects invalid email format', () => {
      const result = employeeFormSchema.safeParse({
        ...VALID_BASE,
        create_account: true,
        account_email: 'not-an-email',
        account_role: 'user',
      });
      expect(result.success).toBe(false);
    });

    it('rejects passwords shorter than 8 characters', () => {
      const result = employeeFormSchema.safeParse({
        ...VALID_BASE,
        create_account: true,
        account_email: 'eng@regd.local',
        account_role: 'user',
        account_password: 'short',
      });
      expect(result.success).toBe(false);
    });
  });
});

describe('formValuesToCreatePayload — EGP → piasters conversion', () => {
  it('converts whole EGP to integer piasters (×100)', () => {
    const payload = formValuesToCreatePayload({
      ...VALID_BASE,
      basic_salary_egp: 12_500,
    });
    expect(payload.basic_salary).toBe(1_250_000);
    expect(Number.isInteger(payload.basic_salary)).toBe(true);
  });

  it('converts decimal EGP to integer piasters', () => {
    const payload = formValuesToCreatePayload({
      ...VALID_BASE,
      basic_salary_egp: 1234.56,
    });
    expect(payload.basic_salary).toBe(123_456);
  });

  it('rounds half-piaster amounts (avoids float drift)', () => {
    // 1234.567 EGP × 100 = 123456.7 piasters → must round, not floor
    const payload = formValuesToCreatePayload({
      ...VALID_BASE,
      basic_salary_egp: 1234.567,
    });
    expect(payload.basic_salary).toBe(123_457);
  });

  it('handles zero correctly', () => {
    const payload = formValuesToCreatePayload({
      ...VALID_BASE,
      basic_salary_egp: 0,
    });
    expect(payload.basic_salary).toBe(0);
  });

  it('does not introduce float drift on common round numbers', () => {
    // 0.1 + 0.2 in JS is 0.30000000000000004 — make sure we get 30 not 30.0000…
    const payload = formValuesToCreatePayload({
      ...VALID_BASE,
      basic_salary_egp: 0.1 + 0.2,
    });
    expect(payload.basic_salary).toBe(30);
    expect(Number.isInteger(payload.basic_salary)).toBe(true);
  });
});

describe('formValuesToCreatePayload — empty → null normalisation', () => {
  it('strips empty optional strings to null', () => {
    const payload = formValuesToCreatePayload({
      ...VALID_BASE,
      phone: '',
      address: '',
      national_id: '',
      manager_id: '',
      notes: '',
    });
    expect(payload.phone).toBeNull();
    expect(payload.address).toBeNull();
    expect(payload.national_id).toBeNull();
    expect(payload.manager_id).toBeNull();
    expect(payload.notes).toBeNull();
  });

  it('preserves filled-in optional fields', () => {
    const payload = formValuesToCreatePayload({
      ...VALID_BASE,
      phone: '+201234567890',
      national_id: '12345678901234',
    });
    expect(payload.phone).toBe('+201234567890');
    expect(payload.national_id).toBe('12345678901234');
  });

  it('omits employee_code when blank (lets backend auto-generate)', () => {
    const payload = formValuesToCreatePayload({
      ...VALID_BASE,
      employee_code: '',
    });
    expect(payload.employee_code).toBeUndefined();
  });

  it('passes through a manually set employee_code', () => {
    const payload = formValuesToCreatePayload({
      ...VALID_BASE,
      employee_code: 'RGD-9999',
    });
    expect(payload.employee_code).toBe('RGD-9999');
  });
});

describe('formValuesToCreatePayload — account block', () => {
  it('omits the account block when create_account is false', () => {
    const payload = formValuesToCreatePayload({
      ...VALID_BASE,
      create_account: false,
      account_email: 'should-be-ignored@regd.local',
    });
    expect('account' in payload).toBe(false);
  });

  it('includes the account block when create_account is true', () => {
    const payload = formValuesToCreatePayload({
      ...VALID_BASE,
      create_account: true,
      account_email: 'eng@regd.local',
      account_role: 'user',
      account_password: 'temporary123',
    });
    expect('account' in payload).toBe(true);
    if ('account' in payload && payload.account) {
      expect(payload.account.email).toBe('eng@regd.local');
      expect(payload.account.role).toBe('user');
      expect(payload.account.password).toBe('temporary123');
    }
  });

  it('omits the password when blank (lets backend auto-generate)', () => {
    const payload = formValuesToCreatePayload({
      ...VALID_BASE,
      create_account: true,
      account_email: 'eng@regd.local',
      account_role: 'manager',
      account_password: '',
    });
    if ('account' in payload && payload.account) {
      expect(payload.account.password).toBeUndefined();
    }
  });
});

describe('formValuesToUpdatePayload', () => {
  it('always strips the account block (even when create_account is true)', () => {
    const payload = formValuesToUpdatePayload({
      ...VALID_BASE,
      create_account: true,
      account_email: 'sneaky@regd.local',
      account_role: 'admin',
    });
    expect('account' in payload).toBe(false);
  });

  it('still applies the EGP → piasters conversion', () => {
    const payload = formValuesToUpdatePayload({
      ...VALID_BASE,
      basic_salary_egp: 18_750.5,
    });
    expect(payload.basic_salary).toBe(1_875_050);
  });

  it('still normalises empty strings to null', () => {
    const payload = formValuesToUpdatePayload({
      ...VALID_BASE,
      phone: '',
      notes: '',
    });
    expect(payload.phone).toBeNull();
    expect(payload.notes).toBeNull();
  });
});
