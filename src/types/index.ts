/**
 * Shared TypeScript interfaces used across AlgoChat's frontend, backend API,
 * WebSocket events, and live DSA modules.
 */

export interface PublicProfile {
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string | null;
  bio: string;
  lastSeen: string;
  createdAt: string;
  isOnline?: boolean;
  isBlocked?: boolean;
  isBlockedBy?: boolean;
}

export interface OwnProfile extends PublicProfile {
  email: string;
  emailVerified: boolean;
  authProvider: 'firebase' | 'password' | 'both';
}

export interface ReplyPreview {
  id: string;
  senderId: string;
  senderUsername: string;
  content: string;
  messageType: 'text' | 'image' | 'file';
  attachmentName: string | null;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  messageType: 'text' | 'image' | 'file';
  attachmentUrl: string | null;
  attachmentName: string | null;
  attachmentMime: string | null;
  attachmentSize: number | null;
  createdAt: string;
  readAt: string | null;
  replyToMessageId: string | null;
  replyTo?: ReplyPreview | null;
}

export interface ConversationSummary {
  id: string;
  createdAt: string;
  updatedAt: string;
  peer: PublicProfile;
  lastMessage: {
    id: string;
    senderId: string;
    content: string;
    messageType: 'text' | 'image' | 'file';
    attachmentName: string | null;
    createdAt: string;
    readAt: string | null;
  } | null;
  unreadCount: number;
}

export interface SharedMediaItem {
  id: string;
  messageId: string;
  messageType: 'image' | 'file';
  attachmentUrl: string;
  attachmentName: string;
  attachmentMime: string;
  attachmentSize: number;
  createdAt: string;
  senderId: string;
}

export interface NetworkGraphPayload {
  nodes: Array<{
    id: string;
    username: string;
    fullName: string;
    avatarUrl: string | null;
    isOnline: boolean;
  }>;
  edges: Array<[string, string]>;
}

export type AppRoute =
  | { section: 'chats'; conversationId?: string | null }
  | { section: 'search' }
  | { section: 'dsa'; tab: DsaLabTab }
  | { section: 'settings' }
  | { section: 'project' };

export type DsaLabTab =
  | 'hashmap'
  | 'trie'
  | 'graph'
  | 'queue'
  | 'stack'
  | 'sorting';

export type SortingAlgorithmKey =
  | 'bubble'
  | 'selection'
  | 'insertion'
  | 'merge'
  | 'quick';

/** Server -> Client WebSocket events */
export type WsServerEvent =
  | { type: 'presence:init'; onlineUserIds: string[] }
  | { type: 'presence:update'; userId: string; isOnline: boolean; lastSeen: string }
  | { type: 'message:new'; message: ChatMessage; sender: PublicProfile }
  | { type: 'message:deleted'; conversationId: string; messageId: string }
  | { type: 'message:read'; conversationId: string; readerId: string; readAt: string; messageIds: string[] }
  | { type: 'typing:update'; conversationId: string; userId: string; isTyping: boolean }
  | { type: 'conversation:updated'; conversationId: string }
  | { type: 'block:updated'; userId: string; blocked: boolean }
  | { type: 'pong' };

/** Client -> Server WebSocket events */
export type WsClientEvent =
  | { type: 'typing'; conversationId: string; isTyping: boolean }
  | { type: 'ping' };

export interface WsTicketResponse {
  ticket: string | null;
  wsSupported: boolean;
  pollIntervalMs?: number;
}

export interface SyncPayload {
  serverTime: string;
  onlineUserIds: string[];
  conversations: ConversationSummary[];
  messages?: ChatMessage[];
  typingUserIds?: string[];
}

export interface QueuedMessageEvent {
  id: string;
  direction: 'outgoing' | 'incoming' | 'notification';
  conversationId?: string;
  label: string;
  preview: string;
  timestamp: string;
}

export interface NavigationHistoryEntry {
  id: string;
  label: string;
  route: AppRoute;
  timestamp: string;
  kind: 'navigation' | 'action';
}
