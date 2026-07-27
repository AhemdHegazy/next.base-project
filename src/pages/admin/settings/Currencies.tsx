/**
 * Admin → Settings → Currencies
 *
 * Reference table CRUD for the currencies used by the Invoicing
 * module. Admin-only writes; admin + accountant reads via the
 * underlying gateway (the route is feature:invoicing-gated).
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
  useCurrencies,
  useCreateCurrency,
  useUpdateCurrency,
  useDeleteCurrency,
} from '@/hooks/useCurrencies';
import type { Currency } from '@/types/invoice';

interface FormState {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  is_default: boolean;
  is_active: boolean;
}

const blankForm: FormState = {
  code: '',
  name: '',
  symbol: '',
  decimals: 2,
  is_default: false,
  is_active: true,
};

export default function CurrenciesSettingsPage() {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [search, setSearch] = useState('');

  const [editing, setEditing] = useState<Currency | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(blankForm);

  const listQuery = useCurrencies({ page, per_page: perPage, search: search || undefined });
  const createMutation = useCreateCurrency();
  const updateMutation = useUpdateCurrency();
  const deleteMutation = useDeleteCurrency();

  const rows = listQuery.data?.data ?? [];
  const meta = listQuery.data?.meta;

  const openCreate = () => {
    setForm(blankForm);
    setCreating(true);
  };

  const openEdit = (row: Currency) => {
    setForm({
      code: row.code,
      name: row.name,
      symbol: row.symbol,
      decimals: row.decimals,
      is_default: row.is_default,
      is_active: row.is_active,
    });
    setEditing(row);
  };

  const submit = () => {
    const payload = {
      code: form.code.toUpperCase().trim(),
      name: form.name.trim(),
      symbol: form.symbol.trim(),
      decimals: form.decimals,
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

  return (
    <AdminLayout>
      <div className="space-y-6 p-4 md:p-6">
        <div>
          <h1 className="text-2xl font-bold">Currencies</h1>
          <p className="text-muted-foreground">
            Currencies used by invoices and bank accounts. The default currency is preselected on new invoices.
          </p>
        </div>

        <Card>
          <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle>All currencies</CardTitle>
              <CardDescription>
                ISO-4217 code, display symbol, and minor-unit precision (decimals).
              </CardDescription>
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Search code or name…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="md:w-64"
              />
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4 mr-1.5" />
                New currency
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {listQuery.isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : rows.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">No currencies yet.</p>
            ) : (
              <div className="space-y-1">
                {rows.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between rounded-md border p-3 hover:bg-muted/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="font-mono text-sm font-semibold w-12">{row.code}</div>
                      <div>
                        <div className="font-medium">{row.name}</div>
                        <div className="text-xs text-muted-foreground">
                          Symbol: {row.symbol} · {row.decimals} decimal{row.decimals === 1 ? '' : 's'}
                        </div>
                      </div>
                      {row.is_default && (
                        <Badge variant="outline" className="border-amber-500 text-amber-600 gap-1">
                          <Star className="h-3 w-3" /> Default
                        </Badge>
                      )}
                      {!row.is_active && <Badge variant="secondary">Inactive</Badge>}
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
                  itemLabel={{ singular: 'currency', plural: 'currencies' }}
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
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing ? 'Edit currency' : 'New currency'}</DialogTitle>
              <DialogDescription>
                ISO-4217 currency code (3 letters) plus the display symbol and decimals.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="cur_code">Code</Label>
                  <Input
                    id="cur_code"
                    value={form.code}
                    maxLength={3}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="EGP"
                    className="uppercase font-mono"
                  />
                </div>
                <div>
                  <Label htmlFor="cur_symbol">Symbol</Label>
                  <Input
                    id="cur_symbol"
                    value={form.symbol}
                    maxLength={8}
                    onChange={(e) => setForm({ ...form, symbol: e.target.value })}
                    placeholder="$"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="cur_name">Name</Label>
                <Input
                  id="cur_name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Egyptian Pound"
                />
              </div>
              <div>
                <Label htmlFor="cur_decimals">Decimals</Label>
                <Input
                  id="cur_decimals"
                  type="number"
                  min={0}
                  max={4}
                  value={form.decimals}
                  onChange={(e) => setForm({ ...form, decimals: Number(e.target.value) || 0 })}
                />
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="cur_default"
                  checked={form.is_default}
                  onCheckedChange={(v) => setForm({ ...form, is_default: v === true })}
                />
                <Label htmlFor="cur_default" className="cursor-pointer">
                  Mark as default
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="cur_active"
                  checked={form.is_active}
                  onCheckedChange={(v) => setForm({ ...form, is_active: v === true })}
                />
                <Label htmlFor="cur_active" className="cursor-pointer">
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
              <Button onClick={submit} disabled={isPending || !form.code || !form.name || !form.symbol}>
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
              <AlertDialogTitle>Delete currency?</AlertDialogTitle>
              <AlertDialogDescription>
                If this currency is referenced by an invoice or bank account, the request will be rejected.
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
