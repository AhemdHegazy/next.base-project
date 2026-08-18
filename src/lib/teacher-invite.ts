/** Public student join URL for a teacher's invite code. */
export function teacherInviteUrl(code: string): string {
  return `${window.location.origin}/join/${code}`;
}

export async function copyTeacherInviteLink(code: string): Promise<void> {
  await navigator.clipboard.writeText(teacherInviteUrl(code));
}
