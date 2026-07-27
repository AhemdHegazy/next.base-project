/**
 * Laravel API Client
 *
 * Centralized client for making requests to the Laravel backend API.
 * Features:
 * - Automatic JWT token injection
 * - Token refresh on 401
 * - Consistent error handling
 * - TypeScript types
 *
 * Usage:
 * ```typescript
 * const users = await laravelGet<User[]>('/admin/users');
 * const user = await laravelPost<User>('/admin/users', { name: 'John' });
 * ```
 */

import { getAccessToken } from '@/services/authService';

/**
 * Get Laravel API base URL from environment variable.
 *
 * Environment variable: VITE_LARAVEL_API_BASE_URL
 * Default: http://localhost:8000/api/v1 (local development)
 */
const getBaseUrl = (): string => {
  return import.meta.env.VITE_LARAVEL_API_BASE_URL || 'http://localhost:8000/api/v1';
};

/**
 * Build a full URL from base URL and path.
 * Properly handles paths that start with '/' to append to base URL correctly.
 */
const buildUrl = (baseUrl: string, path: string): string => {
  // Remove leading slash from path if present, so it appends to base URL
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  // Ensure baseUrl ends with '/' for proper joining
  const cleanBaseUrl = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return new URL(cleanPath, cleanBaseUrl).toString();
};

/**
 * Default request timeout in milliseconds.
 */
const DEFAULT_TIMEOUT = 10000; // 10 seconds

/**
 * Laravel API response structure.
 */
export interface LaravelApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    current_page?: number;
    per_page?: number;
    total?: number;
    last_page?: number;
    from?: number;
    to?: number;
  };
}

/**
 * Laravel API error.
 */
export class LaravelApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
    public details?: unknown
  ) {
    super(message);
    this.name = 'LaravelApiError';
  }
}

async function parseLaravelJson<T>(response: Response): Promise<LaravelApiResponse<T> | null> {
  if (response.status === 204 || response.status === 205) {
    return null;
  }

  const contentLength = response.headers.get('content-length');
  if (contentLength === '0') {
    return null;
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    const text = await response.text();
    if (text.trim() === '') {
      return null;
    }

    throw new LaravelApiError(
      'PARSE_ERROR',
      'Failed to parse response as JSON',
      response.status,
    );
  }

  return await response.json() as LaravelApiResponse<T>;
}

/**
 * Best human-readable message to surface from an API error (e.g. in a toast).
 *
 * For 422 validation errors the top-level `message` is the generic
 * "Validation failed" — the useful text lives in `details` (Laravel's
 * field-keyed `errors` map), so we prefer the first field message there.
 * Falls back to a non-generic top-level message, then to `fallback`.
 */
export function apiErrorMessage(error: unknown, fallback = 'Something went wrong'): string {
  if (error instanceof LaravelApiError) {
    if (error.details && typeof error.details === 'object') {
      const first = Object.values(error.details as Record<string, unknown>)
        .flat()
        .find((m): m is string => typeof m === 'string' && m.trim().length > 0);
      if (first) return first;
    }
    if (error.message && error.message !== 'Validation failed') {
      return error.message;
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/**
 * Query parameters for GET requests.
 *
 * Array values are serialised as repeated `key[]=v` pairs, which Laravel
 * parses back into an array (e.g. `client_ids[]=a&client_ids[]=b` →
 * `['a','b']`). Use this for multi-select filters.
 */
export interface LaravelGetParams {
  [key: string]: string | number | boolean | undefined | null | string[] | number[];
}

/**
 * Append a `LaravelGetParams` map onto a URL's query string, expanding
 * arrays into repeated `key[]=value` pairs and skipping null/undefined.
 */
function appendParams(url: URL, params?: LaravelGetParams): void {
  if (!params) return;
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) {
      value.forEach((item) => url.searchParams.append(`${key}[]`, String(item)));
    } else {
      url.searchParams.append(key, String(value));
    }
  });
}

/**
 * Options for Laravel API requests.
 */
export interface LaravelRequestOptions {
  /**
   * Request timeout in milliseconds.
   * Default: 10000 (10 seconds)
   */
  timeout?: number;

  /**
   * Additional headers to include in the request.
   */
  headers?: Record<string, string>;
}

/**
 * @deprecated Use LaravelRequestOptions instead
 */
