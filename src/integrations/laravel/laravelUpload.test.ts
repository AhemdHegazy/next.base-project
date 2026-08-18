import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/authService', () => ({ getAccessToken: () => 'test-token' }));

import { laravelUpload, LaravelApiError } from './client';

/**
 * Minimal XMLHttpRequest stand-in. jsdom ships one, but it cannot be driven through the
 * upload-progress and abort paths this helper exists for, so the tests own the transport.
 */
class FakeXhr {
  static last: FakeXhr;

  method = '';
  url = '';
  timeout = 0;
  status = 200;
  responseText = '';
  headers: Record<string, string> = {};
  sent: unknown = null;
  aborted = false;

  upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  ontimeout?: () => void;
  onabort?: () => void;

  constructor() { FakeXhr.last = this; }

  open(method: string, url: string) { this.method = method; this.url = url; }
  setRequestHeader(k: string, v: string) { this.headers[k] = v; }
  send(body: unknown) { this.sent = body; }
  abort() { this.aborted = true; this.onabort?.(); }

  /** Finish the request with a status + body, the way a server would. */
  respond(status: number, body: unknown) {
    this.status = status;
    this.responseText = typeof body === 'string' ? body : JSON.stringify(body);
    this.onload?.();
  }
}

describe('laravelUpload', () => {
  beforeEach(() => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const send = (options?: Parameters<typeof laravelUpload>[2]) => {
    const fd = new FormData();
    fd.append('file', new Blob(['x']), 'episode.mp3');
    return laravelUpload<{ path: string }>('/admin/supporting-resources/upload-audio', fd, options);
  };

  it('POSTs the form data with the auth header and resolves the unwrapped payload', async () => {
    const promise = send();
    const xhr = FakeXhr.last;

    expect(xhr.method).toBe('POST');
    expect(xhr.url).toContain('/admin/supporting-resources/upload-audio');
    expect(xhr.headers.Authorization).toBe('Bearer test-token');
    expect(xhr.sent).toBeInstanceOf(FormData);

    xhr.respond(200, { success: true, data: { path: 'a/b.mp3' } });

    await expect(promise).resolves.toEqual({ path: 'a/b.mp3' });
  });

  it('reports upload progress as whole percentages', async () => {
    const onProgress = vi.fn();
    const promise = send({ onProgress });
    const xhr = FakeXhr.last;

    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 25, total: 200 });
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 200, total: 200 });
    // A stream of unknown length must not produce a bogus percentage.
    xhr.upload.onprogress?.({ lengthComputable: false, loaded: 0, total: 0 });

    expect(onProgress.mock.calls.map(c => c[0])).toEqual([13, 100]);

    xhr.respond(200, { success: true, data: { path: 'a/b.mp3' } });
    await promise;
  });

  it('surfaces 422 errors in the shape extractFieldErrors reads', async () => {
    const promise = send();
    FakeXhr.last.respond(422, { message: 'Validation failed', errors: { file: ['الملف ليس ملفًا صوتيًا مدعومًا'] } });

    await expect(promise).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 422,
      details: { file: ['الملف ليس ملفًا صوتيًا مدعومًا'] },
    });
  });

  it('maps a 413 to a size message instead of failing to parse the HTML body', async () => {
    const promise = send();
    // PHP/nginx reject an oversize body before Laravel runs, so the response is not JSON.
    FakeXhr.last.respond(413, '<html><body>413 Request Entity Too Large</body></html>');

    await expect(promise).rejects.toMatchObject({ code: 'FILE_TOO_LARGE', status: 413 });
  });

  it('rejects with ABORTED when the caller aborts', async () => {
    const controller = new AbortController();
    const promise = send({ signal: controller.signal });

    controller.abort();

    expect(FakeXhr.last.aborted).toBe(true);
    await expect(promise).rejects.toMatchObject({ code: 'ABORTED' });
  });

  it('rejects with a LaravelApiError on a transport failure', async () => {
    const promise = send();
    FakeXhr.last.onerror?.();

    await expect(promise).rejects.toBeInstanceOf(LaravelApiError);
  });
});
