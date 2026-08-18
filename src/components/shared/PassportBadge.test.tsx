import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { TooltipProvider } from '@/components/ui/tooltip';
import { PassportBadge, type PassportSummary } from './PassportBadge';

/**
 * The passport chip used to render the server's absolute `passport_url`, which is
 * built from `config('app.frontend_url')` and falls back to the API origin whenever
 * FRONTEND_URL is absent from the backend .env — sending teachers to
 * `https://api.<host>/passport/<uuid>`, where Laravel has no such route (404).
 *
 * Markup-only assertions (`renderToStaticMarkup`), matching this project's other
 * component tests: there is no DOM testing stack here. TooltipProvider is app-wide
 * in App.tsx, so the tests mount one too.
 */
const render = (passport: PassportSummary | null, name?: string) =>
  renderToStaticMarkup(
    createElement(TooltipProvider, null, createElement(PassportBadge, { passport, studentName: name })),
  );

const base: PassportSummary = {
  has_passport: true,
  has_badge: true,
  total_score: 120,
  badge_url: 'https://api.example.test/storage/badges/b.png',
  pdf_url: null,
  passport_uuid: '962b5538-d89a-42a7-8292-c243a15fea83',
  // What a misconfigured backend emits: the API origin, not the SPA's.
  passport_url: 'https://api.example.test/passport/962b5538-d89a-42a7-8292-c243a15fea83',
};

describe('PassportBadge', () => {
  it('links the passport chip at this SPA, ignoring an API-origin passport_url', () => {
    const html = render(base);
    expect(html).toContain('href="/passport/962b5538-d89a-42a7-8292-c243a15fea83"');
    expect(html).not.toContain('https://api.example.test/passport/');
  });

  it('falls back to passport_url when no uuid is supplied', () => {
    const html = render({ ...base, passport_uuid: null, passport_url: 'https://app.example.test/passport/abc' });
    expect(html).toContain('href="https://app.example.test/passport/abc"');
  });

  it('renders a static chip when neither uuid nor url is present', () => {
    const html = render({ ...base, passport_uuid: null, passport_url: null });
    expect(html).toContain('جواز المعرفة');
    expect(html).not.toContain('<a href="/passport/');
  });

  it('makes the badge chip a button so it can open the badge dialog', () => {
    const html = render(base, 'عادل عبد الرحمن');
    expect(html).toContain('شارة المؤثر');
    expect(html).toContain('<button');
  });

  /**
   * On the student's own dashboard the chip should open their passport page,
   * `/passport`, in the same tab — not the public `/passport/:uuid` document in a
   * new one. Staff views keep the uuid link, so this is opt-in per caller.
   */
  it('points the chip at `to` and drops the new tab when the caller supplies one', () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(TooltipProvider, null, createElement(PassportBadge, { passport: base, to: '/passport' })),
      ),
    );
    expect(html).toContain('href="/passport"');
    expect(html).not.toContain('/passport/962b5538-d89a-42a7-8292-c243a15fea83');
    expect(html).not.toContain('target="_blank"');
  });

  it('renders nothing without a passport', () => {
    expect(render(null)).toBe('');
    expect(render({ ...base, has_passport: false })).toBe('');
  });

  it('omits the badge chip when the student has no badge', () => {
    const html = render({ ...base, has_badge: false });
    expect(html).not.toContain('شارة المؤثر');
  });
});
