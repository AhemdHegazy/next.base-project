/**
 * `data-field-error` is the anchor `handleFormError` scrolls to after a failed
 * save — in a tall dialog the offending field is often below the fold, so the
 * user saw only the toast and no reason for it.
 */
export function FieldError({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p data-field-error="" className="text-xs text-destructive mt-1 text-right">{msg}</p>;
}
