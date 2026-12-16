/**
 * AlgoChat full-stack server: Express REST API + WebSocket real-time hub +
 * Vite dev middleware (or static `dist` bundle in production) on port 3000.
 */
import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import {
  blockUser,
  createMessage,
  createProfile,
  deleteOwnMessage,
  deleteSessionByHash,
  findAttachmentById,
  findProfileByEmail,
  findProfileByEmailOrUsername,
  findProfileById,
  getBlockRelations,
  getConversationMemberIds,
  getOrCreateDirectConversation,
  isBlockedBetween,
  isConversationMember,
  isEmailTaken,
  isUsernameTaken,
  linkFirebaseUidToProfile,
  listBlockedProfiles,
  listConversationMessages,
  listDirectoryProfiles,
  listSharedMedia,
  listUserConversations,
  markConversationRead,
  saveAttachment,
  searchProfiles,
  toOwnProfile,
  toPublicProfile,
  touchLastSeen,
  unblockUser,
  updateProfileFields,
} from './src/db/queries.ts';
import {
  type AuthenticatedRequest,
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  createRateLimiter,
  generateOpaqueToken,
  hashPassword,
  hashSessionToken,
  issueProfileSession,
  requireAuth,
  requireIdentity,
  verifyPassword,
} from './src/middleware/auth.ts';
import type { WsClientEvent, WsServerEvent } from './src/types/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024; // 4 MB

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const ALLOWED_ATTACHMENT_MIMES = new Set([
  ...ALLOWED_IMAGE_MIMES,
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

function hasValidImageMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/gif') {
    return buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38;
  }
  if (mime === 'image/webp') {
    return (
      buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  return false;
}

function sanitizeFileName(raw: string): string {
  const base = path.basename(raw || 'file').replace(/[^\w.\-() ]+/g, '_').trim();
  return base.slice(0, 120) || 'file';
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const uuidSchema = z.uuid();

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(80),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(USERNAME_PATTERN, 'Username must be 3–24 letters, numbers, or underscores.'),
  email: z.email('Please enter a valid email address.').max(160),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(2, 'Enter your email or username.').max(160),
  password: z.string().min(1, 'Enter your password.').max(128),
});

const completeProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(USERNAME_PATTERN, 'Username must be 3–24 letters, numbers, or underscores.'),
  bio: z.string().trim().max(240).optional().default(''),
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(USERNAME_PATTERN, 'Username must be 3–24 letters, numbers, or underscores.')
    .optional(),
  bio: z.string().trim().max(240).optional(),
});

const createConversationSchema = z.object({
  targetUserId: z.uuid(),
});

const sendMessageSchema = z.object({
  content: z.string().max(4000).optional().default(''),
  messageType: z.enum(['text', 'image', 'file']).default('text'),
  attachmentUrl: z.string().max(300).nullable().optional(),
  attachmentName: z.string().max(160).nullable().optional(),
  attachmentMime: z.string().max(120).nullable().optional(),
  attachmentSize: z.number().int().min(0).max(MAX_ATTACHMENT_BYTES).nullable().optional(),
  replyToMessageId: z.uuid().nullable().optional(),
});

const blockSchema = z.object({
  userId: z.uuid(),
});

const forgotPasswordSchema = z.object({
  email: z.email('Please enter a valid email address.').max(160),
});

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AVATAR_BYTES },
});

const attachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ATTACHMENT_BYTES },
});

