import { describe, expect, it } from 'vitest';
import { encodeCommentMentions, mentionDisplayToken } from './taskCommentMentions';

const abdalla = { user_id: '70343434-509c-4c2d-8814-ee85c16e6ace', name: 'Abdalla Mahdy' };
const ali = { user_id: '11111111-1111-4111-8111-111111111111', name: 'Ali' };
const aliHassan = { user_id: '22222222-2222-4222-8222-222222222222', name: 'Ali Hassan' };

describe('mentionDisplayToken', () => {
  it('inserts @Name with a trailing space and no id', () => {
    expect(mentionDisplayToken(abdalla.name)).toBe('@Abdalla Mahdy ');
  });
});

describe('encodeCommentMentions', () => {
  it('expands a display mention to the stored token with uuid', () => {
    expect(encodeCommentMentions('Please review @Abdalla Mahdy thanks', [abdalla])).toBe(
      'Please review @[Abdalla Mahdy](70343434-509c-4c2d-8814-ee85c16e6ace) thanks',
    );
  });

  it('leaves unmatched @text alone', () => {
    expect(encodeCommentMentions('See @nobody here', [abdalla])).toBe('See @nobody here');
  });

  it('prefers the longer name so Ali Hassan is not split by Ali', () => {
    expect(encodeCommentMentions('Ping @Ali Hassan', [ali, aliHassan])).toBe(
      'Ping @[Ali Hassan](22222222-2222-4222-8222-222222222222)',
    );
  });

  it('uses the picker id when two people share a name', () => {
    const clone = { user_id: '33333333-3333-4333-8333-333333333333', name: 'Ali' };
    expect(
      encodeCommentMentions('Hi @Ali', [ali, clone], { Ali: clone.user_id }),
    ).toBe('Hi @[Ali](33333333-3333-4333-8333-333333333333)');
  });
});
