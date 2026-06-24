import { laravelGetPaginated, laravelDelete, laravelPatch, laravelPost, type LaravelPaginated } from '@/integrations/laravel/client';

export interface ProjectPaymentInvoiceSummary {
  id: string;
  invoice_number: string;
  status: string;
  total_minor_units: number;
  invoice_date: string;
  currency?: { code: string; decimals: number } | null;
}

export interface ProjectPayment {
  id: string;
  amount_piasters: number;
  paid_on: string;
  collected: boolean;
  note?: string | null;
  invoice_id?: string | null;
  invoice?: ProjectPaymentInvoiceSummary | null;
  attachment?: { id: string; file_name: string; download_url: string } | null;
  created_by?: { id: string; name: string } | null;
  created_at: string;
}

export interface RecordPaymentPayload {
  amount_piasters: number;
  paid_on: string;
  collected: boolean;
  note?: string | null;
  invoice_id?: string | null;
}

export interface UpdatePaymentPayload {
  amount_piasters?: number;
  paid_on?: string;
  collected?: boolean;
  note?: string | null;
  invoice_id?: string | null;
}

export interface ListPaymentsParams {
  page?: number;
  per_page?: number;
}

export const projectPaymentsGateway = {
  async list(projectId: string, params?: ListPaymentsParams): Promise<LaravelPaginated<ProjectPayment>> {
    return laravelGetPaginated<ProjectPayment>(`/projects/${projectId}/payments`, params);
  },

  async record(projectId: string, data: RecordPaymentPayload): Promise<ProjectPayment> {
    return laravelPost<ProjectPayment>(`/projects/${projectId}/payments`, data);
  },

  async update(projectId: string, paymentId: string, data: UpdatePaymentPayload): Promise<ProjectPayment> {
    return laravelPatch<ProjectPayment>(`/projects/${projectId}/payments/${paymentId}`, data);
  },

  async markCollected(projectId: string, paymentId: string): Promise<ProjectPayment> {
    return laravelPost<ProjectPayment>(`/projects/${projectId}/payments/${paymentId}/collect`);
  },

  async delete(projectId: string, paymentId: string): Promise<void> {
    await laravelDelete(`/projects/${projectId}/payments/${paymentId}`);
  },

  async updateNextPayment(
    projectId: string,
    data: { next_payment_date?: string | null; next_payment_value_piasters?: number | null }
  ): Promise<void> {
    await laravelPatch(`/projects/${projectId}/next-payment`, data);
  },
};
