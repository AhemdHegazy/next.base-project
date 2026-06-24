<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Currency\StoreCurrencyRequest;
use App\Http\Requests\Currency\UpdateCurrencyRequest;
use App\Http\Resources\CurrencyResource;
use App\Models\Currency;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Currency reference table CRUD — admin writes, admin + accountant read.
 * Mirrors the ProjectKindController shape.
 *
 * Enforces a single default currency: setting `is_default = true` on
 * one row clears the flag on all others inside the same transaction.
 */
class CurrencyController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Currency::class);

        if (! Schema::hasTable('currencies')) {
            return $this->paginated(
                new LengthAwarePaginator([], 0, 25, 1),
                CurrencyResource::class,
            );
        }

        $query = Currency::query();

        $query->when(
            $request->input('search'),
            function ($q, string $term): void {
                $needle = '%' . trim($term) . '%';
                $q->where(function ($inner) use ($needle): void {
                    $inner->where('code', 'like', $needle)
                        ->orWhere('name', 'like', $needle);
                });
            },
        );

        $query->when(
            $request->has('is_active'),
            fn ($q) => $q->where('is_active', $request->boolean('is_active')),
        );

        $query->orderByDesc('is_default')->orderBy('code');

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        return $this->paginated($query->paginate($perPage), CurrencyResource::class);
    }

    public function store(StoreCurrencyRequest $request): JsonResponse
    {
        $currency = DB::transaction(function () use ($request) {
            $data = $request->validated();

            if (! empty($data['is_default'])) {
                Currency::query()->where('is_default', true)->update(['is_default' => false]);
            }

            return Currency::create($data)->fresh();
        });

        return $this->created(
            data: new CurrencyResource($currency),
            message: 'Currency created successfully.',
        );
    }

    public function show(Currency $currency): JsonResponse
    {
        $this->authorize('view', $currency);

        return $this->success(data: new CurrencyResource($currency));
    }

    public function update(UpdateCurrencyRequest $request, Currency $currency): JsonResponse
    {
        $currency = DB::transaction(function () use ($request, $currency) {
            $data = $request->validated();

            if (! empty($data['is_default'])) {
                Currency::query()->where('id', '!=', $currency->id)
                    ->where('is_default', true)
                    ->update(['is_default' => false]);
            }

            $currency->update($data);

            return $currency->fresh();
        });

        return $this->success(
            data: new CurrencyResource($currency),
            message: 'Currency updated successfully.',
        );
    }

    public function destroy(Currency $currency): JsonResponse
    {
        $this->authorize('delete', $currency);

        // Best-effort referential check: a currency in use by a bank
        // account or invoice should not be deletable. Falls back to the
        // raw delete if the related tables don't exist yet (during
        // partial migrations).
        if (Schema::hasTable('invoices') && DB::table('invoices')->where('currency_id', $currency->id)->exists()) {
            return $this->error(
                code: 'CURRENCY_IN_USE',
                message: 'This currency is used by one or more invoices.',
                status: 409,
            );
        }
        if (Schema::hasTable('bank_accounts') && DB::table('bank_accounts')->where('currency_id', $currency->id)->exists()) {
            return $this->error(
                code: 'CURRENCY_IN_USE',
                message: 'This currency is used by one or more bank accounts.',
                status: 409,
            );
        }

        $currency->delete();

        return $this->success(
            data: null,
            message: 'Currency deleted successfully.',
        );
    }
}
