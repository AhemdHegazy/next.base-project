import html2canvas from 'html2canvas';

/**
 * Client-side image downloads for the student passport & badge.
 *
 * The passport pages are rasterized from their live DOM nodes (so the Arabic
 * overlay lands exactly where the on-screen preview — and therefore the mPDF
 * PDF — puts it). The badge is composited on a bare `<canvas>` so it works even
 * when the badge art is a remote URL. Web fonts are awaited before rasterizing
 * so downloaded images use the same Arabic faces as the rest of the app.
 */

/** Trigger a browser download for a data/object URL. */
function triggerDownload(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Load an image cross-origin so it can be drawn onto a canvas without tainting it. */
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`فشل تحميل الصورة: ${src}`));
    img.src = src;
  });
}

/**
 * Screenshot a DOM node to a PNG and download it. Uses scale:2 for a crisp
 * export and a transparent background so the rounded card edges stay clean.
 */
export async function downloadNodeAsPng(node: HTMLElement, filename: string): Promise<void> {
  await document.fonts.ready;
  const canvas = await html2canvas(node, {
    useCORS: true,
    scale: 2,
    backgroundColor: null,
    logging: false,
  });
  triggerDownload(canvas.toDataURL('image/png'), filename);
}

/**
 * Composite the badge image with the student's name written in bold beneath it
 * onto a single PNG and download it. Draws on a white background so the result
 * is readable/printable even when the badge art is transparent.
 */
export async function downloadBadgeWithName(
  badgeUrl: string,
  name: string,
  filename: string,
): Promise<void> {
  await document.fonts.ready;

  const img = await loadImage(badgeUrl);
  const iw = img.naturalWidth || 512;
  const ih = img.naturalHeight || 512;

  const scale = 2; // crisp export
  const fontPx = Math.round(iw * 0.09);
  const padY = Math.round(iw * 0.05);
  const nameAreaH = fontPx + padY * 2;

  // Make sure the exact face/size/weight is rasterized before we paint text.
  try {
    await document.fonts.load(`bold ${fontPx}px "Amiri"`);
  } catch {
    /* fall through to the stack in ctx.font */
  }

  const canvas = document.createElement('canvas');
  canvas.width = iw * scale;
  canvas.height = (ih + nameAreaH) * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('تعذّر إنشاء الصورة');
  ctx.scale(scale, scale);

  // White background + badge centered at the top.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, iw, ih + nameAreaH);
  ctx.drawImage(img, 0, 0, iw, ih);

  // Student name centered beneath the badge.
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1a1a1a';
  ctx.font = `bold ${fontPx}px "Amiri", "Tajawal", sans-serif`;
  ctx.fillText(name || '', iw / 2, ih + nameAreaH / 2, iw * 0.94);

  triggerDownload(canvas.toDataURL('image/png'), filename);
}
