/**
 * Admin → Settings → Bank Accounts
 *
 * CRUD for the bank accounts admins/accountants can pick on an
 * invoice. Backed by `feature:invoicing` middleware on the API side.
 */

import { useState } from 'react';
import { Loader2, Plus, Pencil, Trash2, Star } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import {
  useBankAccounts,
  useCreateBankAccount,
  useUpdateBankAccount,
  useDeleteBankAccount,
} from '@/hooks/useBankAccounts';
import { useActiveCurrencies } from '@/hooks/useCurrencies';
import type { BankAccount } from '@/types/invoice';

interface FormState {
  account_name: string;
  bank_name: string;
  branch: string;
  account_number: string;
  iban: string;
  swift_bic: string;
  extra_info: string;
  currency_id: string;
  is_default: boolean;
  is_active: boolean;
}

const blankForm: FormState = {
  account_name: '',
  bank_name: '',
  branch: '',
  account_number: '',
  iban: '',
  swift_bic: '',
  extra_info: '',
  currency_id: '',
  is_default: false,
  is_active: true,
};

export default function BankAccountsSettingsPage() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [search, setSearch] = useState('');

  const [editing, setEditing] = useState<BankAccount | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(blankForm);

  const listQuery = useBankAccounts({ page, per_page: perPage, search: search || undefined });
  const currenciesQuery = useActiveCurrencies();
  const createMutation = useCreateBankAccount();
  const updateMutation = useUpdateBankAccount();
  const deleteMutation = useDeleteBankAccount();

  const rows = listQuery.data?.data ?? [];
  const meta = listQuery.data?.meta;
  const currencies = currenciesQuery.data?.data ?? [];

  const openCreate = () => {
    const defaultCurrency = currencies.find((c) => c.is_default) ?? currencies[0];
    setForm({ ...blankForm, currency_id: defaultCurrency?.id ?? '' });
    setCreating(true);
  };

  const openEdit = (row: BankAccount) => {
    setForm({
      account_name: row.account_name,
      bank_name: row.bank_name,
      branch: row.branch ?? '',
      account_number: row.account_number,
      iban: row.iban ?? '',
      swift_bic: row.swift_bic ?? '',
      extra_info: row.extra_info ?? '',
      currency_id: row.currency_id,
      is_default: row.is_default,
      is_active: row.is_active,
    });
    setEditing(row);
  };

  const submit = () => {
    const payload = {
      account_name: form.account_name.trim(),
      bank_name: form.bank_name.trim(),
      branch: form.branch.trim() || null,
      account_number: form.account_number.trim(),
      iban: form.iban.trim() || null,
      swift_bic: form.swift_bic.trim() || null,
      extra_info: form.extra_info.trim() || null,
      currency_id: form.currency_id,
      is_default: form.is_default,
      is_active: form.is_active,
    };
    if (editing) {
      updateMutation.mutate(
        { id: editing.id, payload },
        { onSuccess: () => setEditing(null) },
      );
    } else {
      createMutation.mutate(payload, { onSuccess: () => setCreating(false) });
    }
  };

  const isDialogOpen = creating || editing !== null;
  const isPending = createMutation.isPending || updateMutation.isPending;
  const canSubmit = form.account_name && form.bank_name && form.account_number && form.currency_id;

  return (
    <AdminLayout>
      <div className="space-y-6 p-4 md:p-6">
        <div>
          <h1 className="text-2xl font-bold">Bank Accounts</h1>
          <p className="text-muted-foreground">
            Bank account details printed on invoice PDFs. The default account is preselected on new invoices.
          </p>
        </div>

        <Card>
          <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle>All bank accounts</CardTitle>
              <CardDescription>One row per banking endpoint Rigid receives payments at.</CardDescription>
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Search account, bank or IBAN…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="md:w-72"
              />
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4 mr-1.5" />
                New account
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {listQuery.isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : rows.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">No bank accounts yet.</p>
            ) : (
              <div className="space-y-1">
                {rows.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between rounded-md border p-3 hover:bg-muted/40"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <div className="font-medium">{row.account_name}</div>
                        {row.is_default && (
                          <Badge variant="outline" className="border-amber-500 text-amber-600 gap-1">
                            <Star className="h-3 w-3" /> Default
                          </Badge>
                        )}
                        {!row.is_active && <Badge variant="secondary">Inactive</Badge>}
                        {row.currency && (
                          <Badge variant="secondary" className="font-mono">{row.currency.code}</Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {row.bank_name}
                        {row.branch && ` · ${row.branch}`}
                        {' · '}
                        Acc {row.account_number}
                        {row.iban && ` · IBAN ${row.iban}`}
                        {row.swift_bic && ` · ${row.swift_bic}`}
                        {row.extra_info && ` · ${row.extra_info}`}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(row)} title="Edit">
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setDeleteId(row.id)}
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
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
                  itemLabel={{ singular: 'bank account', plural: 'bank accounts' }}
                />
              </div>
            )}
          </CardContent>
        </Card>

        <Dialog
          open={isDialogOpen}
          onOpenChange={(open) => {
            if (!open) {
              setCreating(false);
              setEditing(null);
            }
          }}
        >
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{editing ? 'Edit bank account' : 'New bank account'}</DialogTitle>
              <DialogDescription>
                These details print on the invoice PDF in the Bank Details block.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div>
                <Label htmlFor="ba_account_name">Account name</Label>
                <Input
                  id="ba_account_name"
                  value={form.account_name}
                  onChange={(e) => setForm({ ...form, account_name: e.target.value })}
                  placeholder="Rigid Engineering Consultants"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="ba_bank_name">Bank name</Label>
                  <Input
                    id="ba_bank_name"
                    value={form.bank_name}
                    onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                    placeholder="Al Baraka Bank Egypt"
                  />
                </div>
                <div>
                  <Label htmlFor="ba_branch">Branch</Label>
                  <Input
                    id="ba_branch"
                    value={form.branch}
                    onChange={(e) => setForm({ ...form, branch: e.target.value })}
                    placeholder="Ahmed Orabi Branch"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="ba_account_number">Account number</Label>
                <Input
                  id="ba_account_number"
                  value={form.account_number}
                  onChange={(e) => setForm({ ...form, account_number: e.target.value })}
                  placeholder="8250211802086143001"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="ba_iban">IBAN</Label>
                  <Input
                    id="ba_iban"
                    value={form.iban}
                    onChange={(e) => setForm({ ...form, iban: e.target.value })}
                    placeholder="EG52..."
                  />
                </div>
                <div>
                  <Label htmlFor="ba_swift">SWIFT/BIC</Label>
                  <Input
                    id="ba_swift"
                    value={form.swift_bic}
                    onChange={(e) => setForm({ ...form, swift_bic: e.target.value })}
                    placeholder="ABRKEGCAORA"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="ba_extra_info">Extra info</Label>
                <Input
                  id="ba_extra_info"
                  value={form.extra_info}
                  onChange={(e) => setForm({ ...form, extra_info: e.target.value })}
                  placeholder="e.g. For foreign transfers only"
                />
              </div>
              <div>
                <Label htmlFor="ba_currency">Currency</Label>
                <Select
                  value={form.currency_id}
                  onValueChange={(v) => setForm({ ...form, currency_id: v })}
                >
                  <SelectTrigger id="ba_currency">
                    <SelectValue placeholder="Select currency" />
                  </SelectTrigger>
                  <SelectContent>
                    {currencies.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="ba_default"
                  checked={form.is_default}
                  onCheckedChange={(v) => setForm({ ...form, is_default: v === true })}
                />
                <Label htmlFor="ba_default" className="cursor-pointer">
                  Mark as default
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="ba_active"
                  checked={form.is_active}
                  onCheckedChange={(v) => setForm({ ...form, is_active: v === true })}
                />
                <Label htmlFor="ba_active" className="cursor-pointer">
                  Active
                </Label>
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setCreating(false);
                  setEditing(null);
                }}
              >
                Cancel
              </Button>
              <Button onClick={submit} disabled={isPending || !canSubmit}>
                {isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {editing ? 'Save' : 'Create'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog
          open={!!deleteId}
          dismissible={!deleteMutation.isPending}
          onOpenChange={(o) => !o && setDeleteId(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete bank account?</AlertDialogTitle>
              <AlertDialogDescription>
                If this account is referenced by an invoice, the request will be rejected.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (deleteId) {
                    deleteMutation.mutate(deleteId, { onSuccess: () => setDeleteId(null) });
                  }
                }}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleteMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}
