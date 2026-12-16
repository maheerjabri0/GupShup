/**
 * Authenticated API client wrapper.
 * Automatically attaches a fresh Firebase ID token when signed in via Firebase Auth
 * AND sends `credentials: 'include'` + `X-Requested-With: AlgoChat` for HttpOnly
 * session cookies.
 */
import type {
  ChatMessage,
  ConversationSummary,
  NetworkGraphPayload,
  OwnProfile,
  PublicProfile,
  SharedMediaItem,
  SyncPayload,
  WsTicketResponse,
} from '../types/index.ts';
import { auth } from './firebase.ts';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'AlgoChat');

  const firebaseUser = auth.currentUser;
  if (firebaseUser) {
    try {
      const token = await firebaseUser.getIdToken();
      headers.set('Authorization', `Bearer ${token}`);
    } catch {
      // Fall through to cookie session if available.
    }
  }

  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? ((await response.json()) as Record<string, unknown>) : null;

  if (!response.ok) {
    const message =
      (payload && typeof payload['error'] === 'string' && payload['error']) ||
      `Request failed (${response.status}).`;
    const code = payload && typeof payload['code'] === 'string' ? payload['code'] : undefined;
    throw new ApiError(message, response.status, code);
  }

  return (payload ?? {}) as T;
}

export const api = {
  getMe: () =>
    apiFetch<
      | { needsProfile: false; profile: OwnProfile }
      | {
          needsProfile: true;
          prefill: { email: string; fullName: string; avatarUrl: string | null };
        }
    >('/api/auth/me'),

  checkUsername: (username: string) =>
    apiFetch<{ available: boolean; reason?: string }>(
      `/api/auth/check-username?username=${encodeURIComponent(username)}`,
    ),

  register: (body: { fullName: string; username: string; email: string; password: string }) =>
    apiFetch<{ profile: OwnProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  login: (body: { identifier: string; password: string }) =>
    apiFetch<{ profile: OwnProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  completeProfile: (body: { fullName: string; username: string; bio?: string }) =>
    apiFetch<{ profile: OwnProfile }>('/api/auth/complete-profile', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  forgotPassword: (email: string) =>
    apiFetch<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  createWsTicket: () => apiFetch<WsTicketResponse>('/api/ws-ticket', { method: 'POST' }),

  pingPresence: () => apiFetch<{ ok: boolean }>('/api/presence/ping', { method: 'POST' }),

  sync: (conversationId?: string | null) =>
    apiFetch<SyncPayload>(
      `/api/sync${conversationId ? `?conversationId=${encodeURIComponent(conversationId)}` : ''}`,
    ),

  sendTyping: (conversationId: string, isTyping: boolean) =>
    apiFetch<{ ok: boolean }>(`/api/conversations/${conversationId}/typing`, {
      method: 'POST',
      body: JSON.stringify({ isTyping }),
    }),

  updateProfile: (body: { fullName?: string; username?: string; bio?: string }) =>
    apiFetch<{ profile: OwnProfile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append('avatar', file);
    return apiFetch<{ profile: OwnProfile; avatarUrl: string }>('/api/profile/avatar', {
      method: 'POST',
      body: form,
    });
  },

  removeAvatar: () =>
    apiFetch<{ profile: OwnProfile }>('/api/profile/avatar', { method: 'DELETE' }),

  searchUsers: (q: string) =>
    apiFetch<{ users: PublicProfile[]; durationMs: number }>(
      `/api/users/search?q=${encodeURIComponent(q)}`,
    ),

  getDirectory: () => apiFetch<{ users: PublicProfile[] }>('/api/users/directory'),

  getUserProfile: (id: string) => apiFetch<{ user: PublicProfile }>(`/api/users/${id}`),

  getBlockedUsers: () => apiFetch<{ users: PublicProfile[] }>('/api/blocks'),

  blockUser: (userId: string) =>
    apiFetch<{ ok: boolean }>('/api/blocks', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),

  unblockUser: (userId: string) =>
    apiFetch<{ ok: boolean }>(`/api/blocks/${userId}`, { method: 'DELETE' }),

  getConversations: () => apiFetch<{ conversations: ConversationSummary[] }>('/api/conversations'),

  openConversation: (targetUserId: string) =>
    apiFetch<{ conversationId: string; conversation: ConversationSummary | null }>(
      '/api/conversations',
      {
        method: 'POST',
        body: JSON.stringify({ targetUserId }),
      },
    ),

  getMessages: (conversationId: string, q?: string) =>
    apiFetch<{ messages: ChatMessage[] }>(
      `/api/conversations/${conversationId}/messages${q ? `?q=${encodeURIComponent(q)}` : ''}`,
    ),

  getSharedMedia: (conversationId: string) =>
    apiFetch<{ media: SharedMediaItem[] }>(`/api/conversations/${conversationId}/media`),

  uploadAttachment: (conversationId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiFetch<{
      attachmentUrl: string;
      attachmentName: string;
      attachmentMime: string;
      attachmentSize: number;
      messageType: 'image' | 'file';
    }>(`/api/conversations/${conversationId}/attachments`, {
      method: 'POST',
      body: form,
    });
  },

  sendMessage: (
    conversationId: string,
    body: {
      content?: string;
      messageType?: 'text' | 'image' | 'file';
      attachmentUrl?: string | null;
      attachmentName?: string | null;
      attachmentMime?: string | null;
      attachmentSize?: number | null;
      replyToMessageId?: string | null;
    },
  ) =>
    apiFetch<{ message: ChatMessage }>(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  markRead: (conversationId: string) =>
    apiFetch<{ readAt: string; messageIds: string[] }>(`/api/conversations/${conversationId}/read`, {
      method: 'POST',
    }),

  deleteMessage: (messageId: string) =>
    apiFetch<{ ok: boolean }>(`/api/messages/${messageId}`, { method: 'DELETE' }),

  getNetworkGraph: () => apiFetch<NetworkGraphPayload>('/api/network/graph'),
};