export type LaravelGetOptions = LaravelRequestOptions;

/**
 * Paginated response shape returned by `laravelGetPaginated`.
 *
 * The backend wraps list endpoints in `{ success, data: [...], meta }`
 * — `laravelGet` unwraps `data` and silently drops `meta`, which is fine
 * for scalar/object responses but wrong for paginated lists. This type
 * preserves both sides of the envelope.
 */
export interface LaravelPaginated<T, M = Record<string, never>> {
  data: T[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  } & M;
}

/**
 * GET a paginated list endpoint and return the full `{ data, meta }`
 * envelope. Use this for every endpoint that calls `->paginate()` on
 * the backend — otherwise `laravelGet` drops the pagination metadata.
 *
 * The optional `M` type param captures any extra meta keys the backend
 * merges into the envelope (e.g. `{ totals: ... }` from
 * `ApiResponse::paginated($p, $r, $extraMeta)`); those keys are passed
 * through verbatim alongside the normalised pagination fields.
 */
export async function laravelGetPaginated<T = unknown, M = Record<string, never>>(
  path: string,
  params?: LaravelGetParams,
  options?: LaravelRequestOptions
): Promise<LaravelPaginated<T, M>> {
  const baseUrl = getBaseUrl();
  const timeout = options?.timeout ?? DEFAULT_TIMEOUT;

  const url = new URL(buildUrl(baseUrl, path));

  appendParams(url, params);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const accessToken = getAccessToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...options?.headers,
    };

    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.status === 422) {
      const validationData = await response.json() as { message: string; errors: Record<string, string[]> };
      throw new LaravelApiError(
        'VALIDATION_ERROR',
        validationData.message || 'Validation failed',
        response.status,
        validationData.errors
      );
    }

    const envelope: LaravelApiResponse<T[]> = await response.json();

    if (!response.ok || !envelope.success) {
      throw new LaravelApiError(
        envelope.error?.code || 'UNKNOWN_ERROR',
        envelope.error?.message || `Request failed with status ${response.status}`,
        response.status,
        envelope.error?.details
      );
    }

    const meta = envelope.meta ?? {};
    return {
      data: (envelope.data ?? []) as T[],
      meta: {
        // Spread any extra meta keys the backend merged in (e.g. `totals`)
        // so callers that ask for them via the `M` type param get them.
        ...(meta as Record<string, unknown>),
        // Backend sends `page`; older Laravel paginators sometimes send
        // `current_page`. Accept either so gateways don't have to care.
        page: meta.current_page ?? (meta as { page?: number }).page ?? 1,
        per_page: meta.per_page ?? 0,
        total: meta.total ?? 0,
        last_page: meta.last_page ?? 1,
      } as LaravelPaginated<T, M>['meta'],
    };
  } catch (error) {
    clearTimeout(timeoutId);

    if (error instanceof Error && error.name === 'AbortError') {
      throw new LaravelApiError('TIMEOUT', `Request timed out after ${timeout}ms`, 0);
    }

    if (error instanceof LaravelApiError) {
      throw error;
    }

    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new LaravelApiError(
        'NETWORK_ERROR',
        'Network request failed. Please check your connection.',
        0
      );
    }

    if (error instanceof SyntaxError) {
      throw new LaravelApiError('PARSE_ERROR', 'Failed to parse response as JSON', 0);
    }

    throw new LaravelApiError(
      'UNKNOWN_ERROR',
      error instanceof Error ? error.message : 'An unknown error occurred',
      0
    );
  }
}

/**
 * Make a GET request to Laravel API.
 */
