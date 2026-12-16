import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.ts';
import type { WsClientEvent, WsServerEvent } from '../types/index.ts';

interface UseRealtimeOptions {
  enabled: boolean;
  onEvent: (event: WsServerEvent) => void;
  onReconnect?: () => void;
}

/**
 * Connects to AlgoChat's authenticated WebSocket server (`/ws`) using a
 * single-use 30-second ticket from `POST /api/ws-ticket`. Automatically
 * reconnects with bounded exponential backoff and sends periodic heartbeats.
 */
export function useRealtime({ enabled, onEvent, onReconnect }: UseRealtimeOptions) {
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(() => new Set());
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const onEventRef = useRef(onEvent);
  const onReconnectRef = useRef(onReconnect);
  const hasConnectedOnce = useRef(false);

  onEventRef.current = onEvent;
  onReconnectRef.current = onReconnect;

  const sendEvent = useCallback((event: WsClientEvent) => {
    const ws = socketRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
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
    let attempt = 0;

    const connect = async () => {
      if (cancelled) return;
      try {
        const { ticket } = await api.createWsTicket();
        if (cancelled) return;

        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws?ticket=${encodeURIComponent(ticket)}`;
        const ws = new WebSocket(wsUrl);
        socketRef.current = ws;

        ws.onopen = () => {
          if (cancelled) {
            ws.close();
            return;
          }
          attempt = 0;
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
          if (!cancelled) {
            const delay = Math.min(15_000, 1000 * 2 ** Math.min(attempt, 4));
            attempt += 1;
            reconnectTimer = window.setTimeout(() => void connect(), delay);
          }
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        if (!cancelled) {
          const delay = Math.min(15_000, 2000 * 2 ** Math.min(attempt, 3));
          attempt += 1;
          reconnectTimer = window.setTimeout(() => void connect(), delay);
        }
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (heartbeatTimer) window.clearInterval(heartbeatTimer);
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [enabled]);

  return { onlineUserIds, connected, sendEvent };
}
