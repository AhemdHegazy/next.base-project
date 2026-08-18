import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ReflectionResultsBarChart,
  truncateChartLabel,
} from './ReflectionResultsChart';

describe('truncateChartLabel', () => {
  it('keeps short Arabic labels intact', () => {
    expect(truncateChartLabel('القيادة', 18)).toBe('القيادة');
  });

  it('truncates long labels so they fit beside the bars instead of overlapping the axis', () => {
    const full = 'البحث واستخدام البيانات';
    expect(truncateChartLabel(full, 12)).toBe(`${full.slice(0, 12)}…`);
  });
});

describe('ReflectionResultsBarChart', () => {
  const rows = [
    { name: 'المهارات الرقمية', value: 62, color: '#c75d5d' },
    { name: 'البحث واستخدام البيانات', value: 76, color: '#2f8f89' },
  ];

  it('opts out of the RTL dialog so axis labels sit in a dedicated gutter', () => {
    const html = renderToStaticMarkup(
      createElement(ReflectionResultsBarChart, { data: rows, labelWidth: 176 }),
    );

    expect(html).toContain('dir="ltr"');
    expect(html).toContain('data-label-side="right"');
  });
});
