/**
 * Client-side image compression.
 *
 * Resizes oversized images to a reasonable max width and re-encodes
 * them as JPEG with a chosen quality. Returns the original File when
 * the compressed output is not actually smaller (i.e. the input was
 * already small / efficiently encoded) so we never make uploads worse.
 *
 * Intentionally has no framework dependencies so it's usable from any
 * React component or hook. The existing `ui/image-upload.tsx` ships
 * its own inline copy for historical reasons — when that component is
 * next touched it should migrate to this helper.
 */

export interface CompressImageOptions {
  /** Pixels. Larger images get scaled down proportionally. Default 1200. */
  maxWidth?: number;
  /** JPEG quality 0–1. Default 0.85. */
  quality?: number;
  /** Output filename (the original name is reused by default). */
  outputName?: string;
}

export async function compressImage(
  file: File,
  { maxWidth = 1200, quality = 0.85, outputName }: CompressImageOptions = {},
): Promise<File> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    img.onload = () => {
      let { width, height } = img;

      if (width > maxWidth) {
        height = (height * maxWidth) / width;
        width = maxWidth;
      }

      canvas.width = width;
      canvas.height = height;

      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        blob => {
          if (!blob) {
            resolve(file);
            return;
          }
          const compressed = new File([blob], outputName ?? file.name, {
            type: 'image/jpeg',
            lastModified: Date.now(),
          });
          // Only use the compressed version if it's actually smaller —
          // otherwise we'd be upgrading a small PNG to a bigger JPEG.
          resolve(compressed.size < file.size ? compressed : file);
        },
        'image/jpeg',
        quality,
      );
    };

    img.onerror = () => reject(new Error('Failed to load image for compression.'));
    img.src = URL.createObjectURL(file);
  });
}
