import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.ts';
import type {
  ChatMessage,
  ConversationSummary,
  WsClientEvent,
  WsServerEvent,
} from '../types/index.ts';

interface UseRealtimeOptions {
  enabled: boolean;
  currentUserId: string;
  activeConversationId: string | null;
  onEvent: (event: WsServerEvent) => void;
  onReconnect?: () => void;
  onSyncConversations?: (conversations: ConversationSummary[]) => void;
  onSyncMessages?: (conversationId: string, messages: ChatMessage[]) => void;
}

const DEFAULT_POLL_INTERVAL_MS = 3_000;
const MIN_POLL_INTERVAL_MS = 2_500;
const TYPING_THROTTLE_MS = 2_500;

/**
 * Connects to AlgoChat's authenticated WebSocket server (`/ws`) using a
 * single-use 30-second ticket from `POST /api/ws-ticket`. When hosted on a
 * serverless platform without persistent WebSockets (such as Netlify Functions),
 * automatically switches to visibility-aware HTTP polling via `GET /api/sync`.
 */
export function useRealtime({
  enabled,
  currentUserId,
  activeConversationId,
  onEvent,
  onReconnect,
  onSyncConversations,
  onSyncMessages,
}: UseRealtimeOptions) {
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(() => new Set());
  const [connected, setConnected] = useState(false);
  const [transport, setTransport] = useState<'websocket' | 'polling'>('websocket');

  const socketRef = useRef<WebSocket | null>(null);
  const transportRef = useRef<'websocket' | 'polling'>('websocket');
  const activeConvIdRef = useRef<string | null>(activeConversationId);
  const currentUserIdRef = useRef(currentUserId);
  const onEventRef = useRef(onEvent);
  const onReconnectRef = useRef(onReconnect);
  const onSyncConversationsRef = useRef(onSyncConversations);
  const onSyncMessagesRef = useRef(onSyncMessages);
  const hasConnectedOnce = useRef(false);
  const lastTypingSentRef = useRef<{ convId: string; isTyping: boolean; at: number } | null>(null);

  activeConvIdRef.current = activeConversationId;
  currentUserIdRef.current = currentUserId;
  onEventRef.current = onEvent;
  onReconnectRef.current = onReconnect;
  onSyncConversationsRef.current = onSyncConversations;
  onSyncMessagesRef.current = onSyncMessages;

  const sendEvent = useCallback((event: WsClientEvent) => {
    const ws = socketRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
      return;
    }

    if (transportRef.current === 'polling' && event.type === 'typing') {
      const now = Date.now();
      const prev = lastTypingSentRef.current;
      if (
        prev &&
        prev.convId === event.conversationId &&
        prev.isTyping === event.isTyping &&
        event.isTyping &&
        now - prev.at < TYPING_THROTTLE_MS
      ) {
        return;
      }
      lastTypingSentRef.current = {
        convId: event.conversationId,
        isTyping: event.isTyping,
        at: now,
      };
      void api.sendTyping(event.conversationId, event.isTyping).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      setOnlineUserIds(new Set());
      hasConnectedOnce.current = false;
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let pollTimer: number | null = null;
    let attempt = 0;
    let consecutivePreOpenFailures = 0;
    let pollingActive = false;
    let pollInFlight = false;
    let seededConversations = false;
    const knownLastMessageByConv = new Map<string, string | null>();
    const prevTypingByConv = new Map<string, boolean>();
    let pollIntervalMs = DEFAULT_POLL_INTERVAL_MS;

    const clearPollTimer = () => {
      if (pollTimer !== null) {
        window.clearTimeout(pollTimer);
        pollTimer = null;
      }
    };

    const scheduleNextPoll = (delay = pollIntervalMs) => {
      if (cancelled || !pollingActive) return;
      clearPollTimer();
      pollTimer = window.setTimeout(() => {
        void runPoll();
      }, delay);
    };

    const runPoll = async () => {
      if (cancelled || !pollingActive) return;
      if (document.visibilityState === 'hidden') {
        scheduleNextPoll(pollIntervalMs * 2);
        return;
      }
      if (pollInFlight) return;
      pollInFlight = true;

      const requestedConvId = activeConvIdRef.current;
      try {
        const snapshot = await api.sync(requestedConvId);
        if (cancelled || !pollingActive) return;

        setConnected(true);
        setOnlineUserIds(new Set(snapshot.onlineUserIds));

        const syncedMessages =
          requestedConvId && requestedConvId === activeConvIdRef.current && snapshot.messages
            ? snapshot.messages
            : undefined;
        if (requestedConvId && syncedMessages) {
          onSyncMessagesRef.current?.(requestedConvId, syncedMessages);
        }

        if (seededConversations) {
          const messageById = new Map<string, ChatMessage>();
          if (syncedMessages) {
            for (const m of syncedMessages) messageById.set(m.id, m);
          }

          for (const conv of snapshot.conversations) {
            const latest = conv.lastMessage;
            const prevId = knownLastMessageByConv.get(conv.id) ?? null;
            if (latest && latest.id !== prevId && latest.senderId !== currentUserIdRef.current) {
              const fullMessage: ChatMessage = messageById.get(latest.id) ?? {
                id: latest.id,
                conversationId: conv.id,
                senderId: latest.senderId,
                content: latest.content,
                messageType: latest.messageType,
                attachmentUrl: null,
                attachmentName: latest.attachmentName,
                attachmentMime: null,
                attachmentSize: null,
                createdAt: latest.createdAt,
                readAt: latest.readAt,
                replyToMessageId: null,
              };
              onEventRef.current({
                type: 'message:new',
                message: fullMessage,
                sender: conv.peer,
              });
            }
          }
        } else {
          seededConversations = true;
        }

        knownLastMessageByConv.clear();
        for (const conv of snapshot.conversations) {
          knownLastMessageByConv.set(conv.id, conv.lastMessage?.id ?? null);
        }

        onSyncConversationsRef.current?.(snapshot.conversations);

        if (requestedConvId && snapshot.typingUserIds !== undefined) {
          const isTyping = snapshot.typingUserIds.length > 0;
          const wasTyping = prevTypingByConv.get(requestedConvId) ?? false;
          if (isTyping || wasTyping) {
            prevTypingByConv.set(requestedConvId, isTyping);
            onEventRef.current({
              type: 'typing:update',
              conversationId: requestedConvId,
              userId: snapshot.typingUserIds[0] ?? 'peer',
              isTyping,
            });
          }
        }
      } catch {
        // Keep retrying smoothly on transient network/cold-start errors.
      } finally {
        pollInFlight = false;
        scheduleNextPoll(pollIntervalMs);
      }
    };

    const handleVisibilityChange = () => {
      if (pollingActive && document.visibilityState === 'visible') {
        clearPollTimer();
        void runPoll();
      }
    };

    const startPolling = (requestedInterval?: number) => {
      if (pollingActive || cancelled) return;
      pollingActive = true;
      pollIntervalMs = Math.max(MIN_POLL_INTERVAL_MS, requestedInterval ?? DEFAULT_POLL_INTERVAL_MS);
      transportRef.current = 'polling';
      setTransport('polling');
      setConnected(true);
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (heartbeatTimer !== null) {
        window.clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (socketRef.current) {
        socketRef.current.onclose = null;
        socketRef.current.onerror = null;
        socketRef.current.close();
        socketRef.current = null;
      }
      document.addEventListener('visibilitychange', handleVisibilityChange);
      void runPoll();
    };

    const connect = async () => {
      if (cancelled || pollingActive) return;
      try {
        const ticketRes = await api.createWsTicket();
        if (cancelled || pollingActive) return;

        if (!ticketRes.wsSupported || !ticketRes.ticket) {
          startPolling(ticketRes.pollIntervalMs);
          return;
        }

        transportRef.current = 'websocket';
        setTransport('websocket');
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws?ticket=${encodeURIComponent(ticketRes.ticket)}`;
        const ws = new WebSocket(wsUrl);
        socketRef.current = ws;
        let opened = false;

        ws.onopen = () => {
          if (cancelled) {
            ws.close();
            return;
          }
          opened = true;
          attempt = 0;
          consecutivePreOpenFailures = 0;
          setConnected(true);
          if (hasConnectedOnce.current) {
            onReconnectRef.current?.();
          }
          hasConnectedOnce.current = true;

          if (heartbeatTimer) window.clearInterval(heartbeatTimer);
          heartbeatTimer = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'ping' } satisfies WsClientEvent));
            }
          }, 25_000);
        };

        ws.onmessage = (evt) => {
          try {
            const parsed = JSON.parse(String(evt.data)) as WsServerEvent;
            if (parsed.type === 'presence:init') {
              setOnlineUserIds(new Set(parsed.onlineUserIds));
            } else if (parsed.type === 'presence:update') {
              setOnlineUserIds((prev) => {
                const next = new Set(prev);
                if (parsed.isOnline) next.add(parsed.userId);
                else next.delete(parsed.userId);
                return next;
              });
            }
            onEventRef.current(parsed);
          } catch {
            // Ignore malformed frames.
          }
        };

        ws.onclose = () => {
          setConnected(false);
          if (heartbeatTimer) {
            window.clearInterval(heartbeatTimer);
            heartbeatTimer = null;
          }
          if (cancelled || pollingActive) return;

          if (!opened && !hasConnectedOnce.current) {
            consecutivePreOpenFailures += 1;
            if (consecutivePreOpenFailures >= 2) {
              startPolling(DEFAULT_POLL_INTERVAL_MS);
              return;
            }
          }

          const delay = Math.min(15_000, 1000 * 2 ** Math.min(attempt, 4));
          attempt += 1;
          reconnectTimer = window.setTimeout(() => void connect(), delay);
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        if (!cancelled && !pollingActive) {
          const delay = Math.min(15_000, 2000 * 2 ** Math.min(attempt, 3));
          attempt += 1;
          reconnectTimer = window.setTimeout(() => void connect(), delay);
        }
      }
    };

    void connect();

    return () => {
      cancelled = true;
      pollingActive = false;
      clearPollTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (heartbeatTimer) window.clearInterval(heartbeatTimer);
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [enabled]);

  return { onlineUserIds, connected, transport, sendEvent };
}
