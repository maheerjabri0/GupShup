/**
 * AlgoChat full-stack Node server: mounts the shared Express REST API, attaches
 * the WebSocket real-time hub (`/ws`), and serves Vite dev middleware (or the
 * built `dist` bundle in production) on port 3000.
 */
import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { getConversationMemberIds, touchLastSeen } from './src/db/queries.ts';
import { generateOpaqueToken } from './src/middleware/auth.ts';
import { type RealtimeBridge, createApiApp, uuidSchema } from './src/server/createApp.ts';
import type { WsClientEvent, WsServerEvent } from './src/types/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

async function startServer() {
  /** Single-use short-lived WebSocket tickets issued by authenticated POST /api/ws-ticket */
  const wsTickets = new Map<string, { profileId: string; expiresAt: number }>();
  /** Connected sockets keyed by user profile UUID (supports multiple open tabs) */
  const userSockets = new Map<string, Set<WebSocket>>();

  const getOnlineUserIds = (): Set<string> => {
    const active = new Set<string>();
    for (const [uid, sockets] of userSockets.entries()) {
      if (sockets.size > 0) active.add(uid);
    }
    return active;
  };

  const sendToUser = (userId: string, event: WsServerEvent) => {
    const sockets = userSockets.get(userId);
    if (!sockets || sockets.size === 0) return;
    const payload = JSON.stringify(event);
    for (const sock of sockets) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(payload);
      }
    }
  };

  const sendToUsers = (userIds: string[], event: WsServerEvent, excludeUserId?: string) => {
    const payload = JSON.stringify(event);
    for (const uid of userIds) {
      if (uid === excludeUserId) continue;
      const sockets = userSockets.get(uid);
      if (!sockets) continue;
      for (const sock of sockets) {
        if (sock.readyState === WebSocket.OPEN) {
          sock.send(payload);
        }
      }
    }
  };

  const broadcastPresence = (userId: string, isOnline: boolean) => {
    const event: WsServerEvent = {
      type: 'presence:update',
      userId,
      isOnline,
      lastSeen: new Date().toISOString(),
    };
    const payload = JSON.stringify(event);
    for (const sockets of userSockets.values()) {
      for (const sock of sockets) {
        if (sock.readyState === WebSocket.OPEN) {
          sock.send(payload);
        }
      }
    }
  };

  const realtime: RealtimeBridge = {
    websocketEnabled: true,
    createWsTicket: (profileId: string) => {
      const ticket = generateOpaqueToken(24);
      wsTickets.set(ticket, {
        profileId,
        expiresAt: Date.now() + 30_000,
      });
      return ticket;
    },
    getOnlineUserIds,
    sendToUser,
    sendToUsers,
  };

  const app = createApiApp(realtime);
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

  wss.on('connection', (socket, req) => {
    const url = new URL(req.url || '/ws', 'http://localhost');
    const ticket = url.searchParams.get('ticket');
    if (!ticket) {
      socket.close(4001, 'Missing ticket');
      return;
    }

    const record = wsTickets.get(ticket);
    wsTickets.delete(ticket);
    if (!record || record.expiresAt < Date.now()) {
      socket.close(4001, 'Invalid or expired ticket');
      return;
    }

    const profileId = record.profileId;
    const existingSet = userSockets.get(profileId) ?? new Set<WebSocket>();
    const wasOffline = existingSet.size === 0;
    existingSet.add(socket);
    userSockets.set(profileId, existingSet);

    if (wasOffline) {
      void touchLastSeen(profileId);
      broadcastPresence(profileId, true);
    }

    const initEvent: WsServerEvent = {
      type: 'presence:init',
      onlineUserIds: Array.from(getOnlineUserIds()),
    };
    socket.send(JSON.stringify(initEvent));

    socket.on('message', async (raw) => {
      try {
        const parsed = JSON.parse(raw.toString()) as Partial<WsClientEvent>;
        if (parsed.type === 'ping') {
          socket.send(JSON.stringify({ type: 'pong' } satisfies WsServerEvent));
          return;
        }
        if (
          parsed.type === 'typing' &&
          typeof parsed.conversationId === 'string' &&
          uuidSchema.safeParse(parsed.conversationId).success &&
          typeof parsed.isTyping === 'boolean'
        ) {
          const members = await getConversationMemberIds(parsed.conversationId);
          if (!members.includes(profileId)) return;
          sendToUsers(
            members,
            {
              type: 'typing:update',
              conversationId: parsed.conversationId,
              userId: profileId,
              isTyping: parsed.isTyping,
            },
            profileId,
          );
        }
      } catch {
        // Ignore malformed client frames.
      }
    });

    socket.on('close', () => {
      const set = userSockets.get(profileId);
      if (!set) return;
      set.delete(socket);
      if (set.size === 0) {
        userSockets.delete(profileId);
        void touchLastSeen(profileId);
        broadcastPresence(profileId, false);
      }
    });
  });

  // Periodically sweep expired unused WebSocket tickets.
  const ticketSweep = setInterval(() => {
    const now = Date.now();
    for (const [token, entry] of wsTickets.entries()) {
      if (entry.expiresAt < now) wsTickets.delete(token);
    }
  }, 60_000);
  ticketSweep.unref();

  // ---------------- Vite / Static Frontend ----------------
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`AlgoChat server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AlgoChat server:', err);
  process.exit(1);
});
