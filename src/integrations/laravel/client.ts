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
 * Local default: `/api/v1` (Vite proxies to Laravel — avoids Chromium CORS
 * failures when fetching PDFs from a different localhost port).
 * Production: absolute API origin, e.g. https://api.example.com/api/v1
 */
const getBaseUrl = (): string => {
  return import.meta.env.VITE_LARAVEL_API_BASE_URL || '/api/v1';
};

/**
 * Build a full URL from base URL and path.
 * Supports absolute bases (https://api…/api/v1) and same-origin proxy bases (/api/v1).
 */
const buildUrl = (baseUrl: string, path: string): string => {
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  const cleanBaseUrl = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  // Relative API base (Vite proxy): resolve against the page origin.
  if (cleanBaseUrl.startsWith('/')) {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
    return new URL(cleanPath, `${origin}${cleanBaseUrl}`).toString();
  }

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

/**
 * Query parameters for GET requests.
 */
export interface LaravelGetParams {
  [key: string]: string | number | boolean | undefined | null;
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
  
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        url.searchParams.append(key, String(value));
      }
    });
  }
  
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
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    const headers: Record<string, string> = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      'Accept': 'application/json',
      ...options?.headers,
    };

    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const response = await fetch(url.toString(), {
      method: 'POST',
      headers,
      body: body ? (isFormData ? (body as FormData) : JSON.stringify(body)) : undefined,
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
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    const headers: Record<string, string> = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      'Accept': 'application/json',
      ...options?.headers,
    };

    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const response = await fetch(url.toString(), {
      method: 'PUT',
      headers,
      body: body ? (isFormData ? (body as FormData) : JSON.stringify(body)) : undefined,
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
 * POST a JSON body and receive a binary (non-JSON) response, e.g. a generated
 * PDF. Mirrors laravelDownload but for POST + JSON payloads.
 */
export async function laravelPostBlob(
  path: string,
  body?: unknown,
  options?: LaravelRequestOptions
): Promise<{ blob: Blob; filename: string }> {
  const baseUrl = getBaseUrl();
  const url = new URL(buildUrl(baseUrl, path));
  const timeout = options?.timeout ?? DEFAULT_TIMEOUT;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const accessToken = getAccessToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': '*/*',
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

    if (!response.ok) {
      throw new LaravelApiError(
        'REQUEST_FAILED',
        `Request failed with status ${response.status}`,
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

/**
 * Download a non-JSON response (e.g. CSV export) from Laravel API.
 */
export interface LaravelUploadOptions {
  /** Called with 0–100 as the request body is written. */
  onProgress?: (percent: number) => void;
  /** Aborts the in-flight upload — e.g. when the dialog owning it is closed. */
  signal?: AbortSignal;
  /** Default: 10 minutes, since a large file on a slow line is not a hung request. */
  timeout?: number;
}

/**
 * POST a FormData body while reporting upload progress.
 *
 * `fetch` cannot report how much of a request body has been sent, so a large upload looks
 * frozen until it completes. XMLHttpRequest still can, which is the only reason this exists
 * alongside `laravelPost`. It reuses this module's base URL, auth header and `LaravelApiError`
 * shape, so `handleFormError` treats its rejections exactly like any other API error.
 */
export function laravelUpload<T = unknown>(
  path: string,
  formData: FormData,
  options?: LaravelUploadOptions
): Promise<T> {
  const timeout = options?.timeout ?? 10 * 60 * 1000;
  const url = buildUrl(getBaseUrl(), path);

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = timeout;
    xhr.setRequestHeader('Accept', 'application/json');

    const accessToken = getAccessToken();
    if (accessToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    }

    const onAbort = () => xhr.abort();
    options?.signal?.addEventListener('abort', onAbort);
    const cleanup = () => options?.signal?.removeEventListener('abort', onAbort);

    if (options?.onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          options.onProgress!(Math.round((e.loaded / e.total) * 100));
        }
      };
    }

    xhr.onload = () => {
      cleanup();

      // A body-size rejection is enforced by PHP/nginx before the app runs, so it comes back
      // as an HTML error page rather than the JSON envelope every other error uses.
      if (xhr.status === 413) {
        reject(new LaravelApiError('FILE_TOO_LARGE', 'الملف أكبر من الحد المسموح به على الخادم', 413));
        return;
      }

      let payload: LaravelApiResponse<T> & { message?: string; errors?: Record<string, string[]> };
      try {
        payload = JSON.parse(xhr.responseText);
      } catch {
        reject(new LaravelApiError('PARSE_ERROR', 'Failed to parse response as JSON', xhr.status));
        return;
      }

      if (xhr.status === 422) {
        reject(new LaravelApiError('VALIDATION_ERROR', payload.message || 'Validation failed', 422, payload.errors));
        return;
      }

      if (xhr.status < 200 || xhr.status >= 300 || !payload.success) {
        reject(new LaravelApiError(
          payload.error?.code || 'UNKNOWN_ERROR',
          payload.error?.message || `Request failed with status ${xhr.status}`,
          xhr.status,
          payload.error?.details
        ));
        return;
      }

      resolve(payload.data as T);
    };

    xhr.onerror = () => {
      cleanup();
      reject(new LaravelApiError('NETWORK_ERROR', 'Network request failed. Please check your connection.', 0));
    };

    xhr.ontimeout = () => {
      cleanup();
      reject(new LaravelApiError('TIMEOUT', `Request timed out after ${timeout}ms`, 0));
    };

    xhr.onabort = () => {
      cleanup();
      reject(new LaravelApiError('ABORTED', 'تم إلغاء الرفع', 0));
    };

    xhr.send(formData);
  });
}

export async function laravelDownload(
  path: string,
  params?: LaravelGetParams,
  options?: LaravelRequestOptions
): Promise<{ blob: Blob; filename: string }> {
  const baseUrl = getBaseUrl();
  const timeout = options?.timeout ?? DEFAULT_TIMEOUT;

  const url = new URL(buildUrl(baseUrl, path));
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        url.searchParams.append(key, String(value));
      }
    });
  }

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
