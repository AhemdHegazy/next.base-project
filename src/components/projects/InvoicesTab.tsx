/**
 * InvoicesTab — project-detail Invoices tab (admin + accountant).
 *
 * Lists invoices for the project, lets admin/accountant create/edit
 * draft invoices, download/email the PDF, and transition status
 * (Mark Sent / Mark Paid / Mark Cancelled). Admins can delete an
 * invoice in any status.
 */

import { useState } from 'react';
import { format } from 'date-fns';
import {
  Plus,
  Loader2,
  Pencil,
  Trash2,
  Download,
  Mail,
  FileText,
  CheckCircle2,
  XCircle,
  Send,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import { toast } from '@/hooks/use-toast';
import {
  useProjectInvoices,
  useDeleteInvoice,
  useMarkInvoiceSent,
  useMarkInvoicePaid,
  useMarkInvoiceCancelled,
} from '@/hooks/useProjectInvoices';
import { invoicesGateway } from '@/services/invoicesGateway';
import { InvoiceFormDialog } from '@/components/projects/InvoiceFormDialog';
import { InvoiceEmailDialog } from '@/components/projects/InvoiceEmailDialog';
import { useAuth } from '@/contexts/AuthContext';
import type { Invoice, InvoiceStatus, TaxTreatment } from '@/types/invoice';

interface InvoicesTabProps {
  projectId: string;
  projectName: string;
  projectClientId: string | null;
  projectClientName: string | null;
  contactPersonEmail?: string | null;
}

const STATUS_BADGE: Record<InvoiceStatus, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'bg-slate-200 text-slate-800 hover:bg-slate-200' },
  sent: { label: 'Sent', className: 'bg-blue-100 text-blue-800 hover:bg-blue-100' },
  paid: { label: 'Paid', className: 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100' },
  cancelled: { label: 'Cancelled', className: 'bg-rose-100 text-rose-800 hover:bg-rose-100' },
};

const TAX_BADGE: Record<TaxTreatment, { label: string; className: string }> = {
  not_taxable: { label: 'Not taxable', className: 'bg-slate-100 text-slate-700' },
  taxable_no_vat: { label: 'Taxable, no VAT', className: 'bg-amber-100 text-amber-800' },
  taxable_with_vat: { label: 'VAT', className: 'bg-violet-100 text-violet-800' },
};

