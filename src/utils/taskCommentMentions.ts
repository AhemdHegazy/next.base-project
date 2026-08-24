/**
 * Task-comment @mentions.
 *
 * The composer shows `@Name` only. The stored token is still
 * `@[Name](user-uuid)` so the API can notify the right person. Encoding
 * happens on submit, never in the textarea.
 */

export type MentionablePerson = {
  user_id: string;
  name: string;
};

/** What the composer inserts after a picker selection. */
export function mentionDisplayToken(name: string): string {
  return `@${name} `;
}

/**
 * Expand `@Name` in composer text to `@[Name](user-uuid)` for the API.
 *
 * Longer names are applied first so `@Ali Hassan` is not eaten by `@Ali`.
 * `preferredIds` wins when two mentionables share a display name — it is
 * filled from the picker so the person you chose is the one notified.
 */
export function encodeCommentMentions(
  displayText: string,
  mentionables: MentionablePerson[],
  preferredIds: Record<string, string> = {},
): string {
  const uniqueByName = new Map<string, MentionablePerson>();
  for (const person of mentionables) {
    if (!uniqueByName.has(person.name)) {
      uniqueByName.set(person.name, person);
    }
  }

  const ordered = [...uniqueByName.values()].sort((a, b) => b.name.length - a.name.length);

  let encoded = displayText;
  for (const person of ordered) {
    const id = preferredIds[person.name] ?? person.user_id;
    const escaped = person.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(^|[\\s])@${escaped}(?=$|[\\s.,!?;:])`, 'g');
    encoded = encoded.replace(pattern, `$1@[${person.name}](${id})`);
  }

  return encoded;
}
