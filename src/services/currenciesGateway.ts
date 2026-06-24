import {
  laravelDelete,
  laravelGet,
  laravelGetPaginated,
  laravelPatch,
  laravelPost,
  type LaravelPaginated,
} from '@/integrations/laravel/client';
import type { Currency } from '@/types/invoice';

export interface CurrencyPayload {
  code: string;
  name: string;
  symbol: string;
  decimals?: number;
  is_default?: boolean;
  is_active?: boolean;
}

export const currenciesGateway = {
  list(params: { search?: string; is_active?: boolean; per_page?: number; page?: number } = {}): Promise<LaravelPaginated<Currency>> {
    return laravelGetPaginated<Currency>(
      '/currencies',
      params as Record<string, string | number | boolean | undefined | null>,
    );
  },
  get(id: string): Promise<Currency> {
    return laravelGet<Currency>(`/currencies/${id}`);
  },
  create(payload: CurrencyPayload): Promise<Currency> {
    return laravelPost<Currency>('/currencies', payload);
  },
  update(id: string, payload: Partial<CurrencyPayload>): Promise<Currency> {
    return laravelPatch<Currency>(`/currencies/${id}`, payload);
  },
  delete(id: string): Promise<void> {
    return laravelDelete(`/currencies/${id}`).then(() => undefined);
  },
};