export async function laravelGet<T = unknown>(
  path: string,
  params?: LaravelGetParams,
  options?: LaravelRequestOptions
): Promise<T> {
  const baseUrl = getBaseUrl();
  const timeout = options?.timeout ?? DEFAULT_TIMEOUT;

  const url = new URL(buildUrl(baseUrl, path));

  appendParams(url, params);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const accessToken = getAccessToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...options?.headers,
    };

    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.status === 422) {
      const validationData = await response.json() as { message: string; errors: Record<string, string[]> };
      throw new LaravelApiError(
        'VALIDATION_ERROR',
        validationData.message || 'Validation failed',
        response.status,
        validationData.errors
      );
    }

    const data = await parseLaravelJson<T>(response);
    if (response.ok && data === null) {
      return undefined as T;
    }

    if (!response.ok || !data?.success) {
      throw new LaravelApiError(
        data?.error?.code || 'UNKNOWN_ERROR',
        data?.error?.message || `Request failed with status ${response.status}`,
        response.status,
        data?.error?.details
      );
    }

    return data.data as T;
  } catch (error) {
    clearTimeout(timeoutId);

    if (error instanceof Error && error.name === 'AbortError') {
      throw new LaravelApiError(
        'TIMEOUT',
        `Request timed out after ${timeout}ms`,
        0
      );
    }

    if (error instanceof LaravelApiError) {
      throw error;
    }

    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new LaravelApiError(
        'NETWORK_ERROR',
        'Network request failed. Please check your connection.',
        0
      );
    }

    if (error instanceof SyntaxError) {
      throw new LaravelApiError(
        'PARSE_ERROR',
        'Failed to parse response as JSON',
        0
      );
    }

    throw new LaravelApiError(
      'UNKNOWN_ERROR',
      error instanceof Error ? error.message : 'An unknown error occurred',
      0
    );
  }
}

/**
 * Make a POST request to Laravel API.
 */
export async function laravelPost<T = unknown>(
  path: string,
  body?: unknown,
  options?: LaravelRequestOptions
): Promise<T> {
  const baseUrl = getBaseUrl();
  const url = new URL(buildUrl(baseUrl, path));
  const timeout = options?.timeout ?? DEFAULT_TIMEOUT;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const accessToken = getAccessToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...options?.headers,
    };

    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const response = await fetch(url.toString(), {
      method: 'POST',
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.status === 422) {
      const validationData = await response.json() as { message: string; errors: Record<string, string[]> };
      throw new LaravelApiError(
        'VALIDATION_ERROR',
        validationData.message || 'Validation failed',
        response.status,
        validationData.errors
      );
    }

    const data = await parseLaravelJson<T>(response);
    if (response.ok && data === null) {
      return undefined as T;
    }

    if (!response.ok || !data?.success) {
      throw new LaravelApiError(
        data?.error?.code || 'UNKNOWN_ERROR',
        data?.error?.message || `Request failed with status ${response.status}`,
        response.status,
        data?.error?.details
      );
    }

    return data.data as T;
  } catch (error) {
    clearTimeout(timeoutId);

    if (error instanceof Error && error.name === 'AbortError') {
      throw new LaravelApiError(
        'TIMEOUT',
        `Request timed out after ${timeout}ms`,
        0
      );
    }

    if (error instanceof LaravelApiError) {
      throw error;
    }

    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new LaravelApiError(
        'NETWORK_ERROR',
        'Network request failed. Please check your connection.',
        0
      );
    }

    if (error instanceof SyntaxError) {
      throw new LaravelApiError(
        'PARSE_ERROR',
        'Failed to parse response as JSON',
        0
      );
    }

    throw new LaravelApiError(
      'UNKNOWN_ERROR',
      error instanceof Error ? error.message : 'An unknown error occurred',
      0
    );
  }
}

/**
 * Upload a file via `multipart/form-data`.
 *
 * Distinct from `laravelPost` because:
 *  - the body is a `FormData` instance, not JSON
 *  - we MUST NOT set `Content-Type` explicitly — the browser needs to
 *    add the boundary parameter automatically
 *  - timeout is bumped to 60s since file uploads take longer than JSON
 *
 * Callers pass a prebuilt FormData so they can add as many fields as
 * they need in one call.
 */
