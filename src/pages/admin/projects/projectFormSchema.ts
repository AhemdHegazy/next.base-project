/**
 * zod schema for the Project create / edit form.
 *
 * After the Phase 1 refactor, client / service / project_kind are
 * UUID FKs — validated as UUIDs (or empty string for the optional
 * ones) so the form catches bad input before it ever hits the wire.
 */

import { z } from 'zod';

import type {
  ProjectCreatePayload,
  ProjectUpdatePayload,
} from '@/types/project';

const uuidOrEmpty = z
  .string()
  .trim()
  .refine(
    value => value === '' || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value),
    { message: 'Invalid selection.' },
  );

export const projectFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Code is required.')
    .max(32, 'Code is at most 32 characters.'),

  name: z
    .string()
    .trim()
    .min(1, 'Name is required.')
    .max(255, 'Name is at most 255 characters.'),

  // Client + service are optional FKs → empty string means "not set".
  client_id: uuidOrEmpty,
  service_id: uuidOrEmpty,

  // Project sector is required.
  project_kind_id: z
    .string()
    .trim()
    .min(1, 'Project sector is required.')
    .regex(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      'Invalid selection.',
    ),

  country_id: uuidOrEmpty,

  description: z
    .string()
    .trim()
    .max(10_000, 'Description is at most 10 000 characters.')
    .optional()
    .or(z.literal('')),

  address: z
    .string()
    .trim()
    .max(500, 'Address is at most 500 characters.')
    .optional()
    .or(z.literal('')),

  contact_person_name: z
    .string()
    .trim()
    .max(255)
    .optional()
    .or(z.literal('')),

  contact_person_email: z
    .string()
    .trim()
    .max(255)
    .optional()
    .or(z.literal('')),

  contact_person_phone: z
    .string()
    .trim()
    .max(32)
    .optional()
    .or(z.literal('')),

  status: z.enum(['active', 'archived']),
});

export type ProjectFormValues = z.infer<typeof projectFormSchema>;

export function formValuesToCreatePayload(
  values: ProjectFormValues,
): ProjectCreatePayload {
  return {
    code: values.code.trim(),
    name: values.name.trim(),
    client_id: values.client_id || null,
    service_id: values.service_id || null,
    project_kind_id: values.project_kind_id,
    country_id: values.country_id || null,
    description: values.description?.trim() ? values.description.trim() : null,
    address: values.address?.trim() ? values.address.trim() : null,
    contact_person_name: values.contact_person_name?.trim() || null,
    contact_person_email: values.contact_person_email?.trim() || null,
    contact_person_phone: values.contact_person_phone?.trim() || null,
    status: values.status,
  };
}

export function formValuesToUpdatePayload(
  values: ProjectFormValues,
): ProjectUpdatePayload {
  return formValuesToCreatePayload(values);
}
