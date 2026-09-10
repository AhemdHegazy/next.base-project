import { describe, expect, it } from 'vitest';
import { formValuesToCreatePayload, formValuesToUpdatePayload, type ProjectFormValues } from './projectFormSchema';

const baseValues: ProjectFormValues = {
  code: '26-TOP01-Test',
  year: '2026',
  version: '1',
  name: 'Test Project',
  client_id: '',
  service_ids: [],
  project_kind_id: '11111111-1111-4111-8111-111111111111',
  country_id: '',
  project_manager_id: '',
  manager_ids: [],
  accountant_ids: [],
  assigned_employee_ids: [],
  description: '',
  address: '',
  contact_person_name: '',
  contact_person_email: '',
  contact_person_phone: '',
  estimated_hours_admin: '',
  estimated_hours_manager: '',
  contract_price_egp: '',
  margin_price_egp: '',
  next_payment_date: '',
  next_payment_value_egp: '',
  project_status_id: '22222222-2222-4222-8222-222222222222',
};

describe('formValuesToCreatePayload manager assignments', () => {
  it('sends manager_ids and mirrors the first manager for legacy compatibility', () => {
    const payload = formValuesToCreatePayload({
      ...baseValues,
      manager_ids: [
        '33333333-3333-4333-8333-333333333333',
        '44444444-4444-4444-8444-444444444444',
      ],
    });

    expect(payload.manager_ids).toEqual([
      '33333333-3333-4333-8333-333333333333',
      '44444444-4444-4444-8444-444444444444',
    ]);
    expect(payload.project_manager_id).toBe('33333333-3333-4333-8333-333333333333');
  });
});

describe('formValuesToCreatePayload accountant assignments', () => {
  it('sends accountant_ids and mirrors the first accountant for legacy compatibility', () => {
    const payload = formValuesToCreatePayload({
      ...baseValues,
      accountant_ids: [
        '55555555-5555-4555-8555-555555555555',
        '66666666-6666-4666-8666-666666666666',
      ],
    });

    expect(payload.accountant_ids).toEqual([
      '55555555-5555-4555-8555-555555555555',
      '66666666-6666-4666-8666-666666666666',
    ]);
    expect(payload.accountant_id).toBe('55555555-5555-4555-8555-555555555555');
  });

  it('omits accountant keys on create when none are selected so the backend default applies', () => {
    const payload = formValuesToCreatePayload(baseValues);

    expect(payload.accountant_ids).toBeUndefined();
    expect(payload.accountant_id).toBeUndefined();
  });

  it('sends an empty accountant_ids list on an admin update to clear the assignment', () => {
    const payload = formValuesToUpdatePayload(baseValues, true);

    expect(payload.accountant_ids).toEqual([]);
    expect(payload.accountant_id).toBeNull();
  });
});

describe('formValuesToUpdatePayload admin-only fields', () => {
  const populatedValues: ProjectFormValues = {
    ...baseValues,
    project_manager_id: '77777777-7777-4777-8777-777777777777',
    manager_ids: [
      '33333333-3333-4333-8333-333333333333',
      '44444444-4444-4444-8444-444444444444',
    ],
    accountant_ids: ['55555555-5555-4555-8555-555555555555'],
    file_uploader_manager_ids: ['33333333-3333-4333-8333-333333333333'],
    file_uploader_accountant_ids: ['55555555-5555-4555-8555-555555555555'],
    estimated_hours_admin: '120',
    estimated_hours_manager: '90',
    contract_price_egp: '1000.00',
    margin_price_egp: '250.00',
  };

  it('omits every admin-only field for a non-admin actor', () => {
    const payload = formValuesToUpdatePayload(populatedValues, false);

    expect(payload).not.toHaveProperty('manager_ids');
    expect(payload).not.toHaveProperty('project_manager_id');
    expect(payload).not.toHaveProperty('accountant_ids');
    expect(payload).not.toHaveProperty('accountant_id');
    expect(payload).not.toHaveProperty('file_uploader_manager_ids');
    expect(payload).not.toHaveProperty('file_uploader_accountant_ids');
    expect(payload).not.toHaveProperty('estimated_hours_admin');
    expect(payload).not.toHaveProperty('contract_price_piasters');
    expect(payload).not.toHaveProperty('margin_price_piasters');
  });

  it('keeps the fields a project manager is allowed to edit', () => {
    const payload = formValuesToUpdatePayload(populatedValues, false);

    expect(payload.name).toBe('Test Project');
    expect(payload.estimated_hours_manager).toBe(90);
    expect(payload.project_status_id).toBe('22222222-2222-4222-8222-222222222222');
  });

  it('still sends every admin-only field for an admin actor', () => {
    const payload = formValuesToUpdatePayload(populatedValues, true);

    expect(payload.manager_ids).toEqual([
      '33333333-3333-4333-8333-333333333333',
      '44444444-4444-4444-8444-444444444444',
    ]);
    expect(payload.project_manager_id).toBe('33333333-3333-4333-8333-333333333333');
    expect(payload.accountant_ids).toEqual(['55555555-5555-4555-8555-555555555555']);
    expect(payload.file_uploader_manager_ids).toEqual([
      '33333333-3333-4333-8333-333333333333',
    ]);
    expect(payload.estimated_hours_admin).toBe(120);
    expect(payload.contract_price_piasters).toBe(100000);
    expect(payload.margin_price_piasters).toBe(25000);
  });
});
