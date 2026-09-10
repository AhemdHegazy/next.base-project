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

/**
 * Decimal string input, blank-allowed. Numeric refinement runs only
 * when there's something to parse so optional fields stay optional.
 */
const optionalDecimal = (max: number, label: string) =>
  z
    .string()
    .trim()
    .optional()
    .or(z.literal(''))
    .refine(
      value => {
        if (!value) return true;
        const num = Number.parseFloat(value);
        return !Number.isNaN(num) && num >= 0 && num <= max;
      },
      { message: `${label} must be a number between 0 and ${max.toLocaleString()}.` },
    );

export const projectFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Code is required.')
    .max(64, 'Code is at most 64 characters.'),

  // Two- or four-digit year — both feed the code generator.
  year: z
    .string()
    .trim()
    .min(1, 'Year is required.')
    .regex(/^(\d{2}|\d{4})$/, 'Year must be 2 or 4 digits (e.g. 26 or 2026).'),

  // Project version — required, 1–99. Zero-padded to two digits and
  // glued onto the sector code inside the generated project code.
  // Blank on projects created before versioning shipped, which forces
  // the admin to pick a value before the edit form will save.
  version: z
    .string()
    .trim()
    .min(1, 'Version is required.')
    .regex(/^\d{1,2}$/, 'Version must be a whole number.')
    .refine(value => Number.parseInt(value, 10) >= 1, {
      message: 'Version must be between 1 and 99.',
    }),

  name: z
    .string()
    .trim()
    .min(1, 'Name is required.')
    .max(255, 'Name is at most 255 characters.'),

  // Client is an optional FK → empty string means "not set".
  client_id: uuidOrEmpty,
  service_ids: z
    .array(
      z
        .string()
        .regex(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
          'Invalid selection.',
        ),
    )
    .default([])
    .refine(values => new Set(values).size === values.length, {
      message: 'The same service cannot be selected more than once.',
    }),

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

  // Single optional Project Manager (FK → employees.id). Empty string
  // means "no manager picked" and serializes to null in the payload.
  project_manager_id: uuidOrEmpty,
  manager_ids: z
    .array(
      z
        .string()
        .regex(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
          'Invalid selection.',
        ),
    )
    .default([])
    .refine(values => new Set(values).size === values.length, {
      message: 'The same manager cannot be selected more than once.',
    }),

  // Optional accountants (FK → users.id, role=accountant). Empty array
  // means "use the backend default" (oldest accountant) on create, or
  // "no accountants" on update.
  accountant_ids: z
    .array(
      z
        .string()
        .regex(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
          'Invalid selection.',
        ),
    )
    .default([])
    .refine(values => new Set(values).size === values.length, {
      message: 'The same accountant cannot be selected more than once.',
    }),

  file_uploader_manager_ids: z
    .array(
      z
        .string()
        .regex(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
          'Invalid selection.',
        ),
    )
    .default([])
    .refine(values => new Set(values).size === values.length, {
      message: 'The same manager cannot be selected more than once.',
    }),
  file_uploader_accountant_ids: z
    .array(
      z
        .string()
        .regex(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
          'Invalid selection.',
        ),
    )
    .default([])
    .refine(values => new Set(values).size === values.length, {
      message: 'The same accountant cannot be selected more than once.',
    }),

  // Team roster (engineers and managers). Saved separately via
  // PUT /projects/{id}/members after the project itself is created/updated;
  // the create/update payload converter strips this field on its way out.
  assigned_employee_ids: z
    .array(
      z
        .string()
        .regex(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
          'Invalid selection.',
        ),
    )
    .default([]),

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

  // Profitability planning fields. Hours are decimal hours; money
  // inputs accept EGP (decimal) and the payload converter ×100 to
  // store as piasters.
  estimated_hours_admin: optionalDecimal(999_999, 'Estimated hours (admin)'),
  estimated_hours_manager: optionalDecimal(999_999, 'Estimated hours (manager)'),
  contract_price_egp: optionalDecimal(1_000_000_000, 'Contract price'),
  margin_price_egp: optionalDecimal(1_000_000_000, 'Margin price'),

  // Next payment fields (both must be set together or both cleared)
  next_payment_date: z
    .string()
    .trim()
    .optional()
    .or(z.literal('')),
  next_payment_value_egp: optionalDecimal(1_000_000_000, 'Next payment amount'),

  // FK to a `project_statuses` row. Required; the form seeds it with the
  // default status id on create.
  project_status_id: z
    .string()
    .trim()
    .min(1, 'Status is required.')
    .regex(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      'Invalid selection.',
    ),
})
  // Cross-field rule: margin_price_egp ≤ contract_price_egp when both
  // values are filled. Mirrors the backend FormRequest check.
  .refine(
    values => {
      if (!values.contract_price_egp || !values.margin_price_egp) return true;
      const contract = Number.parseFloat(values.contract_price_egp);
      const margin = Number.parseFloat(values.margin_price_egp);
      if (Number.isNaN(contract) || Number.isNaN(margin)) return true;
      return margin <= contract;
    },
    {
      message: 'Margin price must be less than or equal to contract price.',
      path: ['margin_price_egp'],
    },
  );

