<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Client\StoreClientRequest;
use App\Http\Requests\Client\UpdateClientRequest;
use App\Http\Resources\ClientResource;
use App\Models\Client;
use App\Services\ClientService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Schema;

class ClientController extends Controller
{
    public function __construct(
        private readonly ClientService $clients,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Client::class);

        // Defensive guard — see ProjectKindController::index.
        if (! Schema::hasTable('clients')) {
            return $this->paginated(
                new LengthAwarePaginator([], 0, 25, 1),
                ClientResource::class,
            );
        }

        $paginator = $this->clients->list($request->only([
            'search', 'status', 'type', 'sort', 'direction', 'per_page',
        ]));

        return $this->paginated($paginator, ClientResource::class);
    }

    public function store(StoreClientRequest $request): JsonResponse
    {
        $client = $this->clients->createClient($request->validated());

        return $this->created(
            data: new ClientResource($client),
            message: 'Client created successfully.',
        );
    }

    public function show(Client $client): JsonResponse
    {
        $this->authorize('view', $client);

        return $this->success(data: new ClientResource($client));
    }

    public function update(UpdateClientRequest $request, Client $client): JsonResponse
    {
        $client = $this->clients->updateClient($client, $request->validated());

        return $this->success(
            data: new ClientResource($client),
            message: 'Client updated successfully.',
        );
    }

    public function destroy(Client $client): JsonResponse
    {
        $this->authorize('delete', $client);

        $client->delete();

        return $this->success(
            data: null,
            message: 'Client archived successfully.',
        );
    }

    public function toggleStatus(Client $client): JsonResponse
    {
        $this->authorize('update', $client);

        $client = $this->clients->toggleStatus($client);

        return $this->success(
            data: new ClientResource($client),
            message: "Client marked as {$client->status}.",
        );
    }
}
