/**
 * InvoiceFormDialog — create + edit invoice dialog.
 *
 * Items repeater computes amount = lump_sum × billing_percent / 100
 * client-side; the server re-computes on save so we never trust the
 * computed value. Client-side preview lives in `subtotalMinor` so the
 * user sees the total before submit.
 */

import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CurrencyInput } from '@/components/common/CurrencyInput';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { useActiveCurrencies } from '@/hooks/useCurrencies';
import { useActiveBankAccounts } from '@/hooks/useBankAccounts';
import { useInvoiceBranding } from '@/hooks/useInvoiceBranding';
import {
  useCreateInvoice,
  useUpdateInvoice,
} from '@/hooks/useProjectInvoices';
import { useRecordPayment } from '@/hooks/useProjectPayments';
import type { Invoice, InvoiceItemPayload, TaxTreatment } from '@/types/invoice';

interface ItemRow {
  description: string;
  /** Major-units string from the CurrencyInput (e.g. "120000" or "120000.50"). */
  lump_sum: string;
  /** Percent as a string for the controlled input. */
  billing_percent: string;
}

interface InvoiceFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  projectName: string;
  projectClientId: string | null;
  projectClientName: string | null;
  /** When set, the dialog opens in edit mode for this invoice. */
  invoice?: Invoice | null;
}

const blankItem: ItemRow = { description: '', lump_sum: '', billing_percent: '' };

