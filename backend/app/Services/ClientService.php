<?php

namespace App\Services;

use App\Models\Client;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;

/**
 * Client CRUD logic.
 *
 * Business rules live here so the controller stays thin. Phase 6 will
 * add richer helpers (e.g. "projects by this client"); for Phase 1 we
 * stick to list + create + update + status toggle.
 */
class ClientService
{
    /**
     * @param  array{search?: string, status?: string, type?: string, sort?: string, direction?: string, per_page?: int}  $filters
     */
    public function list(array $filters = []): LengthAwarePaginator
    {
        $query = Client::query();

        $query->when(
            $filters['search'] ?? null,
            function (Builder $q, string $term): void {
                $needle = '%' . trim($term) . '%';
                $q->where(function (Builder $inner) use ($needle): void {
                    $inner->where('name_en', 'like', $needle)
                        ->orWhere('name_ar', 'like', $needle)
                        ->orWhere('contact_person', 'like', $needle)
                        ->orWhere('email', 'like', $needle)
                        ->orWhere('phone', 'like', $needle);
                });
            },
        );

        $query->when(
            $filters['status'] ?? null,
            fn (Builder $q, string $status) => $q->where('status', $status),
        );

        $query->when(
            $filters['type'] ?? null,
            fn (Builder $q, string $type) => $q->where('type', $type),
        );

        $allowedSorts = ['name_en', 'type', 'status', 'created_at'];
        $sort = in_array($filters['sort'] ?? null, $allowedSorts, true)
            ? $filters['sort']
            : 'created_at';
        $direction = strtolower($filters['direction'] ?? 'desc') === 'asc' ? 'asc' : 'desc';
        $query->orderBy($sort, $direction);

        $perPage = min(max((int) ($filters['per_page'] ?? 25), 1), 100);

        return $query->paginate($perPage);
    }

    public function createClient(array $data): Client
    {
        return Client::create($data)->fresh();
    }

    public function updateClient(Client $client, array $data): Client
    {
        $client->update($data);

        return $client->fresh();
    }

    public function toggleStatus(Client $client): Client
    {
        $client->update([
            'status' => $client->status === 'active' ? 'inactive' : 'active',
        ]);

        return $client->fresh();
    }
}
