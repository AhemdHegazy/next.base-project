import { z } from 'zod';
import type { ClientCreatePayload, ClientUpdatePayload } from '@/types/client';

export const clientFormSchema = z.object({
  name_en: z.string().trim().min(1, 'Name (English) is required.').max(255),
  name_ar: z.string().trim().max(255).optional().or(z.literal('')),
  type: z.string().trim().max(64).optional().or(z.literal('')),
  contact_person: z.string().trim().max(128).optional().or(z.literal('')),
  phone: z.string().trim().max(32).optional().or(z.literal('')),
  email: z.string().trim().email('Invalid email.').max(255).optional().or(z.literal('')),
  address: z.string().trim().optional().or(z.literal('')),
  status: z.enum(['active', 'inactive']),
});

export type ClientFormValues = z.infer<typeof clientFormSchema>;

const nullIfEmpty = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

export function formValuesToCreatePayload(v: ClientFormValues): ClientCreatePayload {
  return {
    name_en: v.name_en.trim(),
    name_ar: nullIfEmpty(v.name_ar),
    type: nullIfEmpty(v.type),
    contact_person: nullIfEmpty(v.contact_person),
    phone: nullIfEmpty(v.phone),
    email: nullIfEmpty(v.email),
    address: nullIfEmpty(v.address),
    status: v.status,
  };
}

export const formValuesToUpdatePayload = (v: ClientFormValues): ClientUpdatePayload =>
  formValuesToCreatePayload(v);
