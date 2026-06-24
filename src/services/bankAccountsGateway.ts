import {
  laravelDelete,
  laravelGet,
  laravelGetPaginated,
  laravelPatch,
  laravelPost,
  type LaravelPaginated,
} from '@/integrations/laravel/client';
import type { BankAccount } from '@/types/invoice';

export interface BankAccountPayload {
  account_name: string;
  bank_name: string;
  branch?: string | null;
  account_number: string;
  iban?: string | null;
  swift_bic?: string | null;
  currency_id: string;
  is_default?: boolean;
  is_active?: boolean;
}

export const bankAccountsGateway = {
  list(params: { search?: string; is_active?: boolean; currency_id?: string; per_page?: number; page?: number } = {}): Promise<LaravelPaginated<BankAccount>> {
    return laravelGetPaginated<BankAccount>(
      '/bank-accounts',
      params as Record<string, string | number | boolean | undefined | null>,
    );
  },
  get(id: string): Promise<BankAccount> {
    return laravelGet<BankAccount>(`/bank-accounts/${id}`);
  },
  create(payload: BankAccountPayload): Promise<BankAccount> {
    return laravelPost<BankAccount>('/bank-accounts', payload);
  },
  update(id: string, payload: Partial<BankAccountPayload>): Promise<BankAccount> {
    return laravelPatch<BankAccount>(`/bank-accounts/${id}`, payload);
  },
  delete(id: string): Promise<void> {
    return laravelDelete(`/bank-accounts/${id}`).then(() => undefined);
  },
};
