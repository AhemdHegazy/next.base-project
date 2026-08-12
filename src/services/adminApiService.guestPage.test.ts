import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/authService', () => ({ getAccessToken: () => null }));

import { adminApi } from './adminApiService';

const ok = (data: unknown) => ({
  ok: true,
  status: 200,
  json: () => Promise.resolve({ success: true, data }),
} as Response);

describe('guest page admin API service', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gets the guest page and keeps the Axios-like response shape', async () => {
    const payload = { title_ar: 'مرحباً', description_ar: 'وصف', image_url: null };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok(payload));

    const response = await adminApi.guestPage.get();

    expect(fetchMock.mock.calls[0][0]?.toString()).toContain('/admin/guest-page');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'GET' });
    expect(response).toEqual({ data: payload });
  });

  it('updates the guest page using multipart POST with a spoofed PUT method', async () => {
    const payload = { title_ar: 'عنوان', description_ar: null, image_url: '/storage/guest-page/a.webp' };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok(payload));
    const formData = new FormData();
    formData.append('title_ar', 'عنوان');

    const response = await adminApi.guestPage.update(formData);

    expect(fetchMock.mock.calls[0][0]?.toString()).toContain('/admin/guest-page');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST', body: formData });
    expect(formData.get('_method')).toBe('PUT');
    expect(response).toEqual({ data: payload });
  });
});