export type ProjectFormValues = z.infer<typeof projectFormSchema>;

/** "" or invalid → null; otherwise parseFloat. Used for hour fields. */
function toOptionalNumber(value: string | undefined): number | null {
  if (!value) return null;
  const num = Number.parseFloat(value);
  return Number.isNaN(num) ? null : num;
}

/** "" or invalid → null; otherwise convert EGP decimal to integer piasters. */
function egpToPiasters(value: string | undefined): number | null {
  if (!value) return null;
  const num = Number.parseFloat(value);
  if (Number.isNaN(num)) return null;
  // Round to avoid float drift (e.g. 12.34 × 100 = 1233.999...).
  return Math.round(num * 100);
}

export function formValuesToCreatePayload(
  values: ProjectFormValues,
  isAdmin = false,
): ProjectCreatePayload {
  const payload: ProjectCreatePayload = {
    code: values.code.trim(),
    year: values.year.trim(),
    version: Number.parseInt(values.version, 10),
    name: values.name.trim(),
    client_id: values.client_id || null,
    service_ids: values.service_ids,
    project_kind_id: values.project_kind_id,
    country_id: values.country_id || null,
    manager_ids: values.manager_ids,
    project_manager_id: (values.manager_ids[0] ?? values.project_manager_id) || null,
    description: values.description?.trim() ? values.description.trim() : null,
    address: values.address?.trim() ? values.address.trim() : null,
    contact_person_name: values.contact_person_name?.trim() || null,
    contact_person_email: values.contact_person_email?.trim() || null,
    contact_person_phone: values.contact_person_phone?.trim() || null,
    estimated_hours_admin: toOptionalNumber(values.estimated_hours_admin),
    estimated_hours_manager: toOptionalNumber(values.estimated_hours_manager),
    contract_price_piasters: egpToPiasters(values.contract_price_egp),
    margin_price_piasters: egpToPiasters(values.margin_price_egp),
    next_payment_date: values.next_payment_date?.trim() || null,
    next_payment_value_piasters: egpToPiasters(values.next_payment_value_egp),
    project_status_id: values.project_status_id,
  };
  if (isAdmin && values.manager_ids.length > 0) {
    payload.file_uploader_manager_ids = values.file_uploader_manager_ids;
  }
  // Empty on create: omit both keys so the backend defaults to the
  // oldest accountant. An explicit empty list on update is a clear.
  if (values.accountant_ids.length > 0) {
    payload.accountant_ids = values.accountant_ids;
    payload.accountant_id = values.accountant_ids[0];
    if (isAdmin) {
      payload.file_uploader_accountant_ids = values.file_uploader_accountant_ids;
    }
  }
  return payload;
  // Note: `assigned_employee_ids` is intentionally NOT included here —
  // the team roster is saved separately via the members endpoint.
}

/**
 * Fields `PUT /api/v1/projects/{id}` accepts from an administrator only.
 * The backend rejects each of them the moment a non-admin submits a value
 * that differs from what is persisted, so a manager saving the edit form
 * must omit them outright instead of echoing the loaded project back.
 *
 * Echoing was not safe: the form mirrors `manager_ids[0]` into
 * `project_manager_id`, and the manager roster the API returns is not
 * ordered by the persisted primary PM — so every manager save of a
 * multi-manager project 422'd on `project_manager_id`. The same hazard
 * applies to the accountant, file-uploader and money fields, which the
 * manager form renders read-only.
 */
const ADMIN_ONLY_UPDATE_FIELDS = [
  'manager_ids',
  'project_manager_id',
  'accountant_ids',
  'accountant_id',
  'file_uploader_manager_ids',
  'file_uploader_accountant_ids',
  'estimated_hours_admin',
  'contract_price_piasters',
  'margin_price_piasters',
] as const satisfies readonly (keyof ProjectUpdatePayload)[];

export function formValuesToUpdatePayload(
  values: ProjectFormValues,
  isAdmin = false,
): ProjectUpdatePayload {
  const payload: ProjectUpdatePayload = {
    ...formValuesToCreatePayload(values, isAdmin),
  };

  if (!isAdmin) {
    for (const field of ADMIN_ONLY_UPDATE_FIELDS) {
      delete payload[field];
    }
    return payload;
  }

  // An explicit empty list on update clears the assignment (unlike
  // create, where omitting it defaults to the oldest accountant).
  payload.accountant_ids = values.accountant_ids;
  payload.accountant_id = values.accountant_ids[0] ?? null;
  payload.file_uploader_manager_ids = values.file_uploader_manager_ids;
  payload.file_uploader_accountant_ids = values.file_uploader_accountant_ids;
  return payload;
}
