/**
 * Type-safe Drizzle ORM query helpers for AlgoChat.
 * Uses two-layer error handling: raw PostgreSQL errors are logged internally
 * and re-thrown with sanitized messages so schema internals never leak.
 */
import {
  and,
  asc,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNull,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import type {
  ChatMessage,
  ConversationSummary,
  OwnProfile,
  PublicProfile,
  ReplyPreview,
  SharedMediaItem,
} from '../types/index.ts';
import { db } from './index.ts';
import {
  attachments,
  blockedUsers,
  conversationMembers,
  conversations,
  messages,
  profiles,
  userSessions,
} from './schema.ts';

const DB_ERROR_MESSAGE = 'A database error occurred. Please try again shortly.';

function wrapDbError(context: string, error: unknown): never {
  console.error(`[DB] ${context}:`, error);
  throw new Error(DB_ERROR_MESSAGE, { cause: error });
}

function escapeIlike(raw: string): string {
  return raw.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

type ProfileRow = typeof profiles.$inferSelect;

export function toPublicProfile(
  row: Pick<
    ProfileRow,
    'id' | 'username' | 'fullName' | 'avatarUrl' | 'bio' | 'lastSeen' | 'createdAt'
  >,
  extra?: Partial<Pick<PublicProfile, 'isOnline' | 'isBlocked' | 'isBlockedBy'>>,
): PublicProfile {
  return {
    id: row.id,
    username: row.username,
    fullName: row.fullName,
    avatarUrl: row.avatarUrl,
    bio: row.bio,
    lastSeen: row.lastSeen.toISOString(),
    createdAt: row.createdAt.toISOString(),
    ...extra,
  };
}

export function toOwnProfile(row: ProfileRow, isOnline = true): OwnProfile {
  const authProvider =
    row.firebaseUid && row.passwordHash
      ? 'both'
      : row.firebaseUid
        ? 'firebase'
        : 'password';
  return {
    ...toPublicProfile(row, { isOnline }),
    email: row.email,
    emailVerified: row.emailVerified,
    authProvider,
  };
}

export async function findProfileById(id: string): Promise<ProfileRow | null> {
  try {
    const rows = await db.select().from(profiles).where(eq(profiles.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('findProfileById', error);
  }
}

export async function findProfileByFirebaseUid(uid: string): Promise<ProfileRow | null> {
  try {
    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.firebaseUid, uid))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('findProfileByFirebaseUid', error);
  }
}

export async function findProfileByEmail(email: string): Promise<ProfileRow | null> {
  try {
    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, email.trim().toLowerCase()))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('findProfileByEmail', error);
  }
}

export async function findProfileByUsername(username: string): Promise<ProfileRow | null> {
  try {
    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.username, username.trim().toLowerCase()))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('findProfileByUsername', error);
  }
}

