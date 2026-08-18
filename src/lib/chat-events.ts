/**
 * A one-line bus between the thread and the header badge. The thread knows the
 * moment it marks messages read; the badge is mounted elsewhere in the layout.
 * Rather than lift chat state into a provider, the thread just says "recount".
 */
export const CHAT_UNREAD_REFRESH_EVENT = 'chat-unread-refresh';

export const requestChatUnreadRefresh = (): void => {
  window.dispatchEvent(new Event(CHAT_UNREAD_REFRESH_EVENT));
};