export function InvoiceFormDialog({
  open,
  onOpenChange,
  projectId,
  projectName,
  projectClientId,
  projectClientName,
  invoice,
}: InvoiceFormDialogProps) {
  const isEdit = !!invoice;

  const currencies = useActiveCurrencies();
  const bankAccounts = useActiveBankAccounts();
  const branding = useInvoiceBranding();
  const createMutation = useCreateInvoice();
  const updateMutation = useUpdateInvoice();
  const recordPaymentMutation = useRecordPayment();

  const currencyList = currencies.data?.data ?? [];
  const bankList = bankAccounts.data?.data ?? [];

  const [currencyId, setCurrencyId] = useState('');
  const [bankAccountId, setBankAccountId] = useState<string>('none');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [subject, setSubject] = useState('');
  const [invoiceDate, setInvoiceDate] = useState<Date>(new Date());
  const [taxTreatment, setTaxTreatment] = useState<TaxTreatment>('taxable_with_vat');
  const [vatPercent, setVatPercent] = useState('10');
  const [items, setItems] = useState<ItemRow[]>([blankItem]);
  const [signature, setSignature] = useState('');
  const [footer, setFooter] = useState('');
  const [showOverrides, setShowOverrides] = useState(false);
  const [alsoCreatePayment, setAlsoCreatePayment] = useState(false);

  const selectedCurrency = useMemo(
    () => currencyList.find((c) => c.id === currencyId),
    [currencyList, currencyId],
  );
  const factor = selectedCurrency ? 10 ** selectedCurrency.decimals : 100;

  // Hydrate the form when the dialog opens.
  useEffect(() => {
    if (!open) return;

    if (invoice) {
      setCurrencyId(invoice.currency_id);
      setBankAccountId(invoice.bank_account_id ?? 'none');
      setInvoiceNumber(invoice.invoice_number);
      setSubject(invoice.subject);
      setInvoiceDate(new Date(invoice.invoice_date));
      setTaxTreatment(invoice.tax_treatment);
      setVatPercent(String(invoice.vat_percent));
      setItems(
        (invoice.items ?? []).map((it) => ({
          description: it.description,
          lump_sum: (it.lump_sum_minor_units / (10 ** (invoice.currency?.decimals ?? 2))).toString(),
          billing_percent: String(it.billing_percent),
        })),
      );
      setSignature(invoice.signature_html ?? '');
      setFooter(invoice.footer_html ?? '');
      setShowOverrides(false);
    } else {
      const defaultCurrency = currencyList.find((c) => c.is_default) ?? currencyList[0];
      const defaultBank = bankList.find((b) => b.is_default) ?? bankList[0];
      setCurrencyId(defaultCurrency?.id ?? '');
      setBankAccountId(defaultBank?.id ?? 'none');
      setInvoiceNumber('');
      setSubject('');
      setInvoiceDate(new Date());
      setTaxTreatment('taxable_with_vat');
      setVatPercent('10');
      setItems([blankItem]);
      setSignature(branding.data?.signature_html ?? '');
      setFooter(branding.data?.footer_html ?? '');
      setShowOverrides(false);
      setAlsoCreatePayment(false);
    }
  }, [open, invoice, currencyList, bankList, branding.data]);

  // Live totals preview
  const itemAmounts = items.map((row) => {
    const lump = parseFloat(row.lump_sum || '0');
    const pct = parseFloat(row.billing_percent || '0');
    if (Number.isNaN(lump) || Number.isNaN(pct)) return 0;
    return Math.round(lump * factor * pct / 100);
  });
  const subtotalMinor = itemAmounts.reduce((acc, n) => acc + n, 0);
  const vatPercentNum = parseFloat(vatPercent || '0');
  const isTaxable = taxTreatment !== 'not_taxable';
  const vatApplies = taxTreatment === 'taxable_with_vat';
  const vatMinor = vatApplies
    ? Math.round(subtotalMinor * (Number.isFinite(vatPercentNum) ? vatPercentNum : 0) / 100)
    : 0;
  const totalMinor = subtotalMinor + vatMinor;

  const fmt = (minor: number) => {
    if (!selectedCurrency) return '0.00';
    return (minor / factor).toLocaleString(undefined, {
      minimumFractionDigits: selectedCurrency.decimals,
      maximumFractionDigits: selectedCurrency.decimals,
    });
  };

  const code = selectedCurrency?.code ?? '';

  const updateItem = (index: number, patch: Partial<ItemRow>) => {
    setItems((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const addItem = () => setItems((prev) => [...prev, blankItem]);
  const removeItem = (index: number) =>
    setItems((prev) => (prev.length === 1 ? prev : prev.filter((_, i) => i !== index)));

  const canSubmit =
    currencyId &&
    invoiceNumber.trim() &&
    subject.trim() &&
    items.length > 0 &&
    items.every((r) => r.description.trim() && r.lump_sum && r.billing_percent);

  const submit = () => {
    if (!projectClientId) return;

    const itemsPayload: InvoiceItemPayload[] = items.map((row) => {
      const lumpMajor = parseFloat(row.lump_sum || '0');
      const lumpMinor = Math.round(lumpMajor * factor);
      return {
        description: row.description.trim(),
        lump_sum_minor_units: Math.max(0, lumpMinor),
        billing_percent: Math.max(0, Math.min(100, parseFloat(row.billing_percent || '0'))),
      };
    });

    const payload = {
      client_id: projectClientId,
      currency_id: currencyId,
      bank_account_id: bankAccountId === 'none' ? null : bankAccountId,
      invoice_number: invoiceNumber.trim(),
      subject: subject.trim(),
      invoice_date: format(invoiceDate, 'yyyy-MM-dd'),
      taxable: isTaxable,
      vat_applicable: vatApplies,
      vat_percent: Number.isFinite(vatPercentNum) ? vatPercentNum : 10,
      items: itemsPayload,
      signature_html: signature,
      footer_html: footer,
    };

    if (isEdit && invoice) {
      updateMutation.mutate(
        { projectId, invoiceId: invoice.id, payload },
        { onSuccess: () => onOpenChange(false) },
      );
    } else {
      createMutation.mutate(
        { projectId, payload },
        {
          onSuccess: (createdInvoice) => {
            if (alsoCreatePayment) {
              recordPaymentMutation.mutate({
                projectId,
                data: {
                  amount_piasters: createdInvoice.total_minor_units,
                  paid_on: createdInvoice.invoice_date,
                  collected: false,
                  invoice_id: createdInvoice.id,
                },
              });
            }
            onOpenChange(false);
          },
        },
      );
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit invoice' : 'New invoice'}</DialogTitle>
          <DialogDescription>
            Project: <strong>{projectName}</strong>
            {projectClientName && (
              <>
                {' · '}Client: <strong>{projectClientName}</strong>
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          {/* Header fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="inv_number">Invoice number</Label>
              <Input
                id="inv_number"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="2026-001"
              />
            </div>
            <div>
              <Label htmlFor="inv_date">Invoice date</Label>
              <DatePickerInput
                value={invoiceDate}
                onChange={(d) => d && setInvoiceDate(d)}
                placeholder="Pick a date"
              />
            </div>
            <div className="md:col-span-2">
              <Label htmlFor="inv_subject">Subject</Label>
              <Input
                id="inv_subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="CT Extension Wadi Degla"
              />
            </div>
            <div>
              <Label htmlFor="inv_currency">Currency</Label>
              <Select value={currencyId} onValueChange={setCurrencyId}>
                <SelectTrigger id="inv_currency">
                  <SelectValue placeholder="Select currency" />
                </SelectTrigger>
                <SelectContent>
                  {currencyList.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="inv_bank">Bank account</Label>
              <Select value={bankAccountId} onValueChange={setBankAccountId}>
                <SelectTrigger id="inv_bank">
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— None —</SelectItem>
                  {bankList.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.account_name} ({b.bank_name}{b.currency ? ` · ${b.currency.code}` : ''}{b.extra_info ? ` · ${b.extra_info}` : ''})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label>Items</Label>
              <Button variant="outline" size="sm" onClick={addItem}>
                <Plus className="h-4 w-4 mr-1.5" />
                Add item
              </Button>
            </div>
            <div className="space-y-2">
              {items.map((row, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-start">
                  <div className="col-span-12 md:col-span-5">
                    <Input
                      value={row.description}
                      onChange={(e) => updateItem(i, { description: e.target.value })}
                      placeholder={`Item ${i + 1} description`}
                    />
                  </div>
                  <div className="col-span-5 md:col-span-3">
                    <CurrencyInput
                      value={row.lump_sum}
                      onChange={(v) => updateItem(i, { lump_sum: v })}
                      symbol={code || ''}
                      placeholder="Lump sum"
                    />
                  </div>
                  <div className="col-span-4 md:col-span-2">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      value={row.billing_percent}
                      onChange={(e) => updateItem(i, { billing_percent: e.target.value })}
                      placeholder="%"
                    />
                  </div>
                  <div className="col-span-2 md:col-span-1 text-sm text-right pt-2 tabular-nums">
                    {fmt(itemAmounts[i] ?? 0)}
                  </div>
                  <div className="col-span-1 md:col-span-1 flex justify-end">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeItem(i)}
                      disabled={items.length === 1}
                      title="Remove"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Tax treatment */}
          <div className="rounded-md border p-3 space-y-3">
            <Label className="text-sm">Tax treatment</Label>
            <RadioGroup
              value={taxTreatment}
              onValueChange={(v) => setTaxTreatment(v as TaxTreatment)}
              className="space-y-2"
            >
              <div className="flex items-start gap-2">
                <RadioGroupItem id="tax_not" value="not_taxable" className="mt-0.5" />
                <div className="grid gap-0.5">
                  <Label htmlFor="tax_not" className="cursor-pointer">Not Taxable</Label>
                  <p className="text-xs text-muted-foreground">
                    No tax line on the invoice. Total Due equals subtotal.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <RadioGroupItem id="tax_no_vat" value="taxable_no_vat" className="mt-0.5" />
                <div className="grid gap-0.5">
                  <Label htmlFor="tax_no_vat" className="cursor-pointer">Taxable, no VAT</Label>
                  <p className="text-xs text-muted-foreground">
                    Tax-eligible but VAT does not apply (rendered as "Not Applicable").
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <RadioGroupItem id="tax_with_vat" value="taxable_with_vat" className="mt-0.5" />
                <div className="grid gap-0.5 flex-1">
                  <Label htmlFor="tax_with_vat" className="cursor-pointer">Taxable, with VAT</Label>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">VAT rate</span>
                    <Input
                      type="number"
                      value={vatPercent}
                      readOnly
                      disabled
                      tabIndex={-1}
                      className="w-24 h-8 bg-muted/40 cursor-not-allowed"
                    />
                    <span className="text-xs text-muted-foreground">%</span>
                    <span className="text-[10px] text-muted-foreground italic">
                      (system-wide rate)
                    </span>
                  </div>
                </div>
              </div>
            </RadioGroup>
          </div>

          {/* Totals */}
          <div className="rounded-md border p-3 space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-medium tabular-nums">{code} {fmt(subtotalMinor)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">
                {taxTreatment === 'not_taxable' && 'Tax'}
                {taxTreatment === 'taxable_no_vat' && 'VAT'}
                {taxTreatment === 'taxable_with_vat' && (
                  <>VAT {Number.isFinite(vatPercentNum) ? vatPercentNum : 0}%</>
                )}
              </span>
              <span className="font-medium tabular-nums">
                {taxTreatment === 'not_taxable' && 'Not Taxable'}
                {taxTreatment === 'taxable_no_vat' && 'Not Applicable'}
                {taxTreatment === 'taxable_with_vat' && `${code} ${fmt(vatMinor)}`}
              </span>
            </div>
            <div className="flex justify-between border-t pt-1.5">
              <span className="font-semibold">Total Due</span>
              <span className="font-bold tabular-nums">{code} {fmt(totalMinor)}</span>
            </div>
          </div>

          {/* Branding overrides (collapsible) */}
          <div>
            <button
              type="button"
              className="text-sm text-muted-foreground hover:text-foreground"
              onClick={() => setShowOverrides((s) => !s)}
            >
              {showOverrides ? '▼' : '▶'} Override branding for this invoice
            </button>
            {showOverrides && (
              <div className="mt-2 space-y-3">
                <div>
                  <Label htmlFor="inv_signature">Signature</Label>
                  <Textarea
                    id="inv_signature"
                    rows={4}
                    value={signature}
                    onChange={(e) => setSignature(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="inv_footer">Footer</Label>
                  <Textarea
                    id="inv_footer"
                    rows={4}
                    value={footer}
                    onChange={(e) => setFooter(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="flex-wrap gap-y-2">
          {!isEdit && (
            <div className="flex items-center gap-2 mr-auto">
              <Checkbox
                id="also_payment"
                checked={alsoCreatePayment}
                onCheckedChange={(v) => setAlsoCreatePayment(v === true)}
              />
              <Label htmlFor="also_payment" className="cursor-pointer text-sm font-normal">
                Also create a draft payment
              </Label>
            </div>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!canSubmit || isPending}>
            {isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {isEdit ? 'Save' : 'Create'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
