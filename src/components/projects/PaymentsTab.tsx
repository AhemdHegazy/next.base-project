/**
 * PaymentsTab — Shared component for project payments.
 *
 * Shows payment history, allows recording new payments linked to an
 * optional invoice, editing next payment details, and displays payment
 * progress.
 */

import { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  Receipt,
  Calendar,
  Loader2,
  Pencil,
  CheckCircle2,
  FileText,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';
import {
  useProjectPayments,
  useRecordPayment,
  useUpdatePayment,
  useMarkPaymentCollected,
  useDeletePayment,
  useUpdateNextPayment,
} from '@/hooks/useProjectPayments';
import { useProjectFinanceSummary } from '@/hooks/useProjectFinanceSummary';
import { useProjectInvoices } from '@/hooks/useProjectInvoices';
import { formatEgp } from '@/utils/formatting';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import { CurrencyInput } from '@/components/common/CurrencyInput';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import { format } from 'date-fns';
import type { ProjectPayment } from '@/services/projectPaymentsGateway';

interface PaymentsTabProps {
  projectId: string;
  contractPricePiasters: number | null;
  nextPaymentDate?: string | null;
  nextPaymentValuePiasters?: number | null;
}

export function PaymentsTab({
  projectId,
  contractPricePiasters,
  nextPaymentDate,
  nextPaymentValuePiasters,
}: PaymentsTabProps) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showEditNextPayment, setShowEditNextPayment] = useState(false);
  const [editingPayment, setEditingPayment] = useState<ProjectPayment | null>(null);
  const [collectingPayment, setCollectingPayment] = useState<ProjectPayment | null>(null);
  const [deletePaymentId, setDeletePaymentId] = useState<string | null>(null);

  // Add-payment form
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('none');
  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState<Date>(new Date());
  const [collected, setCollected] = useState(true);
  const [note, setNote] = useState('');

  // Edit-payment form
  const [editAmount, setEditAmount] = useState('');
  const [editPaidOn, setEditPaidOn] = useState<Date>(new Date());
  const [editCollected, setEditCollected] = useState(true);
  const [editNote, setEditNote] = useState('');

  // Next payment form
  const [nextDate, setNextDate] = useState<Date | null>(
    nextPaymentDate ? new Date(nextPaymentDate) : null,
  );
  const [nextValue, setNextValue] = useState(nextPaymentValuePiasters?.toString() ?? '');

  const paymentsQuery = useProjectPayments(projectId, { page, per_page: perPage });
  const financeQuery = useProjectFinanceSummary(projectId);
  // Load all invoices for the selector (capped at 100 — projects don't have thousands of invoices).
  const invoicesQuery = useProjectInvoices(projectId, { per_page: 100 });
  const recordMutation = useRecordPayment();
  const updateMutation = useUpdatePayment();
  const collectMutation = useMarkPaymentCollected();
  const deleteMutation = useDeletePayment();
  const updateNextPaymentMutation = useUpdateNextPayment();

  const payments = paymentsQuery.data?.data ?? [];
  const meta = paymentsQuery.data?.meta;
  const finance = financeQuery.data;
  const invoiceList = invoicesQuery.data?.data ?? [];

  // Available headroom = contract − (collected + drafts already committed).
  const totalCommittedPiasters =
    (finance?.total_paid_piasters ?? 0) + (finance?.total_drafted_piasters ?? 0);
  const contractCap = finance?.contract_price_piasters ?? 0;
  const availablePiasters = Math.max(0, contractCap - totalCommittedPiasters);

  const amountPiasters = amount ? Math.round(parseFloat(amount) * 100) : 0;
  const exceedsAvailable = amountPiasters > availablePiasters;

  // For edit, the row's own amount is already counted in totalCommitted.
  const editAmountPiasters = editAmount ? Math.round(parseFloat(editAmount) * 100) : 0;
  const editCap = availablePiasters + (editingPayment?.amount_piasters ?? 0);
  const editExceedsAvailable = editAmountPiasters > editCap;

  // Derive the selected invoice object for auto-fill logic.
  const selectedInvoice = invoiceList.find((inv) => inv.id === selectedInvoiceId) ?? null;
  const invoiceIsPaid = selectedInvoice?.status === 'paid';

  // Auto-fill amount + date when an invoice is selected; lock collected if paid.
  useEffect(() => {
    if (!selectedInvoice) return;
    const decimals = selectedInvoice.currency?.decimals ?? 2;
    const factor = 10 ** decimals;
    setAmount((selectedInvoice.total_minor_units / factor).toString());
    setPaidOn(new Date(selectedInvoice.invoice_date));
    if (invoiceIsPaid) setCollected(true);
  }, [selectedInvoice, invoiceIsPaid]);

  // Hydrate the edit form whenever a different row is opened.
  useEffect(() => {
    if (editingPayment) {
      setEditAmount((editingPayment.amount_piasters / 100).toString());
      setEditPaidOn(new Date(editingPayment.paid_on));
      setEditCollected(editingPayment.collected);
      setEditNote(editingPayment.note ?? '');
    }
  }, [editingPayment]);

  const resetAddForm = () => {
    setSelectedInvoiceId('none');
    setAmount('');
    setPaidOn(new Date());
    setCollected(true);
    setNote('');
  };

  const handleRecordPayment = () => {
    if (!amountPiasters || amountPiasters <= 0) {
      toast({ title: 'Please enter a valid amount', variant: 'destructive' });
      return;
    }
    if (exceedsAvailable) {
      toast({
        title: 'Amount exceeds remaining',
        description: `Maximum allowed is ${formatEgp(availablePiasters)}.`,
        variant: 'destructive',
      });
      return;
    }

    recordMutation.mutate(
      {
        projectId,
        data: {
          amount_piasters: amountPiasters,
          paid_on: format(paidOn, 'yyyy-MM-dd'),
          collected,
          note: note || null,
          invoice_id: selectedInvoiceId === 'none' ? null : selectedInvoiceId,
        },
      },
      {
        onSuccess: () => {
          setShowAddDialog(false);
          resetAddForm();
        },
      },
    );
  };

  const handleUpdatePayment = () => {
    if (!editingPayment) return;
    if (!editAmountPiasters || editAmountPiasters <= 0) {
      toast({ title: 'Please enter a valid amount', variant: 'destructive' });
      return;
    }
    if (editExceedsAvailable) {
      toast({
        title: 'Amount exceeds remaining',
        description: `Maximum allowed is ${formatEgp(editCap)}.`,
        variant: 'destructive',
      });
      return;
    }

    updateMutation.mutate(
      {
        projectId,
        paymentId: editingPayment.id,
        data: {
          amount_piasters: editAmountPiasters,
          paid_on: format(editPaidOn, 'yyyy-MM-dd'),
          collected: editCollected,
          note: editNote || null,
        },
      },
      {
        onSuccess: () => setEditingPayment(null),
      },
    );
  };

  const handleConfirmCollect = () => {
    if (!collectingPayment) return;
    collectMutation.mutate(
      { projectId, paymentId: collectingPayment.id },
      {
        onSuccess: () => setCollectingPayment(null),
      },
    );
  };

  const handleUpdateNextPayment = () => {
    const data: { next_payment_date?: string | null; next_payment_value_piasters?: number | null } = {};

    if (nextDate && nextValue) {
      data.next_payment_date = format(nextDate, 'yyyy-MM-dd');
      data.next_payment_value_piasters = Math.round(parseFloat(nextValue) * 100);
    } else {
      data.next_payment_date = null;
      data.next_payment_value_piasters = null;
    }

    updateNextPaymentMutation.mutate(
      { projectId, data },
      {
        onSuccess: () => setShowEditNextPayment(false),
      },
    );
  };

  const handleDelete = () => {
    if (!deletePaymentId) return;
    deleteMutation.mutate({ projectId, paymentId: deletePaymentId });
    setDeletePaymentId(null);
  };

  const percentPaid = finance?.percent_paid ?? 0;
  // Paid portion (filled indicator) color by progress; the track shows the
  // remaining/unpaid amount in a distinct amber tint so the two read apart.
  const progressColor =
    percentPaid >= 100 ? 'bg-green-500' : percentPaid >= 50 ? 'bg-blue-500' : 'bg-primary';
  const remainingTrack = percentPaid >= 100 ? 'bg-green-500/15' : 'bg-amber-500/25';

  return (
    <div className="space-y-6">
      {/* Progress Card */}
      <Card>
        <CardContent className="pt-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Payment Progress</p>
                <p className="text-2xl font-bold">{percentPaid}%</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-muted-foreground">Total Paid</p>
                <p className="text-xl font-semibold">{formatEgp(finance?.total_paid_piasters ?? 0)}</p>
              </div>
            </div>
            <Progress value={percentPaid} className={`h-3 ${remainingTrack}`} indicatorClassName={progressColor} />
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs">
              <span className="flex items-center gap-1.5">
                <span className={`inline-block h-2.5 w-2.5 rounded-sm ${progressColor}`} />
                Paid: {formatEgp(finance?.total_paid_piasters ?? 0)}
              </span>
              <span className="flex items-center gap-1.5">
                <span className={`inline-block h-2.5 w-2.5 rounded-sm ${remainingTrack}`} />
                Remaining: {formatEgp(finance?.remaining_piasters ?? 0)}
              </span>
            </div>
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>Contract: {formatEgp(contractPricePiasters ?? 0)}</span>
              {(finance?.total_drafted_piasters ?? 0) > 0 && (
                <span className="text-amber-600">
                  Drafts: {formatEgp(finance?.total_drafted_piasters ?? 0)}
                </span>
              )}
              <span>Remaining: {formatEgp(finance?.remaining_piasters ?? 0)}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Next Payment Card */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-base">Next Payment</CardTitle>
          <Button variant="outline" size="sm" onClick={() => setShowEditNextPayment(true)}>
            Edit
          </Button>
        </CardHeader>
        <CardContent>
          {nextPaymentDate && nextPaymentValuePiasters ? (
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <span>{nextPaymentDate}</span>
              </div>
              <div className="text-lg font-semibold">{formatEgp(nextPaymentValuePiasters)}</div>
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">No next payment scheduled.</p>
          )}
        </CardContent>
      </Card>

      {/* Payments List */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">
            Payment History ({finance?.payment_count ?? 0})
            {(finance?.draft_count ?? 0) > 0 && (
              <span className="text-xs font-normal text-muted-foreground ml-2">
                · {finance?.draft_count} draft{finance?.draft_count !== 1 ? 's' : ''}
              </span>
            )}
          </CardTitle>
          <Button onClick={() => setShowAddDialog(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Add Payment
          </Button>
        </CardHeader>
        <CardContent>
          {paymentsQuery.isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : payments.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Receipt className="h-10 w-10 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No payments recorded yet.</p>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                {payments.map((payment) => (
                  <div
                    key={payment.id}
                    className={`flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 ${
                      !payment.collected ? 'border-amber-500/40 bg-amber-500/5' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium">{formatEgp(payment.amount_piasters)}</p>
                        {!payment.collected && (
                          <Badge
                            variant="outline"
                            className="border-amber-500 text-amber-600 gap-1"
                          >
                            <FileText className="h-3 w-3" />
                            Draft Invoice
                          </Badge>
                        )}
                        {payment.invoice?.invoice_number && (
                          <Badge variant="outline" className="gap-1 text-xs">
                            <FileText className="h-3 w-3" />
                            {payment.invoice.invoice_number}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {payment.paid_on}
                        {payment.created_by && ` · ${payment.created_by.name}`}
                      </p>
                      {payment.note && (
                        <p className="text-xs text-muted-foreground mt-1">{payment.note}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      {payment.attachment && (
                        <Button
                          variant="ghost"
                          size="sm"
                          title="View receipt"
                          onClick={() => window.open(payment.attachment!.download_url, '_blank')}
                        >
                          <Receipt className="h-4 w-4" />
                        </Button>
                      )}
                      {!payment.collected && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-emerald-600 hover:text-emerald-700"
                          title="Mark as collected"
                          onClick={() => setCollectingPayment(payment)}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Edit payment"
                        onClick={() => setEditingPayment(payment)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        title="Delete payment"
                        onClick={() => setDeletePaymentId(payment.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {meta && meta.last_page > 1 && (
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
                    disabled={paymentsQuery.isFetching}
                    itemLabel={{ singular: 'payment', plural: 'payments' }}
                  />
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Add Payment Dialog */}
      <Dialog
        open={showAddDialog}
        onOpenChange={(open) => {
          if (!open) resetAddForm();
          setShowAddDialog(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
            <DialogDescription>Add a new payment to this project.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {/* Invoice selector */}
            <div className="space-y-1">
              <Label htmlFor="invoice_link">Link to invoice (optional)</Label>
              <Select
                value={selectedInvoiceId}
                onValueChange={(v) => {
                  setSelectedInvoiceId(v);
                  if (v === 'none') {
                    setAmount('');
                    setCollected(true);
                  }
                }}
              >
                <SelectTrigger id="invoice_link">
                  <SelectValue placeholder="Select an invoice…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— None —</SelectItem>
                  {invoiceList.map((inv) => {
                    const decimals = inv.currency?.decimals ?? 2;
                    const factor = 10 ** decimals;
                    const major = (inv.total_minor_units / factor).toLocaleString(undefined, {
                      minimumFractionDigits: decimals,
                      maximumFractionDigits: decimals,
                    });
                    return (
                      <SelectItem key={inv.id} value={inv.id}>
                        {inv.invoice_number} — {inv.currency?.code ?? ''} {major}
                        {inv.status === 'paid' ? ' · Paid' : ''}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="amount">Amount (EGP)</Label>
                <span className="text-xs text-muted-foreground">
                  Available: <span className="font-medium">{formatEgp(availablePiasters)}</span>
                </span>
              </div>
              <CurrencyInput
                id="amount"
                value={amount}
                onChange={setAmount}
                placeholder="0.00"
                aria-invalid={exceedsAvailable || undefined}
                className={
                  exceedsAvailable ? 'border-destructive focus-visible:ring-destructive' : ''
                }
              />
              {exceedsAvailable && (
                <p className="text-xs text-destructive">
                  Amount exceeds the remaining contract balance ({formatEgp(availablePiasters)}).
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="paid_on">Payment Date</Label>
              <DatePickerInput
                value={paidOn}
                onChange={(d) => d && setPaidOn(d)}
                placeholder="Pick a date"
              />
            </div>
            <div className="flex items-start gap-2 rounded-md border p-3">
              <Checkbox
                id="collected"
                checked={collected}
                onCheckedChange={(v) => setCollected(v === true)}
                disabled={invoiceIsPaid}
                className="mt-0.5"
              />
              <div className="space-y-0.5">
                <Label htmlFor="collected" className="cursor-pointer">
                  Collected
                </Label>
                <p className="text-xs text-muted-foreground">
                  {invoiceIsPaid
                    ? 'Invoice is already paid — payment will be marked collected.'
                    : 'Uncheck to save as a draft invoice — it won\'t count toward Total Paid or progress until you mark it collected.'}
                </p>
              </div>
            </div>
            <div>
              <Label htmlFor="note">Note (optional)</Label>
              <Input
                id="note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g., First installment"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowAddDialog(false); resetAddForm(); }}>
              Cancel
            </Button>
            <Button
              onClick={handleRecordPayment}
              disabled={!amount || exceedsAvailable || recordMutation.isPending}
            >
              {recordMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {collected ? 'Record Payment' : 'Save Draft'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Payment Dialog */}
      <Dialog open={!!editingPayment} onOpenChange={(open) => !open && setEditingPayment(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Payment</DialogTitle>
            <DialogDescription>Update this payment's details.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="edit_amount">Amount (EGP)</Label>
                <span className="text-xs text-muted-foreground">
                  Cap: <span className="font-medium">{formatEgp(editCap)}</span>
                </span>
              </div>
              <CurrencyInput
                id="edit_amount"
                value={editAmount}
                onChange={setEditAmount}
                placeholder="0.00"
                aria-invalid={editExceedsAvailable || undefined}
                className={
                  editExceedsAvailable ? 'border-destructive focus-visible:ring-destructive' : ''
                }
              />
              {editExceedsAvailable && (
                <p className="text-xs text-destructive">
                  Amount exceeds the remaining contract balance ({formatEgp(editCap)}).
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit_paid_on">Payment Date</Label>
              <DatePickerInput
                value={editPaidOn}
                onChange={(d) => d && setEditPaidOn(d)}
                placeholder="Pick a date"
              />
            </div>
            <div className="flex items-start gap-2 rounded-md border p-3">
              <Checkbox
                id="edit_collected"
                checked={editCollected}
                onCheckedChange={(v) => setEditCollected(v === true)}
                className="mt-0.5"
              />
              <div className="space-y-0.5">
                <Label htmlFor="edit_collected" className="cursor-pointer">
                  Collected
                </Label>
                <p className="text-xs text-muted-foreground">
                  Uncheck to keep this entry as a draft invoice.
                </p>
              </div>
            </div>
            <div>
              <Label htmlFor="edit_note">Note (optional)</Label>
              <Input
                id="edit_note"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder="e.g., First installment"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingPayment(null)}>
              Cancel
            </Button>
            <Button
              onClick={handleUpdatePayment}
              disabled={!editAmount || editExceedsAvailable || updateMutation.isPending}
            >
              {updateMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Next Payment Dialog */}
      <Dialog open={showEditNextPayment} onOpenChange={setShowEditNextPayment}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Next Payment</DialogTitle>
            <DialogDescription>Set or clear the next scheduled payment.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="next_date">Due Date</Label>
              <DatePickerInput
                value={nextDate}
                onChange={(d) => setNextDate(d ?? null)}
                placeholder="Pick a date"
                minDate={new Date()}
              />
            </div>
            <div>
              <Label htmlFor="next_value">Amount (EGP)</Label>
              <CurrencyInput
                id="next_value"
                value={nextValue}
                onChange={setNextValue}
                placeholder="0.00"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Leave both fields empty to clear the next payment.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditNextPayment(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleUpdateNextPayment}
              disabled={updateNextPaymentMutation.isPending}
            >
              {updateNextPaymentMutation.isPending && (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              )}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Mark Collected Confirmation */}
      <AlertDialog
        open={!!collectingPayment}
        onOpenChange={(open) => !open && setCollectingPayment(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark payment as collected?</AlertDialogTitle>
            <AlertDialogDescription>
              {collectingPayment && (
                <>
                  This will move{' '}
                  <strong>{formatEgp(collectingPayment.amount_piasters)}</strong> out
                  of drafts and into Total Paid. The payment progress will update.
                  {collectingPayment.invoice_id && ' The linked invoice will be marked as Paid.'}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={collectMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmCollect}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {collectMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Mark Collected
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deletePaymentId}
        dismissible={!deleteMutation.isPending}
        onOpenChange={() => setDeletePaymentId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Payment</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this payment record. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
