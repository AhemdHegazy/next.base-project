import { useCallback, useRef, useState } from 'react';
import { JOURNEY_SLIDES } from '@/components/journey/activityHotspots';

/**
 * Dev-only positioning tool. Draw a rectangle on any slide with the mouse and it
 * prints `{ top, right, width, height }` as copy-ready percentages — the exact
 * shape `activityHotspots.ts` expects. Ten minutes here saves hours of guessing,
 * and it's reused for every slide as we roll the pattern out.
 *
 * Right-origin math (RTL): a box is stored as distances from the top and RIGHT
 * edges, so the same numbers drive both this preview and the real field overlay.
 */

interface Box {
  top: number;
  right: number;
  width: number;
  height: number;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const r1 = (n: number) => Math.round(n * 10) / 10;
const pct = (n: number) => `${r1(n)}%`;

/** left% is what CSS needs internally; we surface right% (the RTL origin). */
const leftOf = (b: Box) => 100 - b.right - b.width;

export default function HotspotEditorPage() {
  const frameRef = useRef<HTMLDivElement>(null);
  const [slide, setSlide] = useState(JOURNEY_SLIDES[2]); // slide-03 = community_forum
  const [box, setBox] = useState<Box | null>(null);
  const [previewField, setPreviewField] = useState(true);
  const [copied, setCopied] = useState(false);

  const drag = useRef<{ startXpct: number; startYpct: number } | null>(null);

  const toPct = useCallback((clientX: number, clientY: number) => {
    const rect = frameRef.current!.getBoundingClientRect();
    return {
      x: clamp(((clientX - rect.left) / rect.width) * 100, 0, 100),
      y: clamp(((clientY - rect.top) / rect.height) * 100, 0, 100),
    };
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const { x, y } = toPct(e.clientX, e.clientY);
    drag.current = { startXpct: x, startYpct: y };
    setBox({ top: y, right: 100 - x, width: 0, height: 0 });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const { x, y } = toPct(e.clientX, e.clientY);
    const { startXpct, startYpct } = drag.current;
    const left = Math.min(startXpct, x);
    const top = Math.min(startYpct, y);
    const width = Math.abs(x - startXpct);
    const height = Math.abs(y - startYpct);
    setBox({ top, right: 100 - left - width, width, height });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    drag.current = null;
    (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
  };

  const rounded: Box | null = box && { top: r1(box.top), right: r1(box.right), width: r1(box.width), height: r1(box.height) };

  const snippet = rounded
    ? `box: { top: '${pct(rounded.top)}', right: '${pct(rounded.right)}', width: '${pct(rounded.width)}', height: '${pct(rounded.height)}' }`
    : '';

  const copy = async () => {
    if (!snippet) return;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      /* clipboard blocked — the value is on screen to copy by hand */
    }
  };

  const setField = (key: keyof Box, value: string) => {
    const num = clamp(Number(value) || 0, 0, 100);
    setBox((prev) => ({ ...(prev ?? { top: 0, right: 0, width: 20, height: 20 }), [key]: num }));
  };

  return (
    <div dir="rtl" className="min-h-screen bg-neutral-100 p-6 text-neutral-800">
      <div className="mx-auto max-w-6xl space-y-4">
        <header className="space-y-1">
          <h1 className="text-lg font-bold">أداة تحديد المواضع — Hotspot Editor</h1>
          <p className="text-sm text-neutral-500">
            اسحب بالماوس فوق الصورة لرسم مستطيل. القيم تظهر بالنسب المئوية جاهزة للّصق في
            <code className="mx-1 rounded bg-neutral-200 px-1">activityHotspots.ts</code>. (صفحة تطوير فقط)
          </p>
        </header>

        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          {/* The slide + drawing surface */}
          <div>
            <div
              ref={frameRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              className="relative w-full cursor-crosshair touch-none select-none overflow-hidden rounded-xl border border-neutral-300 shadow-sm"
              style={{ aspectRatio: '16 / 9', backgroundImage: `url(${slide.src})`, backgroundSize: 'cover' }}
            >
              {box && (
                <div
                  className="absolute border-2 border-emerald-500 bg-emerald-400/20"
                  style={{ top: pct(box.top), right: pct(box.right), width: pct(box.width), height: pct(box.height) }}
                >
                  {previewField && (
                    <textarea
                      dir="rtl"
                      placeholder="اكتب هنا…"
                      onPointerDown={(e) => e.stopPropagation()}
                      className="hotspot-preview-field h-full w-full resize-none bg-transparent p-2 text-[#3a3320] outline-none placeholder:text-[#3a3320]/40"
                    />
                  )}
                </div>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              <label className="flex items-center gap-2">
                <span className="text-neutral-500">الشريحة:</span>
                <select
                  value={slide.id}
                  onChange={(e) => setSlide(JOURNEY_SLIDES.find((s) => s.id === e.target.value)!)}
                  className="rounded-md border border-neutral-300 bg-white px-2 py-1"
                >
                  {JOURNEY_SLIDES.map((s) => (
                    <option key={s.id} value={s.id}>{s.id}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={previewField} onChange={(e) => setPreviewField(e.target.checked)} />
                <span>معاينة الحقل الشفاف</span>
              </label>
              <button
                type="button"
                onClick={() => setBox(null)}
                className="rounded-md border border-neutral-300 bg-white px-3 py-1 hover:bg-neutral-50"
              >
                مسح
              </button>
            </div>
          </div>

          {/* Readout + fine-tune */}
          <aside className="space-y-4">
            <div className="rounded-xl border border-neutral-300 bg-white p-4">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-semibold">القيم</h2>
                <button
                  type="button"
                  onClick={copy}
                  disabled={!snippet}
                  className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-medium text-white disabled:opacity-40"
                >
                  {copied ? 'تم النسخ ✓' : 'نسخ'}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-lg bg-neutral-900 p-3 text-left text-xs leading-relaxed text-emerald-300" dir="ltr">
{snippet || '// ارسم مستطيلاً على الصورة'}
              </pre>
            </div>

            <div className="rounded-xl border border-neutral-300 bg-white p-4">
              <h2 className="mb-3 text-sm font-semibold">ضبط دقيق (%)</h2>
              <div className="grid grid-cols-2 gap-3">
                {(['top', 'right', 'width', 'height'] as const).map((k) => (
                  <label key={k} className="space-y-1">
                    <span className="block text-xs text-neutral-500" dir="ltr">{k}</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={rounded ? rounded[k] : ''}
                      onChange={(e) => setField(k, e.target.value)}
                      className="w-full rounded-md border border-neutral-300 px-2 py-1 text-sm"
                      dir="ltr"
                    />
                  </label>
                ))}
              </div>
              <p className="mt-3 text-xs text-neutral-400">
                {rounded ? `left = ${pct(leftOf(rounded))} (محسوبة)` : 'top/right من زوايا الصورة (أصل RTL).'}
              </p>
            </div>
          </aside>
        </div>
      </div>

      {/* Same focus wash the real field will use, so the preview matches the feel. */}
      <style>{`
        .hotspot-preview-field { transition: background-color 160ms ease, border-radius 160ms ease; }
        .hotspot-preview-field:focus { background-color: rgba(255,255,255,.25); border-radius: 8px; }
        @media (prefers-reduced-motion: reduce) { .hotspot-preview-field { transition: none; } }
      `}</style>
    </div>
  );
}
