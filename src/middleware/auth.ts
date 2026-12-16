/**
 * Server-side authentication, scrypt password hashing, session cookies,
 * CSRF origin/header validation, and basic per-IP sliding-window rate limiting.
 */
import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  createUserSession,
  findProfileByFirebaseUid,
  findProfileBySessionHash,
} from '../db/queries.ts';
import type { profiles } from '../db/schema.ts';

let cachedAdminAuth: Promise<import('firebase-admin/auth').Auth> | null = null;
function getAdminAuth(): Promise<import('firebase-admin/auth').Auth> {
  if (!cachedAdminAuth) {
    cachedAdminAuth = import('../lib/firebase-admin.ts').then((m) => m.adminAuth);
  }
  return cachedAdminAuth;
}

export const SESSION_COOKIE_NAME = 'algochat_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type ProfileRecord = typeof profiles.$inferSelect;

export interface AuthenticatedRequest extends Request {
  firebaseUser?: DecodedIdToken;
  profile?: ProfileRecord;
  authMethod?: 'firebase' | 'session';
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

/** Hashes a user password asynchronously with a unique 16-byte random salt via scrypt. */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt}:${derived.toString('hex')}`;
}

/** Verifies a password against a stored `salt:hash` using constant-time comparison. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const expected = Buffer.from(expectedHex, 'hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, expected.length, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function setSessionCookie(res: Response, rawToken: string): void {
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

export async function issueProfileSession(res: Response, profileId: string): Promise<string> {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await createUserSession(profileId, tokenHash, expiresAt);
  setSessionCookie(res, rawToken);
  return rawToken;
}

/** Checks custom header or same-host Origin for cookie-authenticated mutations. */
function isCsrfSafe(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'AlgoChat') return true;

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host.split(',')[0].trim();
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Verifies either a Firebase Auth Bearer ID token or a server-stored opaque
 * session token (cookie or Bearer). Allows Firebase users who haven't finished
 * creating their @username profile yet (use `requireProfile` on app routes).
 */
export async function requireIdentity(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      // Firebase ID tokens are 3-segment JWTs; opaque DB session tokens have no dots.
      if (token.split('.').length === 3) {
        try {
          const adminAuth = await getAdminAuth();
          const decoded = await adminAuth.verifyIdToken(token);
          req.firebaseUser = decoded;
          req.authMethod = 'firebase';
          const existing = await findProfileByFirebaseUid(decoded.uid);
          if (existing) req.profile = existing;
          next();
          return;
        } catch (err) {
          cachedAdminAuth = null;
          console.error('[Auth] Firebase token verification failed:', err instanceof Error ? err.message : err);
          res.status(401).json({ error: 'Invalid or expired sign-in token.' });
          return;
        }
      }

      const profile = await findProfileBySessionHash(hashSessionToken(token));
      if (!profile) {
        res.status(401).json({ error: 'Invalid or expired session.' });
        return;
      }
      req.profile = profile;
      req.authMethod = 'session';
      next();
      return;
    }

    const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (typeof cookieToken === 'string' && cookieToken.length > 0) {
      if (!isCsrfSafe(req)) {
        res.status(403).json({ error: 'Cross-site request blocked.' });
        return;
      }
      const profile = await findProfileBySessionHash(hashSessionToken(cookieToken));
      if (!profile) {
        clearSessionCookie(res);
        res.status(401).json({ error: 'Session expired. Please sign in again.' });
        return;
      }
      req.profile = profile;
      req.authMethod = 'session';
      next();
      return;
    }

    res.status(401).json({ error: 'Authentication required.' });
  } catch (error) {
    console.error('[Auth] Verification failed:', error);
    res.status(500).json({ error: 'Unable to verify authentication right now.' });
  }
}

/** Requires a verified identity AND a completed AlgoChat profile row. */
export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  await requireIdentity(req, res, () => {
    if (!req.profile) {
      res.status(403).json({ error: 'Please complete your profile first.', code: 'PROFILE_REQUIRED' });
      return;
    }
    next();
  });
}

/** Simple in-memory sliding-window rate limiter for auth endpoints. */
export function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const nfIp = req.headers['x-nf-client-connection-ip'];
    const key = (typeof nfIp === 'string' && nfIp.trim()) || req.ip || 'unknown';
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    recent.push(now);
    hits.set(key, recent);

    if (hits.size > 5000) {
      for (const [ip, timestamps] of hits.entries()) {
        if (timestamps.every((ts) => ts <= cutoff)) hits.delete(ip);
      }
    }
    next();
  };
}
