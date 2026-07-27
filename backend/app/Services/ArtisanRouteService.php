<?php

namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;

class ArtisanRouteService
{
    /**
     * @return array{commands: list<string>, results: list<array{key: string, command: string, exit_code: int, output: string}>}
     */
    public function executeFromRequest(Request $request): array
    {
        $whitelist = config('artisan_route.commands', []);
        $requested = $this->resolveRequestedKeys($request, array_keys($whitelist));

        if ($requested === []) {
            throw new \InvalidArgumentException(
                'No valid command requested. Pass ?list=true to see allowed query keys.'
            );
        }

        $results = [];

        foreach ($requested as $key) {
            [$command, $options] = $whitelist[$key];
            $exitCode = Artisan::call($command, $options);

            $results[] = [
                'key' => $key,
                'command' => $this->formatCommandLabel($command, $options),
                'exit_code' => $exitCode,
                'output' => trim(Artisan::output()),
            ];
        }

        return [
            'commands' => array_map(
                fn (array $result) => $result['command'],
                $results
            ),
            'results' => $results,
        ];
    }

    /**
     * @return list<string>
     */
    public function allowedQueryKeys(): array
    {
        return array_keys(config('artisan_route.commands', []));
    }

    /**
     * @param  list<string>  $allowedKeys
     * @return list<string>
     */
    private function resolveRequestedKeys(Request $request, array $allowedKeys): array
    {
        if ($this->isTruthy($request->query('list'))) {
            return [];
        }

        $requested = [];

        foreach ($allowedKeys as $key) {
            if ($this->isTruthy($request->query($key))) {
                $requested[] = $key;
            }
        }

        return $requested;
    }

    private function isTruthy(mixed $value): bool
    {
        if ($value === null) {
            return false;
        }

        $normalized = strtolower((string) $value);

        return in_array($normalized, ['1', 'true', 'yes', 'on'], true);
    }

    /**
     * @param  array<string, mixed>  $options
     */
    private function formatCommandLabel(string $command, array $options): string
    {
        $parts = [$command];

        foreach ($options as $name => $value) {
            if (is_bool($value)) {
                if ($value) {
                    $parts[] = $name;
                }

                continue;
            }

            $parts[] = "{$name}={$value}";
        }

        return implode(' ', $parts);
    }
}
