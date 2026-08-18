import { describe, expect, it } from 'vitest';
import { unwrapPassportPayload } from './PassportPreview';

/**
 * `laravelGet` already returns the envelope's `data` key — it ends in
 * `return data.data`. The preview unwrapped a second time (`res.data`), so for
 * the real `/public/passport/{uuid}` payload it read `undefined` and every
 * teacher view fell through to «تعذّر عرض الجواز», however healthy the passport.
 *
 * `studentApi.passport.getPublic` re-wraps through `wrap()` into `{ data }` for
 * its axios-shaped callers, so both shapes have to keep working.
 */
const payload = { uuid: '962b5538-d89a-42a7-8292-c243a15fea83', has_badge: true };

describe('unwrapPassportPayload', () => {
  it('accepts the bare payload laravelGet returns', () => {
    expect(unwrapPassportPayload(payload)).toEqual(payload);
  });

  it('accepts a payload still inside one envelope', () => {
    expect(unwrapPassportPayload({ data: payload })).toEqual(payload);
  });

  it('accepts a payload inside two envelopes', () => {
    expect(unwrapPassportPayload({ data: { data: payload } })).toEqual(payload);
  });

  it('rejects a payload with no uuid', () => {
    expect(unwrapPassportPayload({ data: { has_badge: true } })).toBeNull();
  });

  it('rejects null and non-objects', () => {
    expect(unwrapPassportPayload(null)).toBeNull();
    expect(unwrapPassportPayload('nope')).toBeNull();
  });
});
