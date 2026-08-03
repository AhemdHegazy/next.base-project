import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/authService', () => ({ getAccessToken: () => null }));

import {
  deleteActivityVisualLayout,
  getActivityVisualLayout,
  removeActivityVisualLayoutBackground,
  updateActivityVisualLayout,
  uploadActivityVisualLayoutBackground,
} from './adminApiService';

const ok = (data: unknown) => ({
  ok: true,
  status: 200,
  json: () => Promise.resolve({ success: true, data }),
} as Response);

describe('activity visual layout API service', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls the GET visual layout route', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok(null));
    await getActivityVisualLayout(12);
    expect(fetchMock.mock.calls[0][0]?.toString()).toContain('/admin/activities/12/visual-layout');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'GET' });
  });

  it('calls the PUT visual layout route with layout payload', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok({ schema_version: 1, elements: [] }));
    await updateActivityVisualLayout(12, {
      layout: {
        schema_version: 1,
        aspect_ratio: 1.7778,
        image_fit: 'contain',
        pending_effect: 'none',
        overlay_opacity: 0,
        elements: [],
        settings: {},
      },
    });
    expect(fetchMock.mock.calls[0][0]?.toString()).toContain('/admin/activities/12/visual-layout');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'PUT' });
    expect(fetchMock.mock.calls[0][1]?.body).toContain('"layout"');
  });

  it('uploads background images using FormData', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok({ background_image_url: '/storage/a.webp' }));
    const file = new File(['x'], 'a.webp', { type: 'image/webp' });
    await uploadActivityVisualLayoutBackground(12, file);
    expect(fetchMock.mock.calls[0][0]?.toString()).toContain('/admin/activities/12/visual-layout/background');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST' });
    expect(fetchMock.mock.calls[0][1]?.body).toBeInstanceOf(FormData);
  });

  it('calls the remove background route', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok(null));
    await removeActivityVisualLayoutBackground(12);
    expect(fetchMock.mock.calls[0][0]?.toString()).toContain('/admin/activities/12/visual-layout/background');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'DELETE' });
  });

  it('calls the layout deletion route', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok(null));
    await deleteActivityVisualLayout(12);
    expect(fetchMock.mock.calls[0][0]?.toString()).toContain('/admin/activities/12/visual-layout');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'DELETE' });
  });
});
