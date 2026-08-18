/** Shared shapes for the 1:1 teacher ⇄ student chat. Mirrors ChatService::serializeMessage. */

export type ChatMessageType = 'text' | 'image' | 'file' | 'voice';

export interface ChatAttachment {
  url: string;
  name: string | null;
  mime: string | null;
  size: number | null;
}

export interface ChatMessage {
  id: number;
  conversation_id: number;
  type: ChatMessageType;
  body: string | null;
  attachment: ChatAttachment | null;
  duration_seconds: number | null;
  is_mine: boolean;
  /** Read receipt for my own messages — drives the ✓ → ✓✓ tick. */
  read: boolean;
  created_at: string;
  /** Client-only: an optimistic bubble that has not been confirmed by the server yet. */
  pending?: boolean;
}

export interface ChatContact {
  id: number;
  name: string;
}

/** One row of the teacher's roster — every assigned student, thread or not. */
export interface ChatConversationRow {
  student: ChatContact;
  last_message: {
    preview: string;
    type: ChatMessageType;
    is_mine: boolean;
    created_at: string;
  } | null;
  unread_count: number;
  last_message_at: string | null;
}
