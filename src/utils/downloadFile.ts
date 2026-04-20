/**
 * Trigger a browser download from a Blob.
 *
 * The Laravel API client returns `{ blob, filename }` from
 * `laravelDownload`; this helper turns that into an actual file save.
 * Cleans up the temporary object URL afterwards.
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    // Defer revoke so the click handler has time to flush.
    setTimeout(() => URL.revokeObjectURL(url), 100);
  }
}
