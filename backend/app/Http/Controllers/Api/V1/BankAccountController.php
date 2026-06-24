<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\BankAccount\StoreBankAccountRequest;
use App\Http\Requests\BankAccount\UpdateBankAccountRequest;
use App\Http\Resources\BankAccountResource;
use App\Models\BankAccount;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Bank Accounts CRUD — admin + accountant manage. Mirrors the
 * ProjectKindController shape with a single-default invariant
 * enforced inside `store/update` transactions.
 */
class BankAccountController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', BankAccount::class);

        if (! Schema::hasTable('bank_accounts')) {
            return $this->paginated(
                new LengthAwarePaginator([], 0, 25, 1),
                BankAccountResource::class,
            );
        }

        $query = BankAccount::query()->with('currency');

        $query->when(
            $request->input('search'),
            function ($q, string $term): void {
                $needle = '%' . trim($term) . '%';
                $q->where(function ($inner) use ($needle): void {
                    $inner->where('account_name', 'like', $needle)
                        ->orWhere('bank_name', 'like', $needle)
                        ->orWhere('account_number', 'like', $needle)
                        ->orWhere('iban', 'like', $needle);
                });
            },
        );

        $query->when(
            $request->has('is_active'),
            fn ($q) => $q->where('is_active', $request->boolean('is_active')),
        );

        $query->when(
            $request->input('currency_id'),
            fn ($q, string $id) => $q->where('currency_id', $id),
        );

        $query->orderByDesc('is_default')->orderBy('bank_name');

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        return $this->paginated($query->paginate($perPage), BankAccountResource::class);
    }

    public function store(StoreBankAccountRequest $request): JsonResponse
    {
        $account = DB::transaction(function () use ($request) {
            $data = $request->validated();

            if (! empty($data['is_default'])) {
                BankAccount::query()->where('is_default', true)->update(['is_default' => false]);
            }

            return BankAccount::create($data)->load('currency');
        });

        return $this->created(
            data: new BankAccountResource($account),
            message: 'Bank account created successfully.',
        );
    }

    public function show(BankAccount $bankAccount): JsonResponse
    {
        $this->authorize('view', $bankAccount);

        return $this->success(data: new BankAccountResource($bankAccount->load('currency')));
    }

    public function update(UpdateBankAccountRequest $request, BankAccount $bankAccount): JsonResponse
    {
        $bankAccount = DB::transaction(function () use ($request, $bankAccount) {
            $data = $request->validated();

            if (! empty($data['is_default'])) {
                BankAccount::query()
                    ->where('id', '!=', $bankAccount->id)
                    ->where('is_default', true)
                    ->update(['is_default' => false]);
            }

            $bankAccount->update($data);

            return $bankAccount->fresh('currency');
        });

        return $this->success(
            data: new BankAccountResource($bankAccount),
            message: 'Bank account updated successfully.',
        );
    }

    public function destroy(BankAccount $bankAccount): JsonResponse
    {
        $this->authorize('delete', $bankAccount);

        if (Schema::hasTable('invoices') && DB::table('invoices')
            ->where('bank_account_id', $bankAccount->id)
            ->exists()
        ) {
            return $this->error(
                code: 'BANK_ACCOUNT_IN_USE',
                message: 'This bank account is referenced by one or more invoices.',
                status: 409,
            );
        }

        $bankAccount->delete();

        return $this->success(
            data: null,
            message: 'Bank account deleted successfully.',
        );
    }
}
