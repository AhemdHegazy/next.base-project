import { describe, expect, it } from 'vitest';
import { formValuesToCreatePayload, type ProjectFormValues } from './projectFormSchema';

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
  accountant_id: '',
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
