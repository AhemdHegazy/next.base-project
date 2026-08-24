import { describe, expect, it } from 'vitest';
import { LaravelApiError } from '@/integrations/laravel/client';
import { extractValidationErrors } from './validation';

describe('extractValidationErrors', () => {
  it('returns the first message per field from 422 details', () => {
    const error = new LaravelApiError(
      'VALIDATION_ERROR',
      'Validation failed.',
      422,
      { email: ['The email has already been taken.', 'Email is invalid.'] },
    );

    expect(extractValidationErrors(error)).toEqual({
      email: 'The email has already been taken.',
    });
  });

  it('returns an empty map when the error has no field details', () => {
    const error = new LaravelApiError('VALIDATION_ERROR', 'Validation failed.', 422);
    expect(extractValidationErrors(error)).toEqual({});
  });
});
