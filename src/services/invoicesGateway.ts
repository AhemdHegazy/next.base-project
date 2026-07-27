import {
  laravelDelete,
  laravelGet,
  laravelGetPaginated,
  laravelPatch,
  laravelPost,
  type LaravelPaginated,
} from '@/integrations/laravel/client';
import { getAccessToken } from '@/services/authService';
import type {
  Invoice,
  InvoicePayload,
  SendInvoiceEmailPayload,
  TaxTreatment,
} from '@/types/invoice';

export interface ListInvoicesParams {
  page?: number;
  per_page?: number;
  tax_treatment?: TaxTreatment;
  from?: string;
  to?: string;
  status?: 'draft' | 'sent' | 'paid' | 'cancelled';
}

// Absolute base for the PDF endpoints. Unlike the rest of the gateway (which
// uses the client's relative paths), the PDF is opened via window.open /
// window.location — a real browser navigation — so it needs a fully-qualified
// URL. It MUST use the SAME base as the shared API client
// (`VITE_LARAVEL_API_BASE_URL`, already ending in `/v1`) so the download hits
// the same backend the app is talking to. This previously read a separate
// `VITE_API_URL` which — being undefined — fell back to `localhost:8000`, so
// the PDF 404'd whenever the app pointed at any other backend.
const v1 = (import.meta.env.VITE_LARAVEL_API_BASE_URL || 'http://localhost:8000/api/v1').replace(
  /\/$/,
  '',
);

function buildPdfUrl(projectId: string, invoiceId: string, download: boolean): string {
  const token = getAccessToken();
  const params = new URLSearchParams();
  if (download) params.set('download', '1');
  if (token) params.set('token', token);
  const qs = params.toString();
  return `${v1}/projects/${projectId}/invoices/${invoiceId}/pdf${qs ? `?${qs}` : ''}`;
}

export const invoicesGateway = {
  list(projectId: string, params: ListInvoicesParams = {}): Promise<LaravelPaginated<Invoice>> {
    return laravelGetPaginated<Invoice>(
      `/projects/${projectId}/invoices`,
      params as Record<string, string | number | boolean | undefined | null>,
    );
  },
  get(projectId: string, invoiceId: string): Promise<Invoice> {
    return laravelGet<Invoice>(`/projects/${projectId}/invoices/${invoiceId}`);
  },
  create(projectId: string, payload: InvoicePayload): Promise<Invoice> {
    return laravelPost<Invoice>(`/projects/${projectId}/invoices`, payload);
  },
  update(projectId: string, invoiceId: string, payload: Partial<InvoicePayload>): Promise<Invoice> {
    return laravelPatch<Invoice>(`/projects/${projectId}/invoices/${invoiceId}`, payload);
  },
  delete(projectId: string, invoiceId: string): Promise<void> {
    return laravelDelete(`/projects/${projectId}/invoices/${invoiceId}`).then(() => undefined);
  },
  markSent(projectId: string, invoiceId: string): Promise<Invoice> {
    return laravelPost<Invoice>(`/projects/${projectId}/invoices/${invoiceId}/mark-sent`);
  },
  markPaid(projectId: string, invoiceId: string): Promise<Invoice> {
    return laravelPost<Invoice>(`/projects/${projectId}/invoices/${invoiceId}/mark-paid`);
  },
  markCancelled(projectId: string, invoiceId: string): Promise<Invoice> {
    return laravelPost<Invoice>(`/projects/${projectId}/invoices/${invoiceId}/mark-cancelled`);
  },
  email(projectId: string, invoiceId: string, payload: SendInvoiceEmailPayload): Promise<Invoice> {
    return laravelPost<Invoice>(`/projects/${projectId}/invoices/${invoiceId}/email`, payload);
  },

  openPdf(projectId: string, invoiceId: string): void {
    window.open(buildPdfUrl(projectId, invoiceId, false), '_blank');
  },

  downloadPdf(projectId: string, invoiceId: string): void {
    // Navigate directly so the browser / download managers (e.g. IDM) handle
    // the file natively. The server sends Content-Disposition: attachment so
    // the browser downloads without leaving the page. Auth is passed via the
    // ?token= query param which tymon/jwt-auth's QueryString parser accepts.
    window.location.href = buildPdfUrl(projectId, invoiceId, true);
  },
};