export async function laravelUpload<T = unknown>(
  path: string,
  formData: FormData,
  options?: LaravelRequestOptions,
): Promise<T> {
  const baseUrl = getBaseUrl();
  const url = new URL(buildUrl(baseUrl, path));
  const timeout = options?.timeout ?? 60_000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const accessToken = getAccessToken();
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...options?.headers,
    };
    // Note: do NOT set Content-Type — the browser sets
    // `multipart/form-data; boundary=...` automatically based on the
    // FormData body. Setting it by hand strips the boundary.

    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const response = await fetch(url.toString(), {
      method: 'POST',
      headers,
      body: formData,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.status === 422) {
      const validationData = (await response.json()) as {
        message: string;
        errors: Record<string, string[]>;
      };
      throw new LaravelApiError(
        'VALIDATION_ERROR',
        validationData.message || 'Validation failed',
        response.status,
        validationData.errors,
      );
    }

    const data: LaravelApiResponse<T> = await response.json();

    if (!response.ok || !data.success) {
      throw new LaravelApiError(
        data.error?.code || 'UNKNOWN_ERROR',
        data.error?.message || `Request failed with status ${response.status}`,
        response.status,
        data.error?.details,
      );
    }

    return data.data as T;
  } catch (error) {
    clearTimeout(timeoutId);

    if (error instanceof Error && error.name === 'AbortError') {
      throw new LaravelApiError('TIMEOUT', `Upload timed out after ${timeout}ms`, 0);
    }
    if (error instanceof LaravelApiError) {
      throw error;
    }
    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new LaravelApiError(
        'NETWORK_ERROR',
        'Upload failed. Please check your connection.',
        0,
      );
    }
    if (error instanceof SyntaxError) {
      throw new LaravelApiError('PARSE_ERROR', 'Failed to parse response as JSON', 0);
    }
    throw new LaravelApiError(
      'UNKNOWN_ERROR',
      error instanceof Error ? error.message : 'Upload failed',
      0,
    );
  }
}

/**
 * Make a PUT request to Laravel API.
 */
export async function laravelPut<T = unknown>(
  path: string,
  body?: unknown,
  options?: LaravelRequestOptions
): Promise<T> {
  const baseUrl = getBaseUrl();
  const url = new URL(buildUrl(baseUrl, path));
  const timeout = options?.timeout ?? DEFAULT_TIMEOUT;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const accessToken = getAccessToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...options?.headers,
    };

    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const response = await fetch(url.toString(), {
      method: 'PUT',
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.status === 422) {
      const validationData = await response.json() as { message: string; errors: Record<string, string[]> };
      throw new LaravelApiError(
        'VALIDATION_ERROR',
        validationData.message || 'Validation failed',
        response.status,
        validationData.errors
      );
    }

    const data = await parseLaravelJson<T>(response);
    if (response.ok && data === null) {
      return undefined as T;
    }

    if (!response.ok || !data?.success) {
      throw new LaravelApiError(
        data?.error?.code || 'UNKNOWN_ERROR',
        data?.error?.message || `Request failed with status ${response.status}`,
        response.status,
        data?.error?.details
      );
    }

    return data.data as T;
  } catch (error) {
    clearTimeout(timeoutId);

    if (error instanceof Error && error.name === 'AbortError') {
      throw new LaravelApiError(
        'TIMEOUT',
        `Request timed out after ${timeout}ms`,
        0
      );
    }

    if (error instanceof LaravelApiError) {
      throw error;
    }

    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new LaravelApiError(
        'NETWORK_ERROR',
        'Network request failed. Please check your connection.',
        0
      );
    }

    if (error instanceof SyntaxError) {
      throw new LaravelApiError(
        'PARSE_ERROR',
        'Failed to parse response as JSON',
        0
      );
    }

    throw new LaravelApiError(
      'UNKNOWN_ERROR',
      error instanceof Error ? error.message : 'An unknown error occurred',
      0
    );
  }
}

/**
 * Make a DELETE request to Laravel API.
 */
export async function laravelDelete<T = unknown>(
  path: string,
  options?: LaravelRequestOptions
): Promise<T> {
  const baseUrl = getBaseUrl();
  const url = new URL(buildUrl(baseUrl, path));
  const timeout = options?.timeout ?? DEFAULT_TIMEOUT;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const accessToken = getAccessToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...options?.headers,
    };

    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const response = await fetch(url.toString(), {
      method: 'DELETE',
      headers,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.status === 422) {
      const validationData = await response.json() as { message: string; errors: Record<string, string[]> };
      throw new LaravelApiError(
        'VALIDATION_ERROR',
        validationData.message || 'Validation failed',
        response.status,
        validationData.errors
      );
    }

    const data = await parseLaravelJson<T>(response);
    if (response.ok && data === null) {
      return undefined as T;
    }

    if (!response.ok || !data?.success) {
      throw new LaravelApiError(
        data?.error?.code || 'UNKNOWN_ERROR',
        data?.error?.message || `Request failed with status ${response.status}`,
        response.status,
        data?.error?.details
      );
    }

    return data.data as T;
  } catch (error) {
    clearTimeout(timeoutId);

    if (error instanceof Error && error.name === 'AbortError') {
      throw new LaravelApiError(
        'TIMEOUT',
        `Request timed out after ${timeout}ms`,
        0
      );
    }

    if (error instanceof LaravelApiError) {
      throw error;
    }

    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new LaravelApiError(
        'NETWORK_ERROR',
        'Network request failed. Please check your connection.',
        0
      );
    }

    if (error instanceof SyntaxError) {
      throw new LaravelApiError(
        'PARSE_ERROR',
        'Failed to parse response as JSON',
        0
      );
    }

    throw new LaravelApiError(
      'UNKNOWN_ERROR',
      error instanceof Error ? error.message : 'An unknown error occurred',
      0
    );
  }
}

