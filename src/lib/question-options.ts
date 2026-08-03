/**
 * Answer-option handling for the add/edit question dialog.
 *
 * A question with no options of its own falls back to its domain's options, and
 * failing that its assessment's — see Assessment::options() on the API. The
 * dialog lets the admin choose between inheriting that scale and overriding it
 * with question-specific rows; these helpers hold the decision so it can be
 * tested without rendering the dialog.
 */

/** A row in the question-options editor. */
export interface FormOption {
  text_ar: string;
  text_en: string;
  weight: number;
  type: 'positive' | 'negative';
}

/** An option belonging to the assessment or domain this question inherits from. */
export interface InheritedOption {
  id: number;
  text_ar: string;
  text_en?: string;
  weight: number;
  type: 'positive' | 'negative';
  order: number;
}

/**
 * The starting rows when there is no scale to copy: a five-point positive
 * Likert, highest first.
 *
 * A function rather than a const — a shared array would be mutated in place by
 * the editor and leak one dialog's edits into the next one opened.
 */
export const DEFAULT_BLANK_OPTIONS = (): FormOption[] => [
  { text_ar: '', text_en: '', weight: 5, type: 'positive' },
  { text_ar: '', text_en: '', weight: 4, type: 'positive' },
  { text_ar: '', text_en: '', weight: 3, type: 'positive' },
  { text_ar: '', text_en: '', weight: 2, type: 'positive' },
  { text_ar: '', text_en: '', weight: 1, type: 'positive' },
];

/**
 * Copy an inherited scale into editable rows.
 *
 * Positive group first, then negative, each by `order` — the sequence the
 * assessment options dialog on /admin/assessments lists them in, so the copy
 * reads the way the admin configured it. Rows are fresh objects: editing the
 * copy must not touch the panel still rendering the inherited scale.
 */
export function inheritedToFormOptions(items: InheritedOption[]): FormOption[] {
  const rank = (o: InheritedOption) => (o.type === 'negative' ? 1 : 0);

  return [...items]
    .sort((a, b) => rank(a) - rank(b) || a.order - b.order)
    .map((o) => ({
      text_ar: o.text_ar,
      text_en: o.text_en ?? '',
      weight: o.weight,
      type: o.type,
    }));
}

/**
 * Whether the "own options" toggle starts on.
 *
 * On when the question already carries its own rows (editing an override), and
 * on when there is nothing to inherit — with no fallback the question must
 * define its own scale, which is why the dialog hides the toggle in that case
 * rather than offering a switch that cannot be turned off.
 */
export function initialOwnOptions(questionOptionCount: number, inheritedCount: number): boolean {
  return questionOptionCount > 0 || inheritedCount === 0;
}
