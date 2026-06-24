/**
 * Invoicing module types — kept in sync with the backend resources at
 * `app/Http/Resources/{Currency,BankAccount,InvoiceBranding,Invoice,InvoiceItem}Resource.php`.
 */

export interface Currency {
  id: string;
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  minor_unit_factor: number;
  is_default: boolean;
  is_active: boolean;
}

export interface BankAccount {
  id: string;
  account_name: string;
  bank_name: string;
  branch: string | null;
  account_number: string;
  iban: string | null;
  swift_bic: string | null;
  currency_id: string;
  currency?: Currency;
  is_default: boolean;
  is_active: boolean;
  extra_info: string | null;
}

export interface InvoiceBranding {
  id: string;
  signature_html: string | null;
  footer_html: string | null;
  logo_path: string | null;
  logo_url: string | null;
  footer_logo_path: string | null;
  footer_logo_url: string | null;
  updated_at: string | null;
}

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'cancelled';

/**
 * The three discrete tax classifications an invoice can carry.
 *   - not_taxable      → 0% (no VAT line on the PDF)
 *   - taxable_no_vat   → 0% but rendered with a "Not Applicable" label
 *   - taxable_with_vat → vat_percent applied (default 10%)
 */
export type TaxTreatment = 'not_taxable' | 'taxable_no_vat' | 'taxable_with_vat';

export interface InvoiceItem {
  id: string;
  position: number;
  description: string;
  lump_sum_minor_units: number;
  billing_percent: number;
  amount_minor_units: number;
}

export interface Invoice {
  id: string;
  project_id: string;
  client_id: string;
  currency_id: string;
  bank_account_id: string | null;

  invoice_number: string;
  subject: string;
  invoice_date: string;

  taxable: boolean;
  vat_applicable: boolean;
  vat_percent: number;
  tax_treatment: TaxTreatment;

  subtotal_minor_units: number;
  vat_minor_units: number;
  total_minor_units: number;

  signature_html: string | null;
  footer_html: string | null;
  logo_path: string | null;
  logo_url: string | null;
  footer_logo_path: string | null;
  footer_logo_url: string | null;

  status: InvoiceStatus;
  sent_at: string | null;
  paid_at: string | null;

  client?: { id: string; name: string | null; email: string | null };
  currency?: Currency;
  bank_account?: BankAccount | null;
  items?: InvoiceItem[];
  created_by?: { id: string; name: string } | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface InvoiceItemPayload {
  description: string;
  lump_sum_minor_units: number;
  billing_percent: number;
}

export interface InvoicePayload {
  client_id: string;
  currency_id: string;
  bank_account_id?: string | null;
  invoice_number: string;
  subject: string;
  invoice_date: string;
  taxable: boolean;
  vat_applicable: boolean;
  vat_percent: number;
  items: InvoiceItemPayload[];
  signature_html?: string | null;
  footer_html?: string | null;
  logo_path?: string | null;
}

export interface SendInvoiceEmailPayload {
  to: string;
  cc?: string[];
  subject: string;
  body: string;
}