function formatTotal(invoice: Invoice): string {
  const decimals = invoice.currency?.decimals ?? 2;
  const factor = 10 ** decimals;
  const major = invoice.total_minor_units / factor;
  return `${invoice.currency?.code ?? ''} ${major.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function InvoicesTab({
  projectId,
  projectName,
  projectClientId,
  projectClientName,
  contactPersonEmail,
}: InvoicesTabProps) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [taxFilter, setTaxFilter] = useState<TaxTreatment | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<InvoiceStatus | 'all'>('all');
  const [fromDate, setFromDate] = useState<Date | null>(null);
  const [toDate, setToDate] = useState<Date | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [emailing, setEmailing] = useState<Invoice | null>(null);
  const [deleting, setDeleting] = useState<Invoice | null>(null);
  const { user } = useAuth();
  const canDelete = user?.role === 'admin';
  const [confirmTransition, setConfirmTransition] = useState<{
    invoice: Invoice;
    kind: 'sent' | 'paid' | 'cancelled';
  } | null>(null);

  const listQuery = useProjectInvoices(projectId, {
    page,
    per_page: perPage,
    tax_treatment: taxFilter === 'all' ? undefined : taxFilter,
    status: statusFilter === 'all' ? undefined : statusFilter,
    from: fromDate ? format(fromDate, 'yyyy-MM-dd') : undefined,
    to: toDate ? format(toDate, 'yyyy-MM-dd') : undefined,
  });

  const hasActiveFilters =
    taxFilter !== 'all' || statusFilter !== 'all' || fromDate !== null || toDate !== null;

  const resetFilters = () => {
    setTaxFilter('all');
    setStatusFilter('all');
    setFromDate(null);
    setToDate(null);
    setPage(1);
  };

  const onFilterChange = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(1);
  };
  const deleteMutation = useDeleteInvoice();
  const markSent = useMarkInvoiceSent();
  const markPaid = useMarkInvoicePaid();
  const markCancelled = useMarkInvoiceCancelled();

  const invoices = listQuery.data?.data ?? [];
  const meta = listQuery.data?.meta;

  const downloadPdf = (inv: Invoice) => invoicesGateway.downloadPdf(projectId, inv.id);
  const openPdf = (inv: Invoice) => invoicesGateway.openPdf(projectId, inv.id);

  const runTransition = () => {
    if (!confirmTransition) return;
    const { invoice, kind } = confirmTransition;
    const handlers = {
      sent: markSent,
      paid: markPaid,
      cancelled: markCancelled,
    } as const;
    const mutation = handlers[kind];
    mutation.mutate(
      { projectId, invoiceId: invoice.id },
      { onSuccess: () => setConfirmTransition(null) },
    );
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">
              Invoices
              {meta && (
                <span className="text-xs font-normal text-muted-foreground ml-2">({meta.total ?? 0})</span>
              )}
            </CardTitle>
            <Button
              onClick={() => setShowCreate(true)}
              disabled={!projectClientId}
              title={!projectClientId ? 'Project has no client linked yet' : undefined}
            >
              <Plus className="h-4 w-4 mr-2" />
              New Invoice
            </Button>
          </div>

          {/* Filter row */}
          <div className="flex flex-col md:flex-row md:items-end gap-3">
            <div className="space-y-1 flex-1 md:flex-none md:w-44">
              <Label className="text-xs text-muted-foreground">Tax treatment</Label>
              <Select
                value={taxFilter}
                onValueChange={onFilterChange<TaxTreatment | 'all'>(setTaxFilter)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="not_taxable">Not Taxable</SelectItem>
                  <SelectItem value="taxable_no_vat">Taxable, no VAT</SelectItem>
                  <SelectItem value="taxable_with_vat">Taxable + VAT</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 flex-1 md:flex-none md:w-36">
              <Label className="text-xs text-muted-foreground">Status</Label>
              <Select
                value={statusFilter}
                onValueChange={onFilterChange<InvoiceStatus | 'all'>(setStatusFilter)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="sent">Sent</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 flex-1">
              <Label className="text-xs text-muted-foreground">From</Label>
              <DatePickerInput
                value={fromDate}
                onChange={(d) => {
                  setFromDate(d ?? null);
                  setPage(1);
                }}
                placeholder="Start date"
                maxDate={toDate ?? undefined}
              />
            </div>
            <div className="space-y-1 flex-1">
              <Label className="text-xs text-muted-foreground">To</Label>
              <DatePickerInput
                value={toDate}
                onChange={(d) => {
                  setToDate(d ?? null);
                  setPage(1);
                }}
                placeholder="End date"
                minDate={fromDate ?? undefined}
              />
            </div>
            {hasActiveFilters && (
              <Button variant="outline" onClick={resetFilters}>
                <X className="h-4 w-4 mr-1.5" />
                Clear
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {listQuery.isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : invoices.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="h-10 w-10 mx-auto mb-2 opacity-50" />
              <p className="text-sm">
                {hasActiveFilters ? 'No invoices match the current filters.' : 'No invoices yet.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {invoices.map((inv) => {
                const badge = STATUS_BADGE[inv.status];
                const taxBadge = TAX_BADGE[inv.tax_treatment];
                return (
                  <div
                    key={inv.id}
                    className="flex flex-col md:flex-row md:items-center justify-between p-3 rounded-lg border hover:bg-muted/50 gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium font-mono">{inv.invoice_number}</p>
                        <Badge className={badge.className} variant="secondary">{badge.label}</Badge>
                        <Badge className={taxBadge.className} variant="secondary">
                          {inv.tax_treatment === 'taxable_with_vat'
                            ? `VAT ${inv.vat_percent}%`
                            : taxBadge.label}
                        </Badge>
                        <span className="text-sm text-muted-foreground">·</span>
                        <span className="text-sm">{inv.subject}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {inv.invoice_date}
                        {inv.client?.name && ` · ${inv.client.name}`}
                        {inv.created_by && ` · ${inv.created_by.name}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold tabular-nums">{formatTotal(inv)}</span>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Open PDF"
                          onClick={() => openPdf(inv)}
                        >
                          <FileText className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Download PDF"
                          onClick={() => downloadPdf(inv)}
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Email invoice"
                          onClick={() => setEmailing(inv)}
                        >
                          <Mail className="h-4 w-4" />
                        </Button>
                        {canDelete && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            title="Delete invoice"
                            onClick={() => setDeleting(inv)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                        {inv.status === 'draft' && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Mark as sent"
                              onClick={() =>
                                setConfirmTransition({ invoice: inv, kind: 'sent' })
                              }
                            >
                              <Send className="h-4 w-4 text-blue-600" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Edit"
                              onClick={() => setEditing(inv)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                        {(inv.status === 'draft' || inv.status === 'sent') && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-emerald-600"
                            title="Mark as paid"
                            onClick={() =>
                              setConfirmTransition({ invoice: inv, kind: 'paid' })
                            }
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </Button>
                        )}
                        {(inv.status === 'draft' || inv.status === 'sent') && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-rose-600"
                            title="Cancel invoice"
                            onClick={() =>
                              setConfirmTransition({ invoice: inv, kind: 'cancelled' })
                            }
                          >
                            <XCircle className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {meta && (meta.total ?? 0) > 0 && (
            <div className="mt-4">
              <DataTablePagination
                page={page}
                perPage={perPage}
                total={meta.total}
                totalPages={meta.last_page}
                onPageChange={setPage}
                onPerPageChange={(size) => {
                  setPerPage(size);
                  setPage(1);
                }}
                disabled={listQuery.isFetching}
                itemLabel={{ singular: 'invoice', plural: 'invoices' }}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <InvoiceFormDialog
        open={showCreate || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setShowCreate(false);
            setEditing(null);
          }
        }}
        projectId={projectId}
        projectName={projectName}
        projectClientId={projectClientId}
        projectClientName={projectClientName}
        invoice={editing}
      />

      {emailing && (
        <InvoiceEmailDialog
          open={emailing !== null}
          onOpenChange={(open) => !open && setEmailing(null)}
          projectId={projectId}
          projectName={projectName}
          invoice={emailing}
          contactPersonEmail={contactPersonEmail}
        />
      )}

      <AlertDialog
        open={!!deleting}
        dismissible={!deleteMutation.isPending}
        onOpenChange={(o) => !o && !deleteMutation.isPending && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleting
                ? `Delete invoice ${deleting.invoice_number}?`
                : 'Delete invoice?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes the invoice from the project. Linked payments stay
              but will no longer be tied to this invoice. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (!deleting) return;
                deleteMutation.mutate(
                  { projectId, invoiceId: deleting.id },
                  { onSuccess: () => setDeleting(null) },
                );
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!confirmTransition}
        onOpenChange={(o) => !o && setConfirmTransition(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmTransition?.kind === 'sent' && 'Mark invoice as sent?'}
              {confirmTransition?.kind === 'paid' && 'Mark invoice as paid?'}
              {confirmTransition?.kind === 'cancelled' && 'Cancel invoice?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmTransition?.kind === 'sent' &&
                'This will record the time the invoice was issued. You can still mark it as paid later.'}
              {confirmTransition?.kind === 'paid' &&
                'This records the payment time. Note: this does not create a Project Payment row — paid status here is independent of the Payments ledger.'}
              {confirmTransition?.kind === 'cancelled' &&
                'A cancelled invoice cannot be edited again. The PDF stays available for record-keeping.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={runTransition}>
              {(markSent.isPending || markPaid.isPending || markCancelled.isPending) && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