export async function findProfileByEmailOrUsername(
  identifier: string,
): Promise<ProfileRow | null> {
  const normalized = identifier.trim().toLowerCase().replace(/^@+/, '');
  try {
    const rows = await db
      .select()
      .from(profiles)
      .where(or(eq(profiles.email, normalized), eq(profiles.username, normalized)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('findProfileByEmailOrUsername', error);
  }
}

export async function isUsernameTaken(username: string, excludeId?: string): Promise<boolean> {
  try {
    const normalized = username.trim().toLowerCase();
    const condition = excludeId
      ? and(eq(profiles.username, normalized), ne(profiles.id, excludeId))
      : eq(profiles.username, normalized);
    const rows = await db.select({ id: profiles.id }).from(profiles).where(condition).limit(1);
    return rows.length > 0;
  } catch (error) {
    wrapDbError('isUsernameTaken', error);
  }
}

export async function isEmailTaken(email: string, excludeId?: string): Promise<boolean> {
  try {
    const normalized = email.trim().toLowerCase();
    const condition = excludeId
      ? and(eq(profiles.email, normalized), ne(profiles.id, excludeId))
      : eq(profiles.email, normalized);
    const rows = await db.select({ id: profiles.id }).from(profiles).where(condition).limit(1);
    return rows.length > 0;
  } catch (error) {
    wrapDbError('isEmailTaken', error);
  }
}

export async function createProfile(input: {
  firebaseUid?: string | null;
  username: string;
  fullName: string;
  email: string;
  passwordHash?: string | null;
  emailVerified?: boolean;
  avatarUrl?: string | null;
  bio?: string;
}): Promise<ProfileRow> {
  try {
    const [created] = await db
      .insert(profiles)
      .values({
        firebaseUid: input.firebaseUid ?? null,
        username: input.username.trim().toLowerCase(),
        fullName: input.fullName.trim(),
        email: input.email.trim().toLowerCase(),
        passwordHash: input.passwordHash ?? null,
        emailVerified: input.emailVerified ?? false,
        avatarUrl: input.avatarUrl ?? null,
        bio: (input.bio ?? '').trim(),
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('createProfile', error);
  }
}

export async function linkFirebaseUidToProfile(
  profileId: string,
  firebaseUid: string,
  emailVerified: boolean,
): Promise<ProfileRow> {
  try {
    const [updated] = await db
      .update(profiles)
      .set({
        firebaseUid,
        emailVerified: emailVerified ? true : undefined,
        lastSeen: new Date(),
      })
      .where(eq(profiles.id, profileId))
      .returning();
    return updated;
  } catch (error) {
    wrapDbError('linkFirebaseUidToProfile', error);
  }
}

export async function updateProfileFields(
  profileId: string,
  patch: Partial<{
    username: string;
    fullName: string;
    bio: string;
    avatarUrl: string | null;
    emailVerified: boolean;
    lastSeen: Date;
  }>,
): Promise<ProfileRow | null> {
  try {
    const [updated] = await db
      .update(profiles)
      .set(patch)
      .where(eq(profiles.id, profileId))
      .returning();
    return updated ?? null;
  } catch (error) {
    wrapDbError('updateProfileFields', error);
  }
}

export async function touchLastSeen(profileId: string, at: Date = new Date()): Promise<void> {
  try {
    await db.update(profiles).set({ lastSeen: at }).where(eq(profiles.id, profileId));
  } catch (error) {
    console.error('[DB] touchLastSeen failed:', error);
  }
}

export async function listRecentOnlineProfileIds(
  currentUserId: string,
  since: Date,
): Promise<string[]> {
  try {
    const rows = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(gt(profiles.lastSeen, since))
      .limit(250);
    if (rows.length === 0) return [currentUserId];
    const blocks = await getBlockRelations(currentUserId);
    const ids = new Set<string>([currentUserId]);
    for (const row of rows) {
      if (!blocks.blockedBy.has(row.id)) ids.add(row.id);
    }
    return Array.from(ids);
  } catch (error) {
    console.error('[DB] listRecentOnlineProfileIds failed:', error);
    return [currentUserId];
  }
}

export async function createUserSession(
  profileId: string,
  tokenHash: string,
  expiresAt: Date,
): Promise<void> {
  try {
    await db.insert(userSessions).values({ profileId, tokenHash, expiresAt });
  } catch (error) {
    wrapDbError('createUserSession', error);
  }
}

export async function findProfileBySessionHash(tokenHash: string): Promise<ProfileRow | null> {
  try {
    const now = new Date();
    const rows = await db
      .select({ profile: profiles })
      .from(userSessions)
      .innerJoin(profiles, eq(userSessions.profileId, profiles.id))
      .where(and(eq(userSessions.tokenHash, tokenHash), gt(userSessions.expiresAt, now)))
      .limit(1);
    return rows[0]?.profile ?? null;
  } catch (error) {
    wrapDbError('findProfileBySessionHash', error);
  }
}

export async function deleteSessionByHash(tokenHash: string): Promise<void> {
  try {
    await db.delete(userSessions).where(eq(userSessions.tokenHash, tokenHash));
  } catch (error) {
    console.error('[DB] deleteSessionByHash failed:', error);
  }
}

export async function deleteSessionsForProfile(profileId: string): Promise<void> {
  try {
    await db.delete(userSessions).where(eq(userSessions.profileId, profileId));
  } catch (error) {
    console.error('[DB] deleteSessionsForProfile failed:', error);
  }
}

/** Searches profiles by username, full name, or exact/prefix email without exposing emails. */
export async function searchProfiles(
  query: string,
  currentUserId: string,
  limit = 25,
): Promise<PublicProfile[]> {
  const trimmed = query.trim().replace(/^@+/, '');
  try {
    const escaped = escapeIlike(trimmed);
    const pattern = `%${escaped}%`;
    const exactLower = trimmed.toLowerCase();

    const rows = await db
      .select({
        id: profiles.id,
        username: profiles.username,
        fullName: profiles.fullName,
        avatarUrl: profiles.avatarUrl,
        bio: profiles.bio,
        lastSeen: profiles.lastSeen,
        createdAt: profiles.createdAt,
      })
      .from(profiles)
      .where(
        trimmed
          ? and(
              ne(profiles.id, currentUserId),
              or(
                ilike(profiles.username, pattern),
                ilike(profiles.fullName, pattern),
                eq(profiles.email, exactLower),
              ),
            )
          : ne(profiles.id, currentUserId),
      )
      .orderBy(asc(profiles.username))
      .limit(limit);

    const blocks = await getBlockRelations(currentUserId);
    return rows
      .filter((row) => !blocks.blockedBy.has(row.id))
      .map((row) => toPublicProfile(row, { isBlocked: blocks.blocked.has(row.id) }));
  } catch (error) {
    wrapDbError('searchProfiles', error);
  }
}

/** Loads public directory for client-side Trie and HashMap indexing (no emails or hashes). */
export async function listDirectoryProfiles(currentUserId: string): Promise<PublicProfile[]> {
  try {
    const rows = await db
      .select({
        id: profiles.id,
        username: profiles.username,
        fullName: profiles.fullName,
        avatarUrl: profiles.avatarUrl,
        bio: profiles.bio,
        lastSeen: profiles.lastSeen,
        createdAt: profiles.createdAt,
      })
      .from(profiles)
      .where(ne(profiles.id, currentUserId))
      .orderBy(asc(profiles.username))
      .limit(250);

    const blocks = await getBlockRelations(currentUserId);
    return rows
      .filter((row) => !blocks.blockedBy.has(row.id))
      .map((row) => toPublicProfile(row, { isBlocked: blocks.blocked.has(row.id) }));
  } catch (error) {
    wrapDbError('listDirectoryProfiles', error);
  }
}

export async function getBlockRelations(
  userId: string,
): Promise<{ blocked: Set<string>; blockedBy: Set<string> }> {
  try {
    const rows = await db
      .select({
        blockerId: blockedUsers.blockerId,
        blockedId: blockedUsers.blockedId,
      })
      .from(blockedUsers)
      .where(or(eq(blockedUsers.blockerId, userId), eq(blockedUsers.blockedId, userId)));

    const blocked = new Set<string>();
    const blockedBy = new Set<string>();
    for (const row of rows) {
      if (row.blockerId === userId) blocked.add(row.blockedId);
      if (row.blockedId === userId) blockedBy.add(row.blockerId);
    }
    return { blocked, blockedBy };
  } catch (error) {
    wrapDbError('getBlockRelations', error);
  }
}

export async function isBlockedBetween(userA: string, userB: string): Promise<boolean> {
  try {
    const rows = await db
      .select({ id: blockedUsers.id })
      .from(blockedUsers)
      .where(
        or(
          and(eq(blockedUsers.blockerId, userA), eq(blockedUsers.blockedId, userB)),
          and(eq(blockedUsers.blockerId, userB), eq(blockedUsers.blockedId, userA)),
        ),
      )
      .limit(1);
    return rows.length > 0;
  } catch (error) {
    wrapDbError('isBlockedBetween', error);
  }
}

export async function listBlockedProfiles(blockerId: string): Promise<PublicProfile[]> {
  try {
    const rows = await db
      .select({
        id: profiles.id,
        username: profiles.username,
        fullName: profiles.fullName,
        avatarUrl: profiles.avatarUrl,
        bio: profiles.bio,
        lastSeen: profiles.lastSeen,
        createdAt: profiles.createdAt,
      })
      .from(blockedUsers)
      .innerJoin(profiles, eq(blockedUsers.blockedId, profiles.id))
      .where(eq(blockedUsers.blockerId, blockerId))
      .orderBy(desc(blockedUsers.createdAt));

    return rows.map((row) => toPublicProfile(row, { isBlocked: true }));
  } catch (error) {
    wrapDbError('listBlockedProfiles', error);
  }
}

export async function blockUser(blockerId: string, blockedId: string): Promise<void> {
  try {
    await db
      .insert(blockedUsers)
      .values({ blockerId, blockedId })
      .onConflictDoNothing({ target: [blockedUsers.blockerId, blockedUsers.blockedId] });
  } catch (error) {
    wrapDbError('blockUser', error);
  }
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<void> {
  try {
    await db
      .delete(blockedUsers)
      .where(and(eq(blockedUsers.blockerId, blockerId), eq(blockedUsers.blockedId, blockedId)));
  } catch (error) {
    wrapDbError('unblockUser', error);
  }
}

export async function getOrCreateDirectConversation(
  userA: string,
  userB: string,
): Promise<{ id: string; created: boolean }> {
  const directKey = userA < userB ? `${userA}:${userB}` : `${userB}:${userA}`;
  try {
    const existing = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(eq(conversations.directKey, directKey))
      .limit(1);
    if (existing[0]) {
      return { id: existing[0].id, created: false };
    }

    const inserted = await db
      .insert(conversations)
      .values({ directKey })
      .onConflictDoNothing({ target: conversations.directKey })
      .returning({ id: conversations.id });

    let conversationId = inserted[0]?.id;
    let created = Boolean(conversationId);
    if (!conversationId) {
      const refetch = await db
        .select({ id: conversations.id })
        .from(conversations)
        .where(eq(conversations.directKey, directKey))
        .limit(1);
      conversationId = refetch[0].id;
      created = false;
    }

    await db
      .insert(conversationMembers)
      .values([
        { conversationId, userId: userA },
        { conversationId, userId: userB },
      ])
      .onConflictDoNothing({
        target: [conversationMembers.conversationId, conversationMembers.userId],
      });

    return { id: conversationId, created };
  } catch (error) {
    wrapDbError('getOrCreateDirectConversation', error);
  }
}

export async function getConversationMemberIds(conversationId: string): Promise<string[]> {
  try {
    const rows = await db
      .select({ userId: conversationMembers.userId })
      .from(conversationMembers)
      .where(eq(conversationMembers.conversationId, conversationId));
    return rows.map((r) => r.userId);
  } catch (error) {
    wrapDbError('getConversationMemberIds', error);
  }
}

export async function isConversationMember(
  conversationId: string,
  userId: string,
): Promise<boolean> {
  try {
    const rows = await db
      .select({ id: conversationMembers.id })
      .from(conversationMembers)
      .where(
        and(
          eq(conversationMembers.conversationId, conversationId),
          eq(conversationMembers.userId, userId),
        ),
      )
      .limit(1);
    return rows.length > 0;
  } catch (error) {
    wrapDbError('isConversationMember', error);
  }
}

export async function listUserConversations(
  userId: string,
  onlineUserIds: Set<string>,
): Promise<ConversationSummary[]> {
  try {
    const myMemberships = await db
      .select({ conversationId: conversationMembers.conversationId })
      .from(conversationMembers)
      .where(eq(conversationMembers.userId, userId));

    const convIds = myMemberships.map((m) => m.conversationId);
    if (convIds.length === 0) return [];

    const convRows = await db
      .select()
      .from(conversations)
      .where(inArray(conversations.id, convIds))
      .orderBy(desc(conversations.updatedAt));

    const peerRows = await db
      .select({
        conversationId: conversationMembers.conversationId,
        id: profiles.id,
        username: profiles.username,
        fullName: profiles.fullName,
        avatarUrl: profiles.avatarUrl,
        bio: profiles.bio,
        lastSeen: profiles.lastSeen,
        createdAt: profiles.createdAt,
      })
      .from(conversationMembers)
      .innerJoin(profiles, eq(conversationMembers.userId, profiles.id))
      .where(
        and(
          inArray(conversationMembers.conversationId, convIds),
          ne(conversationMembers.userId, userId),
        ),
      );

    const peerByConv = new Map<string, (typeof peerRows)[number]>();
    for (const row of peerRows) {
      peerByConv.set(row.conversationId, row);
    }

    const unreadRows = await db
      .select({
        conversationId: messages.conversationId,
        count: sql<number>`count(*)::int`,
      })
      .from(messages)
      .where(
        and(
          inArray(messages.conversationId, convIds),
          ne(messages.senderId, userId),
          isNull(messages.readAt),
        ),
      )
      .groupBy(messages.conversationId);

    const unreadByConv = new Map<string, number>();
    for (const row of unreadRows) {
      unreadByConv.set(row.conversationId, row.count);
    }

    // Fetch latest message per conversation efficiently via DISTINCT ON.
    const latestRows = await db
      .selectDistinctOn([messages.conversationId], {
        id: messages.id,
        conversationId: messages.conversationId,
        senderId: messages.senderId,
        content: messages.content,
        messageType: messages.messageType,
        attachmentName: messages.attachmentName,
        createdAt: messages.createdAt,
        readAt: messages.readAt,
      })
      .from(messages)
      .where(inArray(messages.conversationId, convIds))
      .orderBy(messages.conversationId, desc(messages.createdAt));

    const latestByConv = new Map<string, (typeof latestRows)[number]>();
    for (const row of latestRows) {
      latestByConv.set(row.conversationId, row);
    }

    const blocks = await getBlockRelations(userId);
    const summaries: ConversationSummary[] = [];

    for (const conv of convRows) {
      const peer = peerByConv.get(conv.id);
      if (!peer) continue;
      const latest = latestByConv.get(conv.id) ?? null;
      summaries.push({
        id: conv.id,
        createdAt: conv.createdAt.toISOString(),
        updatedAt: (latest?.createdAt ?? conv.updatedAt).toISOString(),
        peer: toPublicProfile(peer, {
          isOnline: onlineUserIds.has(peer.id),
          isBlocked: blocks.blocked.has(peer.id),
          isBlockedBy: blocks.blockedBy.has(peer.id),
        }),
        lastMessage: latest
          ? {
              id: latest.id,
              senderId: latest.senderId,
              content: latest.content,
              messageType: latest.messageType as 'text' | 'image' | 'file',
              attachmentName: latest.attachmentName,
              createdAt: latest.createdAt.toISOString(),
              readAt: latest.readAt ? latest.readAt.toISOString() : null,
            }
          : null,
        unreadCount: unreadByConv.get(conv.id) ?? 0,
      });
    }

    return summaries;
  } catch (error) {
    wrapDbError('listUserConversations', error);
  }
}

export async function listConversationMessages(
  conversationId: string,
  searchQuery?: string,
  limit = 150,
): Promise<ChatMessage[]> {
  try {
    const trimmed = searchQuery?.trim() ?? '';
    const condition = trimmed
      ? and(
          eq(messages.conversationId, conversationId),
          or(
            ilike(messages.content, `%${escapeIlike(trimmed)}%`),
            ilike(messages.attachmentName, `%${escapeIlike(trimmed)}%`),
          ),
        )
      : eq(messages.conversationId, conversationId);

    const rows = await db
      .select()
      .from(messages)
      .where(condition)
      .orderBy(desc(messages.createdAt))
      .limit(limit);

    rows.reverse();

    const replyIds = Array.from(
      new Set(rows.map((r) => r.replyToMessageId).filter((id): id is string => Boolean(id))),
    );
    const replyMap = new Map<string, ReplyPreview>();
    if (replyIds.length > 0) {
      const replyRows = await db
        .select({
          id: messages.id,
          senderId: messages.senderId,
          senderUsername: profiles.username,
          content: messages.content,
          messageType: messages.messageType,
          attachmentName: messages.attachmentName,
        })
        .from(messages)
        .innerJoin(profiles, eq(messages.senderId, profiles.id))
        .where(
          and(eq(messages.conversationId, conversationId), inArray(messages.id, replyIds)),
        );
      for (const r of replyRows) {
        replyMap.set(r.id, {
          id: r.id,
          senderId: r.senderId,
          senderUsername: r.senderUsername,
          content: r.content,
          messageType: r.messageType as 'text' | 'image' | 'file',
          attachmentName: r.attachmentName,
        });
      }
    }

    return rows.map((row) => ({
      id: row.id,
      conversationId: row.conversationId,
      senderId: row.senderId,
      content: row.content,
      messageType: row.messageType as 'text' | 'image' | 'file',
      attachmentUrl: row.attachmentUrl,
      attachmentName: row.attachmentName,
      attachmentMime: row.attachmentMime,
      attachmentSize: row.attachmentSize,
      createdAt: row.createdAt.toISOString(),
      readAt: row.readAt ? row.readAt.toISOString() : null,
      replyToMessageId: row.replyToMessageId,
      replyTo: row.replyToMessageId ? (replyMap.get(row.replyToMessageId) ?? null) : null,
    }));
  } catch (error) {
    wrapDbError('listConversationMessages', error);
  }
}

export async function createMessage(input: {
  conversationId: string;
  senderId: string;
  content: string;
  messageType: 'text' | 'image' | 'file';
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  attachmentMime?: string | null;
  attachmentSize?: number | null;
  replyToMessageId?: string | null;
}): Promise<ChatMessage> {
  try {
    let replyTo: ReplyPreview | null = null;
    if (input.replyToMessageId) {
      const replyRows = await db
        .select({
          id: messages.id,
          senderId: messages.senderId,
          senderUsername: profiles.username,
          content: messages.content,
          messageType: messages.messageType,
          attachmentName: messages.attachmentName,
        })
        .from(messages)
        .innerJoin(profiles, eq(messages.senderId, profiles.id))
        .where(
          and(
            eq(messages.id, input.replyToMessageId),
            eq(messages.conversationId, input.conversationId),
          ),
        )
        .limit(1);
      if (replyRows[0]) {
        replyTo = {
          ...replyRows[0],
          messageType: replyRows[0].messageType as 'text' | 'image' | 'file',
        };
      }
    }

    const now = new Date();
    const [created] = await db
      .insert(messages)
      .values({
        conversationId: input.conversationId,
        senderId: input.senderId,
        content: input.content,
        messageType: input.messageType,
        attachmentUrl: input.attachmentUrl ?? null,
        attachmentName: input.attachmentName ?? null,
        attachmentMime: input.attachmentMime ?? null,
        attachmentSize: input.attachmentSize ?? null,
        replyToMessageId: replyTo ? replyTo.id : null,
        createdAt: now,
      })
      .returning();

    await db
      .update(conversations)
      .set({ updatedAt: now })
      .where(eq(conversations.id, input.conversationId));

    return {
      id: created.id,
      conversationId: created.conversationId,
      senderId: created.senderId,
      content: created.content,
      messageType: created.messageType as 'text' | 'image' | 'file',
      attachmentUrl: created.attachmentUrl,
      attachmentName: created.attachmentName,
      attachmentMime: created.attachmentMime,
      attachmentSize: created.attachmentSize,
      createdAt: created.createdAt.toISOString(),
      readAt: null,
      replyToMessageId: created.replyToMessageId,
      replyTo,
    };
  } catch (error) {
    wrapDbError('createMessage', error);
  }
}

export async function deleteOwnMessage(
  messageId: string,
  senderId: string,
): Promise<{ conversationId: string } | null> {
  try {
    const deleted = await db
      .delete(messages)
      .where(and(eq(messages.id, messageId), eq(messages.senderId, senderId)))
      .returning({ conversationId: messages.conversationId });
    return deleted[0] ?? null;
  } catch (error) {
    wrapDbError('deleteOwnMessage', error);
  }
}

export async function markConversationRead(
  conversationId: string,
  readerId: string,
): Promise<{ readAt: string; messageIds: string[] }> {
  try {
    const now = new Date();
    const updated = await db
      .update(messages)
      .set({ readAt: now })
      .where(
        and(
          eq(messages.conversationId, conversationId),
          ne(messages.senderId, readerId),
          isNull(messages.readAt),
        ),
      )
      .returning({ id: messages.id });

    return {
      readAt: now.toISOString(),
      messageIds: updated.map((u) => u.id),
    };
  } catch (error) {
    wrapDbError('markConversationRead', error);
  }
}

export async function listSharedMedia(conversationId: string): Promise<SharedMediaItem[]> {
  try {
    const rows = await db
      .select({
        id: messages.id,
        messageType: messages.messageType,
        attachmentUrl: messages.attachmentUrl,
        attachmentName: messages.attachmentName,
        attachmentMime: messages.attachmentMime,
        attachmentSize: messages.attachmentSize,
        createdAt: messages.createdAt,
        senderId: messages.senderId,
      })
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, conversationId),
          or(eq(messages.messageType, 'image'), eq(messages.messageType, 'file')),
        ),
      )
      .orderBy(desc(messages.createdAt))
      .limit(60);

    return rows
      .filter((r) => Boolean(r.attachmentUrl))
      .map((r) => ({
        id: r.id,
        messageId: r.id,
        messageType: r.messageType as 'image' | 'file',
        attachmentUrl: r.attachmentUrl!,
        attachmentName: r.attachmentName ?? 'Attachment',
        attachmentMime: r.attachmentMime ?? 'application/octet-stream',
        attachmentSize: r.attachmentSize ?? 0,
        createdAt: r.createdAt.toISOString(),
        senderId: r.senderId,
      }));
  } catch (error) {
    wrapDbError('listSharedMedia', error);
  }
}

export async function saveAttachment(input: {
  uploaderId: string;
  conversationId: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataBase64: string;
}): Promise<{ id: string }> {
  try {
    const [created] = await db
      .insert(attachments)
      .values(input)
      .returning({ id: attachments.id });
    return created;
  } catch (error) {
    wrapDbError('saveAttachment', error);
  }
}

export async function findAttachmentById(id: string) {
  try {
    const rows = await db.select().from(attachments).where(eq(attachments.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    wrapDbError('findAttachmentById', error);
  }
}