/**
 * Make a PATCH request to Laravel API.
 */
export async function laravelPatch<T = unknown>(
  path: string,
  body?: unknown,
  options?: LaravelRequestOptions
): Promise<T> {
  const baseUrl = getBaseUrl();
  const url = new URL(buildUrl(baseUrl, path));
  const timeout = options?.timeout ?? DEFAULT_TIMEOUT;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const accessToken = getAccessToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...options?.headers,
    };

    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const response = await fetch(url.toString(), {
      method: 'PATCH',
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.status === 422) {
      const validationData = await response.json() as { message: string; errors: Record<string, string[]> };
      throw new LaravelApiError(
        'VALIDATION_ERROR',
        validationData.message || 'Validation failed',
        response.status,
        validationData.errors
      );
    }

    const data: LaravelApiResponse<T> = await response.json();

    if (!response.ok || !data.success) {
      throw new LaravelApiError(
        data.error?.code || 'UNKNOWN_ERROR',
        data.error?.message || `Request failed with status ${response.status}`,
        response.status,
        data.error?.details
      );
    }

    return data.data as T;
  } catch (error) {
    clearTimeout(timeoutId);

    if (error instanceof Error && error.name === 'AbortError') {
      throw new LaravelApiError(
        'TIMEOUT',
        `Request timed out after ${timeout}ms`,
        0
      );
    }

    if (error instanceof LaravelApiError) {
      throw error;
    }

    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new LaravelApiError(
        'NETWORK_ERROR',
        'Network request failed. Please check your connection.',
        0
      );
    }

    if (error instanceof SyntaxError) {
      throw new LaravelApiError(
        'PARSE_ERROR',
        'Failed to parse response as JSON',
        0
      );
    }

    throw new LaravelApiError(
      'UNKNOWN_ERROR',
      error instanceof Error ? error.message : 'An unknown error occurred',
      0
    );
  }
}

/**
 * Download a non-JSON response (e.g. CSV export) from Laravel API.
 */
export async function laravelDownload(
  path: string,
  params?: LaravelGetParams,
  options?: LaravelRequestOptions
): Promise<{ blob: Blob; filename: string }> {
  const baseUrl = getBaseUrl();
  const timeout = options?.timeout ?? DEFAULT_TIMEOUT;

  const url = new URL(buildUrl(baseUrl, path));
  appendParams(url, params);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const accessToken = getAccessToken();
    const headers: Record<string, string> = {
      'Accept': '*/*',
      ...options?.headers,
    };

    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new LaravelApiError(
        'DOWNLOAD_FAILED',
        `Download failed with status ${response.status}`,
        response.status
      );
    }

    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') ?? '';
    const filenameMatch = disposition.match(/filename="?([^"]+)"?/i);
    const filename = filenameMatch?.[1] || 'download';

    return { blob, filename };
  } catch (error) {
    clearTimeout(timeoutId);

    if (error instanceof Error && error.name === 'AbortError') {
      throw new LaravelApiError('TIMEOUT', `Request timed out after ${timeout}ms`, 0);
    }

    if (error instanceof LaravelApiError) {
      throw error;
    }

    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new LaravelApiError('NETWORK_ERROR', 'Network request failed. Please check your connection.', 0);
    }

    throw new LaravelApiError(
      'UNKNOWN_ERROR',
      error instanceof Error ? error.message : 'An unknown error occurred',
      0
    );
  }
}
