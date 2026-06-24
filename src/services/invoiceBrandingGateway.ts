import {
  laravelDelete,
  laravelGet,
  laravelPut,
  laravelUpload,
} from '@/integrations/laravel/client';
import type { InvoiceBranding } from '@/types/invoice';

export interface InvoiceBrandingPayload {
  signature_html?: string | null;
  footer_html?: string | null;
}

export const invoiceBrandingGateway = {
  get(): Promise<InvoiceBranding> {
    return laravelGet<InvoiceBranding>('/admin/invoice-branding');
  },
  update(payload: InvoiceBrandingPayload): Promise<InvoiceBranding> {
    return laravelPut<InvoiceBranding>('/admin/invoice-branding', payload);
  },
  uploadLogo(file: File): Promise<InvoiceBranding> {
    const formData = new FormData();
    formData.append('logo', file);
    return laravelUpload<InvoiceBranding>('/admin/invoice-branding/logo', formData);
  },
  deleteLogo(): Promise<InvoiceBranding> {
    return laravelDelete<InvoiceBranding>('/admin/invoice-branding/logo');
  },
  uploadFooterLogo(file: File): Promise<InvoiceBranding> {
    const formData = new FormData();
    formData.append('logo', file);
    return laravelUpload<InvoiceBranding>('/admin/invoice-branding/footer-logo', formData);
  },
  deleteFooterLogo(): Promise<InvoiceBranding> {
    return laravelDelete<InvoiceBranding>('/admin/invoice-branding/footer-logo');
  },
};