function formatZodError(error: z.ZodError): string {
  return error.issues[0]?.message || 'Invalid input provided.';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(cookieParser());
  app.use(express.json({ limit: '256kb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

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

    // Initial presence snapshot for the newly connected socket.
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

  const authRateLimit = createRateLimiter(25, 15 * 60 * 1000);

  // ---------------- Health ----------------
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ---------------- Auth & Identity ----------------

  /** Returns current authenticated profile, or `needsProfile: true` after first Firebase sign-in. */
  app.get('/api/auth/me', requireIdentity, async (req: AuthenticatedRequest, res) => {
    try {
      if (req.profile) {
        if (req.firebaseUser?.email_verified && !req.profile.emailVerified) {
          const updated = await updateProfileFields(req.profile.id, { emailVerified: true });
          if (updated) req.profile = updated;
        }
        // Ensure Firebase-authenticated sessions also hold an HttpOnly cookie so
        // authenticated <img> avatars and attachment downloads work seamlessly.
        if (req.authMethod === 'firebase' && !req.cookies?.[SESSION_COOKIE_NAME]) {
          await issueProfileSession(res, req.profile.id);
        }
        res.json({ needsProfile: false, profile: toOwnProfile(req.profile, true) });
        return;
      }

      if (req.firebaseUser) {
        // Check if an existing password-based profile shares this verified email and link it.
        const email = req.firebaseUser.email?.trim().toLowerCase();
        if (email && req.firebaseUser.email_verified) {
          const existingByEmail = await findProfileByEmail(email);
          if (existingByEmail && !existingByEmail.firebaseUid) {
            const linked = await linkFirebaseUidToProfile(
              existingByEmail.id,
              req.firebaseUser.uid,
              true,
            );
            await issueProfileSession(res, linked.id);
            res.json({ needsProfile: false, profile: toOwnProfile(linked, true) });
            return;
          }
        }

        res.json({
          needsProfile: true,
          prefill: {
            email: email ?? '',
            fullName: req.firebaseUser.name ?? '',
            avatarUrl:
              typeof req.firebaseUser.picture === 'string' &&
              isValidHttpUrl(req.firebaseUser.picture)
                ? req.firebaseUser.picture
                : null,
          },
        });
        return;
      }

      res.status(401).json({ error: 'Authentication required.' });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  /** Checks username availability for authenticated users (and rate-limited signup). */
  app.get('/api/auth/check-username', authRateLimit, async (req, res) => {
    const raw = typeof req.query['username'] === 'string' ? req.query['username'] : '';
    const normalized = raw.trim().toLowerCase().replace(/^@+/, '');
    if (!USERNAME_PATTERN.test(normalized)) {
      res.json({ available: false, reason: 'Use 3–24 lowercase letters, numbers, or underscores.' });
      return;
    }
    try {
      const taken = await isUsernameTaken(normalized);
      res.json({ available: !taken });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  /** Completes profile creation after Firebase Google or Firebase Email/Password sign-up. */
  app.post('/api/auth/complete-profile', requireIdentity, async (req: AuthenticatedRequest, res) => {
    if (!req.firebaseUser) {
      res.status(400).json({ error: 'This step is only required for Firebase sign-in.' });
      return;
    }
    if (req.profile) {
      res.json({ profile: toOwnProfile(req.profile, true) });
      return;
    }

    const parsed = completeProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const email = req.firebaseUser.email?.trim().toLowerCase();
    if (!email) {
      res.status(400).json({ error: 'Your sign-in account must include an email address.' });
      return;
    }

    try {
      if (await isUsernameTaken(parsed.data.username)) {
        res.status(409).json({ error: 'That username is already taken.' });
        return;
      }
      if (await isEmailTaken(email)) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const avatarUrl =
        typeof req.firebaseUser.picture === 'string' && isValidHttpUrl(req.firebaseUser.picture)
          ? req.firebaseUser.picture
          : null;

      const created = await createProfile({
        firebaseUid: req.firebaseUser.uid,
        username: parsed.data.username,
        fullName: parsed.data.fullName,
        email,
        emailVerified: Boolean(req.firebaseUser.email_verified),
        avatarUrl,
        bio: parsed.data.bio,
      });

      await issueProfileSession(res, created.id);
      res.status(201).json({ profile: toOwnProfile(created, true) });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  /** Registers an email/username + password account using server-side scrypt hashing. */
  app.post('/api/auth/register', authRateLimit, async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const { fullName, username, email, password } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();

    try {
      if (await isUsernameTaken(username)) {
        res.status(409).json({ error: 'That username is already taken. Try another.' });
        return;
      }
      if (await isEmailTaken(normalizedEmail)) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const passwordHash = await hashPassword(password);
      const created = await createProfile({
        username,
        fullName,
        email: normalizedEmail,
        passwordHash,
        emailVerified: false,
      });

      await issueProfileSession(res, created.id);
      res.status(201).json({ profile: toOwnProfile(created, true) });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  /** Signs in with email or username + password against scrypt hash. */
  app.post('/api/auth/login', authRateLimit, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const { identifier, password } = parsed.data;
    try {
      const profile = await findProfileByEmailOrUsername(identifier);
      if (!profile || !profile.passwordHash) {
        res.status(401).json({ error: 'Invalid email/username or password.' });
        return;
      }

      const valid = await verifyPassword(password, profile.passwordHash);
      if (!valid) {
        res.status(401).json({ error: 'Invalid email/username or password.' });
        return;
      }

      await touchLastSeen(profile.id);
      await issueProfileSession(res, profile.id);
      res.json({ profile: toOwnProfile(profile, true) });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  /** Non-enumerating password reset notice endpoint when Firebase email reset is unavailable. */
  app.post('/api/auth/forgot-password', authRateLimit, async (req, res) => {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }
    res.json({
      message:
        'If an account matches that email, enable Email/Password in Firebase Console to send reset links directly, or sign in with Google.',
    });
  });

  /** Clears server-side session token and HttpOnly cookie. */
  app.post('/api/auth/logout', async (req, res) => {
    const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (typeof cookieToken === 'string' && cookieToken.length > 0) {
      await deleteSessionByHash(hashSessionToken(cookieToken));
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  /** Issues a 30-second single-use ticket for establishing a WebSocket connection. */
  app.post('/api/ws-ticket', requireAuth, (req: AuthenticatedRequest, res) => {
    const ticket = generateOpaqueToken(24);
    wsTickets.set(ticket, {
      profileId: req.profile!.id,
      expiresAt: Date.now() + 30_000,
    });
    res.json({ ticket });
  });

  // ---------------- Profiles ----------------

  app.patch('/api/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const me = req.profile!;
    try {
      if (parsed.data.username && parsed.data.username !== me.username) {
        if (await isUsernameTaken(parsed.data.username, me.id)) {
          res.status(409).json({ error: 'That username is already taken.' });
          return;
        }
      }

      const updated = await updateProfileFields(me.id, {
        fullName: parsed.data.fullName ?? me.fullName,
        username: parsed.data.username ?? me.username,
        bio: parsed.data.bio !== undefined ? parsed.data.bio : me.bio,
      });

      if (!updated) {
        res.status(404).json({ error: 'Profile not found.' });
        return;
      }
      res.json({ profile: toOwnProfile(updated, true) });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  app.post(
    '/api/profile/avatar',
    requireAuth,
    avatarUpload.single('avatar'),
    async (req: AuthenticatedRequest, res) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select an image file.' });
        return;
      }
      if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
        res.status(400).json({ error: 'Avatar must be PNG, JPEG, WebP, or GIF.' });
        return;
      }
      if (!hasValidImageMagicBytes(file.buffer, file.mimetype)) {
        res.status(400).json({ error: 'Uploaded file does not match its declared image type.' });
        return;
      }

      try {
        const stored = await saveAttachment({
          uploaderId: req.profile!.id,
          conversationId: null,
          fileName: sanitizeFileName(file.originalname),
          mimeType: file.mimetype,
          sizeBytes: file.size,
          dataBase64: file.buffer.toString('base64'),
        });
        const avatarUrl = `/api/attachments/${stored.id}`;
        const updated = await updateProfileFields(req.profile!.id, { avatarUrl });
        res.json({ profile: toOwnProfile(updated ?? req.profile!, true), avatarUrl });
      } catch (error) {
        res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
      }
    },
  );

  app.delete('/api/profile/avatar', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const updated = await updateProfileFields(req.profile!.id, { avatarUrl: null });
      res.json({ profile: toOwnProfile(updated ?? req.profile!, true) });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  // ---------------- User Search & Directory ----------------

  app.get('/api/users/search', requireAuth, async (req: AuthenticatedRequest, res) => {
    const q = typeof req.query['q'] === 'string' ? req.query['q'] : '';
    try {
      const online = getOnlineUserIds();
      const started = performance.now();
      const users = await searchProfiles(q, req.profile!.id, 30);
      const durationMs = Number((performance.now() - started).toFixed(2));
      res.json({
        users: users.map((u) => ({ ...u, isOnline: online.has(u.id) })),
        durationMs,
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  app.get('/api/users/directory', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const online = getOnlineUserIds();
      const users = await listDirectoryProfiles(req.profile!.id);
      res.json({
        users: users.map((u) => ({ ...u, isOnline: online.has(u.id) })),
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  app.get('/api/users/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!uuidSchema.safeParse(req.params['id']).success) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    try {
      const target = await findProfileById(req.params['id'] as string);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const blocks = await getBlockRelations(req.profile!.id);
      if (blocks.blockedBy.has(target.id)) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const online = getOnlineUserIds();
      res.json({
        user: toPublicProfile(target, {
          isOnline: online.has(target.id),
          isBlocked: blocks.blocked.has(target.id),
        }),
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  // ---------------- Blocking ----------------

  app.get('/api/blocks', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const users = await listBlockedProfiles(req.profile!.id);
      res.json({ users });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  app.post('/api/blocks', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = blockSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    if (parsed.data.userId === req.profile!.id) {
      res.status(400).json({ error: 'You cannot block yourself.' });
      return;
    }
    try {
      await blockUser(req.profile!.id, parsed.data.userId);
      sendToUser(parsed.data.userId, {
        type: 'block:updated',
        userId: req.profile!.id,
        blocked: true,
      });
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  app.delete('/api/blocks/:userId', requireAuth, async (req: AuthenticatedRequest, res) => {
    const targetId = req.params['userId'] as string;
    if (!uuidSchema.safeParse(targetId).success) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    try {
      await unblockUser(req.profile!.id, targetId);
      sendToUser(targetId, {
        type: 'block:updated',
        userId: req.profile!.id,
        blocked: false,
      });
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  // ---------------- Conversations & Messages ----------------

  app.get('/api/conversations', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const list = await listUserConversations(req.profile!.id, getOnlineUserIds());
      res.json({ conversations: list });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  app.post('/api/conversations', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = createConversationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid target user ID.' });
      return;
    }
    const targetId = parsed.data.targetUserId;
    if (targetId === req.profile!.id) {
      res.status(400).json({ error: 'You cannot start a conversation with yourself.' });
      return;
    }
    try {
      const target = await findProfileById(targetId);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      if (await isBlockedBetween(req.profile!.id, targetId)) {
        res.status(403).json({ error: 'Messaging is unavailable between these accounts.' });
        return;
      }
      const result = await getOrCreateDirectConversation(req.profile!.id, targetId);
      const online = getOnlineUserIds();
      const all = await listUserConversations(req.profile!.id, online);
      const summary = all.find((c) => c.id === result.id) ?? null;

      if (result.created) {
        sendToUser(targetId, { type: 'conversation:updated', conversationId: result.id });
      }
      res.status(result.created ? 201 : 200).json({ conversationId: result.id, conversation: summary });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  app.get('/api/conversations/:id/messages', requireAuth, async (req: AuthenticatedRequest, res) => {
    const conversationId = req.params['id'] as string;
    if (!uuidSchema.safeParse(conversationId).success) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }
    try {
      if (!(await isConversationMember(conversationId, req.profile!.id))) {
        res.status(403).json({ error: 'You do not have access to this conversation.' });
        return;
      }
      const q = typeof req.query['q'] === 'string' ? req.query['q'] : undefined;
      const list = await listConversationMessages(conversationId, q);
      res.json({ messages: list });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  app.get('/api/conversations/:id/media', requireAuth, async (req: AuthenticatedRequest, res) => {
    const conversationId = req.params['id'] as string;
    if (!uuidSchema.safeParse(conversationId).success) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }
    try {
      if (!(await isConversationMember(conversationId, req.profile!.id))) {
        res.status(403).json({ error: 'You do not have access to this conversation.' });
        return;
      }
      const media = await listSharedMedia(conversationId);
      res.json({ media });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  app.post(
    '/api/conversations/:id/attachments',
    requireAuth,
    attachmentUpload.single('file'),
    async (req: AuthenticatedRequest, res) => {
      const conversationId = req.params['id'] as string;
      if (!uuidSchema.safeParse(conversationId).success) {
        res.status(400).json({ error: 'Invalid conversation ID.' });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please choose a file to attach.' });
        return;
      }
      if (!ALLOWED_ATTACHMENT_MIMES.has(file.mimetype)) {
        res.status(400).json({
          error: 'Unsupported file type. Allowed: images, PDF, TXT, MD, CSV, JSON, ZIP, DOCX.',
        });
        return;
      }
      const isImage = ALLOWED_IMAGE_MIMES.has(file.mimetype);
      if (isImage && !hasValidImageMagicBytes(file.buffer, file.mimetype)) {
        res.status(400).json({ error: 'Image file content did not match its MIME type.' });
        return;
      }

      try {
        const members = await getConversationMemberIds(conversationId);
        if (!members.includes(req.profile!.id)) {
          res.status(403).json({ error: 'You do not have access to this conversation.' });
          return;
        }
        const peerId = members.find((m) => m !== req.profile!.id);
        if (peerId && (await isBlockedBetween(req.profile!.id, peerId))) {
          res.status(403).json({ error: 'You cannot send files in this conversation.' });
          return;
        }

        const safeName = sanitizeFileName(file.originalname);
        const stored = await saveAttachment({
          uploaderId: req.profile!.id,
          conversationId,
          fileName: safeName,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          dataBase64: file.buffer.toString('base64'),
        });

        res.status(201).json({
          attachmentUrl: `/api/attachments/${stored.id}`,
          attachmentName: safeName,
          attachmentMime: file.mimetype,
          attachmentSize: file.size,
          messageType: isImage ? 'image' : 'file',
        });
      } catch (error) {
        res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
      }
    },
  );

  app.post('/api/conversations/:id/messages', requireAuth, async (req: AuthenticatedRequest, res) => {
    const conversationId = req.params['id'] as string;
    if (!uuidSchema.safeParse(conversationId).success) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }

    const parsed = sendMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const content = parsed.data.content.trim();
    const attachmentUrl = parsed.data.attachmentUrl ?? null;
    if (!content && !attachmentUrl) {
      res.status(400).json({ error: 'Message content or attachment is required.' });
      return;
    }
    if (attachmentUrl && !attachmentUrl.startsWith('/api/attachments/')) {
      res.status(400).json({ error: 'Invalid attachment reference.' });
      return;
    }

    try {
      const members = await getConversationMemberIds(conversationId);
      if (!members.includes(req.profile!.id)) {
        res.status(403).json({ error: 'You do not have access to this conversation.' });
        return;
      }

      const peerId = members.find((m) => m !== req.profile!.id);
      if (peerId && (await isBlockedBetween(req.profile!.id, peerId))) {
        res.status(403).json({ error: 'You cannot send messages in this conversation.' });
        return;
      }

      // Verify any referenced attachment actually belongs to this conversation.
      if (attachmentUrl) {
        const attachmentId = attachmentUrl.replace('/api/attachments/', '');
        if (!uuidSchema.safeParse(attachmentId).success) {
          res.status(400).json({ error: 'Invalid attachment ID.' });
          return;
        }
        const att = await findAttachmentById(attachmentId);
        if (!att || att.conversationId !== conversationId || att.uploaderId !== req.profile!.id) {
          res.status(403).json({ error: 'Attachment does not belong to this conversation.' });
          return;
        }
      }

      const created = await createMessage({
        conversationId,
        senderId: req.profile!.id,
        content,
        messageType: attachmentUrl ? parsed.data.messageType : 'text',
        attachmentUrl,
        attachmentName: parsed.data.attachmentName ?? null,
        attachmentMime: parsed.data.attachmentMime ?? null,
        attachmentSize: parsed.data.attachmentSize ?? null,
        replyToMessageId: parsed.data.replyToMessageId ?? null,
      });

      const senderPublic = toPublicProfile(req.profile!, { isOnline: true });
      sendToUsers(members, { type: 'message:new', message: created, sender: senderPublic });
      res.status(201).json({ message: created });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  app.post('/api/conversations/:id/read', requireAuth, async (req: AuthenticatedRequest, res) => {
    const conversationId = req.params['id'] as string;
    if (!uuidSchema.safeParse(conversationId).success) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }
    try {
      const members = await getConversationMemberIds(conversationId);
      if (!members.includes(req.profile!.id)) {
        res.status(403).json({ error: 'You do not have access to this conversation.' });
        return;
      }
      const receipt = await markConversationRead(conversationId, req.profile!.id);
      if (receipt.messageIds.length > 0) {
        sendToUsers(members, {
          type: 'message:read',
          conversationId,
          readerId: req.profile!.id,
          readAt: receipt.readAt,
          messageIds: receipt.messageIds,
        });
      }
      res.json(receipt);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  app.delete('/api/messages/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const messageId = req.params['id'] as string;
    if (!uuidSchema.safeParse(messageId).success) {
      res.status(400).json({ error: 'Invalid message ID.' });
      return;
    }
    try {
      const deleted = await deleteOwnMessage(messageId, req.profile!.id);
      if (!deleted) {
        res.status(404).json({ error: 'Message not found or you cannot delete it.' });
        return;
      }
      const members = await getConversationMemberIds(deleted.conversationId);
      sendToUsers(members, {
        type: 'message:deleted',
        conversationId: deleted.conversationId,
        messageId,
      });
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  // ---------------- Authenticated Attachment Serving ----------------

  app.get('/api/attachments/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const id = req.params['id'] as string;
    if (!uuidSchema.safeParse(id).success) {
      res.status(400).json({ error: 'Invalid attachment ID.' });
      return;
    }
    try {
      const att = await findAttachmentById(id);
      if (!att) {
        res.status(404).json({ error: 'Attachment not found.' });
        return;
      }
      // Enforce conversation membership for private message attachments.
      if (att.conversationId !== null) {
        const allowed = await isConversationMember(att.conversationId, req.profile!.id);
        if (!allowed) {
          res.status(403).json({ error: 'You do not have access to this attachment.' });
          return;
        }
      }

      const buffer = Buffer.from(att.dataBase64, 'base64');
      const safeName = sanitizeFileName(att.fileName);
      const isImage = ALLOWED_IMAGE_MIMES.has(att.mimeType);

      res.setHeader('Content-Type', att.mimeType);
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      if (!isImage) {
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      } else {
        res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
      }
      res.send(buffer);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  // ---------------- User's Own Connection Graph (Privacy-Scoped) ----------------

  app.get('/api/network/graph', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const me = req.profile!;
      const online = getOnlineUserIds();
      const convs = await listUserConversations(me.id, online);

      const nodes = [
        {
          id: me.username,
          username: me.username,
          fullName: me.fullName,
          avatarUrl: me.avatarUrl,
          isOnline: true,
        },
        ...convs.map((c) => ({
          id: c.peer.username,
          username: c.peer.username,
          fullName: c.peer.fullName,
          avatarUrl: c.peer.avatarUrl,
          isOnline: Boolean(c.peer.isOnline),
        })),
      ];

      const edges: Array<[string, string]> = convs.map((c) => [me.username, c.peer.username]);
      res.json({ nodes, edges });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Server error.' });
    }
  });

  // Multer & API error handler
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'File is too large. Max 2 MB for avatars, 4 MB for chat files.' });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }
    console.error('[API] Unhandled error:', err);
    res.status(500).json({ error: 'Unexpected server error.' });
  });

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
